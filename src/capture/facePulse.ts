import { frameStats } from "@/inference/hr";
import {
  facePulseBpm,
  type CheekSample,
  type Rgb,
} from "@/inference/facePulse";
import type { Detection } from "@mediapipe/tasks-vision";

type Patch = { x: number; y: number; size: number };
function cheekPatches(
  face: Detection,
  w: number,
  h: number,
): [Patch, Patch] | null {
  const [eyeA, eyeB, nose, mouth] = face.keypoints;
  if (!mouth || !nose) return null;
  const dx = (eyeB.x - eyeA.x) * w;
  const dy = (eyeB.y - eyeA.y) * h;
  const span = Math.hypot(dx, dy);
  if (span < Math.max(40, w * 0.09) || Math.abs(dy) > span * 0.22) return null;
  if (Math.abs(nose.x - (eyeA.x + eyeB.x) / 2) * w > span * 0.23) return null;
  function patch(eye: typeof eyeA): Patch {
    return {
      x: eye.x * w,
      y: (0.45 * eye.y + 0.55 * mouth.y) * h,
      size: span * 0.46,
    };
  }
  const spots: [Patch, Patch] = [patch(eyeA), patch(eyeB)];
  return spots.every(
    (p) =>
      p.x - p.size / 2 >= 0 &&
      p.y - p.size / 2 >= 0 &&
      p.x + p.size / 2 <= w &&
      p.y + p.size / 2 <= h,
  )
    ? spots
    : null;
}

export async function scanFace(
  video: HTMLVideoElement,
  signal: AbortSignal,
  progress: (secondsRemaining: number | null) => void,
): Promise<number | null> {
  const { FaceDetector, FilesetResolver } = await import(
    "@mediapipe/tasks-vision"
  );
  signal.throwIfAborted();
  const files = await FilesetResolver.forVisionTasks("/vision-wasm");
  signal.throwIfAborted();
  const detector = await FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: "/models/blaze-face-short-range-v1.tflite" },
    runningMode: "VIDEO",
    minDetectionConfidence: 0.8,
  });
  try {
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas unavailable");
    return await new Promise<number | null>((resolve, reject) => {
      let samples: CheekSample[] = [];
      let patches: [Patch, Patch] | null = null;
      let lastDetection = -Infinity;
      let lastTime = -1;
      const deadline = setTimeout(() => finish(null), 60000);
      let frameId: number | undefined;
      let fallback: ReturnType<typeof setInterval> | undefined;
      const abort = () => {
        cleanup();
        reject(signal.reason);
      };
      function cleanup() {
        clearTimeout(deadline);
        if (frameId !== undefined) video.cancelVideoFrameCallback(frameId);
        clearInterval(fallback);
        signal.removeEventListener("abort", abort);
      }
      function finish(bpm: number | null) {
        cleanup();
        resolve(bpm);
      }
      function sample(time: number) {
        try {
          if (time <= lastTime || video.readyState < 2) return;
          if (time - lastTime > 250) samples = [];
          lastTime = time;
          if (time - lastDetection >= 120) {
            lastDetection = time;
            const faces = detector.detectForVideo(video, time).detections;
            const next =
              faces.length === 1
                ? cheekPatches(faces[0], video.videoWidth, video.videoHeight)
                : null;
            if (
              !next ||
              !patches ||
              next.some(
                (p, i) =>
                  Math.hypot(p.x - patches![i].x, p.y - patches![i].y) >
                  p.size * 0.5,
              )
            ) {
              samples = [];
            }
            patches = next;
          }
          if (!patches) {
            progress(null);
            return;
          }
          function rgb(p: Patch): Rgb {
            ctx!.drawImage(
              video,
              p.x - p.size / 2,
              p.y - p.size / 2,
              p.size,
              p.size,
              0,
              0,
              16,
              16,
            );
            const { r, g, b } = frameStats(
              ctx!.getImageData(0, 0, 16, 16).data,
              256,
            );
            return [r, g, b];
          }
          samples.push({ time, cheeks: [rgb(patches[0]), rgb(patches[1])] });
          const elapsed = (time - samples[0].time) / 1000;
          progress(Math.max(0, Math.ceil(30 - elapsed)));
          if (elapsed >= 30) finish(facePulseBpm(samples));
        } catch (error) {
          cleanup();
          reject(error);
        }
      }
      if (typeof video.requestVideoFrameCallback === "function") {
        const next: VideoFrameRequestCallback = (_, metadata) => {
          frameId = video.requestVideoFrameCallback(next);
          sample(metadata.mediaTime * 1000);
        };
        frameId = video.requestVideoFrameCallback(next);
      } else {
        let previousFrames = -1;
        fallback = setInterval(() => {
          const frames = video.getVideoPlaybackQuality?.().totalVideoFrames;
          if (frames !== undefined && frames === previousFrames) return;
          previousFrames = frames ?? -1;
          sample(video.currentTime * 1000);
        }, 1000 / 30);
      }
      signal.addEventListener("abort", abort, { once: true });
    });
  } finally {
    detector.close();
  }
}
