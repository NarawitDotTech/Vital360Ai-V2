"use client";

import { Camera, ImageUp, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/I18nProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  fileToImageData,
  openCamera,
  stopStream,
  type Facing,
  videoToGuideImage,
  whenVideoReady,
} from "@/capture/camera";
import { checkImage } from "@/capture/quality";
import { afterCheck, setSessionResult } from "@/session/results";
import { clearRecheck, getRecheck, saveSkinCrop } from "@/session/skin-crop";
import { spotStats } from "@/capture/spot-stats";
import { makeThumb } from "@/capture/spot-thumb";
import { format } from "@/i18n";
import { CameraControls } from "./CameraControls";
import { CaptureSteps } from "./CaptureSteps";
import { ScanBar } from "./Motion";
import { Precheck } from "./Precheck";
import { usePrecheck } from "./usePrecheck";

export function SkinCapture() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(false);
  const openingRef = useRef(false);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const prevCameraOn = useRef(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>("environment");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [recheck, setRecheck] = useState(() => getRecheck());
  const pre = usePrecheck(videoRef, busy ? null : stream, "skin");

  const stopCamera = useCallback(() => {
    stopStream(streamRef.current);
    streamRef.current = null;
    setStream(null);
    setFacing("environment");
    setCameraOn(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  // attach the stream once React has actually mounted the <video> (a requestAnimationFrame can fire before the commit)
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !stream || v.srcObject === stream) return;
    v.srcObject = stream;
    void v.play().catch(() => {});
  }, [stream, cameraOn]);

  // the primary button is swapped (open <-> take photo): keep keyboard focus on the new one
  useEffect(() => {
    if (prevCameraOn.current !== cameraOn) primaryRef.current?.focus();
    prevCameraOn.current = cameraOn;
  }, [cameraOn]);

  async function startCamera() {
    if (streamRef.current || openingRef.current) return;
    openingRef.current = true;
    setMessage(null);
    try {
      const stream = await openCamera("environment");
      if (!mountedRef.current || streamRef.current) {
        stopStream(stream); // unmounted during the permission prompt, or a second stream already exists
        return;
      }
      streamRef.current = stream;
      setStream(stream);
      setCameraOn(true);
    } catch {
      if (mountedRef.current) setMessage(t.skin.cameraOff);
    } finally {
      openingRef.current = false;
    }
  }

  async function switchCamera() {
    if (!streamRef.current || openingRef.current) return;
    openingRef.current = true;
    const prev = facing;
    const next: Facing = prev === "environment" ? "user" : "environment";
    await stopStream(streamRef.current); // also turns the torch off; the old camera must be free before opening the other
    streamRef.current = null;
    setStream(null);
    try {
      let s: MediaStream;
      let used = next;
      try {
        s = await openCamera(next, true);
      } catch {
        used = prev; // new camera refused: go back to the old one
        s = await openCamera(prev);
      }
      if (!mountedRef.current || streamRef.current) {
        stopStream(s);
        return;
      }
      streamRef.current = s;
      setStream(s);
      setFacing(used);
      const v = videoRef.current;
      if (v) {
        v.srcObject = s;
        void v.play().catch(() => {});
      }
    } catch {
      if (mountedRef.current) {
        setCameraOn(false);
        setStream(null);
        setMessage(t.skin.cameraOff);
      }
    } finally {
      openingRef.current = false;
    }
  }

  async function analyse(img: ImageData) {
    const issue = checkImage(img);
    if (issue) {
      setMessage(t.quality[issue]);
      setBusy(false);
      return;
    }
    try {
      const { inference } = await import("@/inference");
      const p = await inference.predict({ modality: "skin", image: img });
      setSessionResult(p);
      try {
        saveSkinCrop({ thumb: makeThumb(img), stats: spotStats(img) });
      } catch {
        /* tracking just won't be offered */
      }
      stopCamera();
      router.push(afterCheck(locale));
    } catch {
      setMessage(t.common.problem);
      setBusy(false);
    }
  }

  async function takePhoto() {
    const v = videoRef.current;
    setBusy(true);
    if (!v || !(await whenVideoReady(v))) {
      setMessage(t.common.problem);
      setBusy(false);
      return;
    }
    setMessage(null);
    const img = videoToGuideImage(v); // only the square under the guide box, so the model sees the spot, not the whole arm
    stopCamera(); // photo taken: release the camera (and flash) before analysing
    await analyse(img);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    let img: ImageData;
    try {
      img = await fileToImageData(file);
    } catch {
      setMessage(t.skin.badFile);
      setBusy(false);
      return;
    }
    await analyse(img);
  }

  return (
    <div className="flex flex-col gap-5">
      <CaptureSteps
        title={t.skin.title}
        steps={[t.skin.step1, t.skin.step2, t.skin.step3]}
        spoken={t.skin.spoken}
      />

      {recheck && (
        <Alert role="status" data-testid="recheck-banner">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{format(t.spots.rechecking, { name: recheck.spotName })}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                clearRecheck();
                setRecheck(null);
              }}
            >
              {t.spots.cancelRecheck}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {cameraOn && (
        <div className="video-frame" style={{ aspectRatio: "4 / 3" }}>
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label={t.skin.guide}
            style={facing === "user" ? { transform: "scaleX(-1)" } : undefined}
          />
          <div className="guide-box" aria-hidden="true" />
          <p className="guide-label">{t.skin.guide}</p>
          <CameraControls
            stream={stream}
            facing={facing}
            onFlip={switchCamera}
            flipDisabled={busy}
          />
        </div>
      )}

      {cameraOn && !busy && <Precheck state={pre} onTakeAnyway={takePhoto} busy={busy} />}

      {message && (
        <Alert variant="warning" role="alert">
          <AlertDescription className="font-medium">{message}</AlertDescription>
        </Alert>
      )}
      {busy && (
        <Alert role="status">
          <Loader2 aria-hidden="true" className="animate-spin" />
          <AlertDescription>
            {t.skin.analyzing}
            <span className="mt-2 block">
              <ScanBar />
            </span>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-3">
        {cameraOn ? (
          <Button
            ref={primaryRef}
            type="button"
            size="lg"
            className={`w-full ${pre.held && !busy ? "precheck-pulse" : ""}`}
            onClick={takePhoto}
            disabled={busy || !pre.held}
          >
            <Camera aria-hidden="true" />
            {t.skin.takePhoto}
          </Button>
        ) : (
          <Button
            ref={primaryRef}
            type="button"
            size="lg"
            className="w-full"
            onClick={startCamera}
            disabled={busy}
          >
            <Camera aria-hidden="true" />
            {t.skin.openCamera}
          </Button>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {cameraOn && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={stopCamera}
              disabled={busy}
            >
              <X aria-hidden="true" />
              {t.skin.stopCamera}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
          >
            <ImageUp aria-hidden="true" />
            {t.skin.chooseFile}
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-label={t.skin.fileLabel}
          data-testid="skin-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void onFile(f);
          }}
        />
      </div>
    </div>
  );
}
