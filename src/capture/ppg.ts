// Fingertip video -> per-frame mean-red signal (photoplethysmography). Client only. Frames are downscaled, read and discarded.

export interface PpgSample {
  /** mean red of the frame, 0..255 */
  r: number;
  /** a fingertip covers the lens in this frame */
  finger: boolean;
  /** seconds since the first frame */
  t: number;
}

export interface PpgOptions {
  video: HTMLVideoElement;
  seconds: number;
  /** pure helpers from "@/inference" (kept out of this file so the DSP stays in one place) */
  frameStats: (data: ArrayLike<number>, pixels: number) => { r: number; g: number; b: number; sd: number };
  isFingerFrame: (s: { r: number; g: number; b: number; sd: number }) => boolean;
  resampleUniform: (times: ArrayLike<number>, values: ArrayLike<number>, fs: number) => Float32Array;
  onTick: (secondsLeft: number) => void;
  onSample?: (s: PpgSample) => void;
  signal: AbortSignal;
  /** uniform output rate, Hz */
  fs?: number;
}

/** Seconds at the start that do not count towards the finger-coverage check (the user is still placing the finger). */
const GRACE_S = 2;

type VideoWithRvfc = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number) => void) => number;
  cancelVideoFrameCallback?: (id: number) => void;
};

/** Mean red per camera frame for `seconds`, resampled to a uniform `fs`, plus the share of frames that showed a finger. */
export function collectPpg(o: PpgOptions): Promise<{ signal: Float32Array; fps: number; finger: number }> {
  const v = o.video as VideoWithRvfc;
  const fs = o.fs ?? 30;
  const W = 48;
  const H = Math.max(1, Math.round((W * (v.videoHeight || 3)) / (v.videoWidth || 4)));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  return new Promise((resolve, reject) => {
    if (!ctx) return reject(new Error("no 2d context"));
    const times: number[] = [];
    const reds: number[] = [];
    let fingerFrames = 0;
    let counted = 0;
    let start = -1;
    let lastLeft = -1;
    let handle = 0;
    let useRvfc = typeof v.requestVideoFrameCallback === "function";

    const cancel = () => {
      if (useRvfc) v.cancelVideoFrameCallback?.(handle);
      else cancelAnimationFrame(handle);
    };
    const onAbort = () => {
      cancel();
      reject(new DOMException("aborted", "AbortError"));
    };
    if (o.signal.aborted) return onAbort();
    o.signal.addEventListener("abort", onAbort, { once: true });

    const step = (now: number) => {
      if (start < 0) start = now;
      const elapsed = (now - start) / 1000;
      ctx.drawImage(v, 0, 0, W, H);
      const st = o.frameStats(ctx.getImageData(0, 0, W, H).data, W * H);
      const finger = o.isFingerFrame(st);
      times.push(now);
      reds.push(st.r);
      if (elapsed >= GRACE_S) {
        counted++;
        if (finger) fingerFrames++;
      }
      o.onSample?.({ r: st.r, finger, t: elapsed });
      const left = Math.max(0, Math.ceil(o.seconds - elapsed));
      if (left !== lastLeft) {
        lastLeft = left;
        o.onTick(left);
      }
      if (elapsed >= o.seconds) {
        o.signal.removeEventListener("abort", onAbort);
        resolve({
          signal: o.resampleUniform(times, reds, fs),
          fps: fs,
          finger: counted > 0 ? fingerFrames / counted : 0,
        });
        return;
      }
      schedule();
    };
    const schedule = () => {
      if (useRvfc) handle = v.requestVideoFrameCallback!((now) => step(now));
      else handle = requestAnimationFrame(step);
    };
    // If the browser never delivers video frames (paused/hidden), fall back to animation frames after a short wait.
    schedule();
    if (useRvfc) {
      const guard = setTimeout(() => {
        if (times.length === 0 && !o.signal.aborted) {
          v.cancelVideoFrameCallback?.(handle);
          useRvfc = false;
          schedule();
        }
      }, 1500);
      o.signal.addEventListener("abort", () => clearTimeout(guard), { once: true });
    }
  });
}
