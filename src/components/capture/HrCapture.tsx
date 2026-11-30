"use client";

import { Heart, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/I18nProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { format } from "@/i18n";
import { openCamera, stopStream, whenVideoReady } from "@/capture/camera";
import { afterCheck, setSessionResult } from "@/session/results";
import { CameraControls } from "./CameraControls";
import { CaptureSteps } from "./CaptureSteps";
import { CountdownRing, ScanBar } from "./Motion";
import { PulseWave, waveSteady } from "./PulseWave";
import { Precheck } from "./Precheck";
import { usePrecheck } from "./usePrecheck";

const SECONDS = 25;

export function HrCapture() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(false);
  const openingRef = useRef(false);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const prevCameraOn = useRef(false);
  const feed = useRef<number[]>([]);
  const [cameraOn, setCameraOn] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [aspect, setAspect] = useState(4 / 3);
  const [phase, setPhase] = useState<"idle" | "measuring" | "analysing">("idle");
  const [left, setLeft] = useState(SECONDS);
  const [message, setMessage] = useState<string | null>(null);
  const [torch, setTorchOn] = useState<boolean | null>(null);
  const [finger, setFinger] = useState(false);
  const pre = usePrecheck(videoRef, phase === "idle" ? stream : null, "hr");
  const [steady, setSteady] = useState(false);

  // Before "start": stream the live pulse graph so the user can see when the finger is placed well.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !stream || phase !== "idle") return;
    const ac = new AbortController();
    let frames = 0;
    feed.current = [];
    void (async () => {
      if (!(await whenVideoReady(v)) || ac.signal.aborted) return;
      const [{ collectPpg }, { frameStats, isFingerFrame, resampleUniform }] = await Promise.all([
        import("@/capture/ppg"),
        import("@/inference"),
      ]);
      await collectPpg({
        video: v,
        seconds: 3600,
        frameStats,
        isFingerFrame,
        resampleUniform,
        onTick: () => {},
        onSample: (smp) => {
          feed.current.push(smp.r);
          if (feed.current.length > 300) feed.current.splice(0, feed.current.length - 300);
          setFinger(smp.finger);
          if (++frames % 10 === 0) setSteady(smp.finger && waveSteady(feed.current));
        },
        signal: ac.signal,
      }).catch(() => {});
    })();
    return () => {
      ac.abort();
      setSteady(false);
    };
  }, [stream, phase]);

  const stopCamera = useCallback(() => {
    abortRef.current?.abort();
    void stopStream(streamRef.current); // also switches the flash off
    streamRef.current = null;
    setStream(null);
    setCameraOn(false);
    setPhase("idle");
    setTorchOn(null);
    setFinger(false);
  }, []);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !stream || v.srcObject === stream) return;
    v.onloadedmetadata = () => v.videoWidth && setAspect(v.videoWidth / v.videoHeight);
    v.srcObject = stream;
    void v.play().catch(() => {});
  }, [stream, cameraOn]);

  useEffect(() => {
    if (prevCameraOn.current !== cameraOn) primaryRef.current?.focus();
    prevCameraOn.current = cameraOn;
  }, [cameraOn]);

  async function startCamera() {
    if (streamRef.current || openingRef.current) return;
    openingRef.current = true;
    setMessage(null);
    try {
      const s = await openCamera("environment");
      if (!mountedRef.current || streamRef.current) {
        void stopStream(s);
        return;
      }
      feed.current = [];
      streamRef.current = s;
      setStream(s);
      setCameraOn(true);
    } catch {
      if (mountedRef.current) setMessage(t.hr.cameraOff);
    } finally {
      openingRef.current = false;
    }
  }

  async function measure() {
    const v = videoRef.current;
    if (!v || !(await whenVideoReady(v))) {
      setMessage(t.common.problem);
      return;
    }
    setMessage(null);
    setLeft(SECONDS);
    feed.current = [];
    setPhase("measuring");
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const [{ collectPpg }, { inference, frameStats, isFingerFrame, resampleUniform }] =
        await Promise.all([import("@/capture/ppg"), import("@/inference")]);
      const rec = await collectPpg({
        video: v,
        seconds: SECONDS,
        frameStats,
        isFingerFrame,
        resampleUniform,
        onTick: setLeft,
        onSample: (s) => {
          feed.current.push(s.r);
          if (feed.current.length > 300) feed.current.splice(0, feed.current.length - 300);
          setFinger(s.finger);
        },
        signal: ac.signal,
      });
      stopCamera(); // done: release the camera and the flash before analysing
      setPhase("analysing");
      const p = await inference.predict({
        modality: "hr",
        signal: rec.signal,
        fps: rec.fps,
        finger: rec.finger,
      });
      const issue = p.extras?.hrIssue;
      if (issue === "noFinger" || issue === "motion") {
        setMessage(t.hr.issues[issue]);
        setPhase("idle");
        return;
      }
      setSessionResult(p); // "weak" is stored as an uncertain result with its retry advice
      router.push(afterCheck(locale));
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      setMessage(t.common.problem);
      setPhase("idle");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <CaptureSteps
        title={t.hr.title}
        steps={[t.hr.step1, t.hr.step2, t.hr.step3]}
        spoken={t.hr.spoken}
      />

      {cameraOn && (
        <div
          className="video-frame"
          style={{ aspectRatio: String(aspect), maxHeight: "40dvh" }}
        >
          <video ref={videoRef} playsInline muted aria-label={t.hr.guide} />
          <p className="guide-label">{t.hr.guide}</p>
          <CameraControls
            stream={stream}
            facing="environment"
            onFlip={() => {}}
            hideFlip
            autoTorch
            onAutoTorch={setTorchOn}
          />
        </div>
      )}

      {cameraOn && torch !== null && (
        <Alert role="status" data-testid="torch-status">
          <AlertDescription className="font-medium">
            {torch ? t.hr.torchOn : t.hr.torchMissing}
          </AlertDescription>
        </Alert>
      )}

      {cameraOn && phase === "idle" && <Precheck state={pre} onTakeAnyway={measure} />}
      {cameraOn && phase === "idle" && (
        <Card size="sm" data-testid="hr-preview">
          <CardContent className="gap-3">
            <p className="text-lg font-semibold">{t.hr.previewTitle}</p>
            <PulseWave feed={feed} label={t.hr.pulseChart} />
            <p
              role="status"
              data-testid="hr-steady"
              data-steady={steady}
              className={steady ? "font-semibold text-primary" : "text-muted-foreground"}
            >
              {steady ? t.hr.previewSteady : t.hr.previewHint}
            </p>
          </CardContent>
        </Card>
      )}

      {message && (
        <Alert variant="warning" role="alert" data-testid="hr-message">
          <AlertDescription className="font-medium">{message}</AlertDescription>
        </Alert>
      )}

      {phase === "measuring" && (
        <Card size="sm">
          <CardContent className="gap-3">
            <p role="status" className="sr-only">
              {left <= 5
                ? format(t.hr.remaining, { n: 5 })
                : left <= 10
                  ? format(t.hr.remaining, { n: 10 })
                  : t.hr.measuring}
            </p>
            <p className="flex items-center gap-2 text-lg font-semibold">
              <Heart
                aria-hidden="true"
                className={`size-5 text-primary ${finger ? "hr-beat" : ""}`}
              />
              {t.hr.measuring}
            </p>
            <p
              role="status"
              data-testid="finger-status"
              data-finger={finger}
              className={finger ? "font-medium" : "font-semibold text-destructive"}
            >
              {finger ? t.hr.fingerOk : t.hr.fingerMissing}
            </p>
            <PulseWave feed={feed} label={t.hr.pulseChart} />
            <div className="flex items-center gap-4">
              <CountdownRing
                fraction={(SECONDS - left) / SECONDS}
                label={String(left)}
              />
              <div className="flex-1">
                <Progress
                  value={((SECONDS - left) / SECONDS) * 100}
                  aria-label={t.hr.measuring}
                />
                <p className="mt-2 text-muted-foreground" aria-hidden="true">
                  {format(t.hr.remaining, { n: left })}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
      {phase === "analysing" && (
        <Alert role="status">
          <Loader2 aria-hidden="true" className="animate-spin" />
          <AlertDescription>
            {t.common.working}
            <span className="mt-2 block">
              <ScanBar />
            </span>
          </AlertDescription>
        </Alert>
      )}

      {cameraOn ? (
        <div className="flex flex-col gap-3">
          <Button
            ref={primaryRef}
            type="button"
            size="lg"
            className={`w-full ${pre.held && phase === "idle" ? "precheck-pulse" : ""}`}
            onClick={measure}
            disabled={phase !== "idle" || !pre.held}
          >
            <Heart aria-hidden="true" />
            {t.hr.start}
          </Button>
          <Button type="button" variant="outline" size="lg" onClick={stopCamera}>
            <X aria-hidden="true" />
            {t.hr.stopCamera}
          </Button>
        </div>
      ) : (
        phase !== "analysing" && (
          <Button
            ref={primaryRef}
            type="button"
            size="lg"
            className="w-full"
            onClick={startCamera}
          >
            <Heart aria-hidden="true" />
            {t.hr.openCamera}
          </Button>
        )
      )}
    </div>
  );
}
