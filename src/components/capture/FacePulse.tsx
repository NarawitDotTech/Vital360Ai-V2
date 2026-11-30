"use client";

import { useEffect, useRef, useState } from "react";
import { openCamera, stopStream } from "@/capture/camera";
import { useI18n } from "@/components/I18nProvider";
import { PageTitle } from "@/components/PageTitle";
import { Button } from "@/components/ui/button";
import { format } from "@/i18n";

export function FacePulse() {
  const { t } = useI18n();
  const copy = t.facePulse;
  const video = useRef<HTMLVideoElement>(null);
  const active = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  async function start() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRunning(true);
    setMessage(copy.loading);
    let stream: MediaStream | undefined;
    const release = () => {
      void stopStream(stream);
    };
    controller.signal.addEventListener("abort", release, { once: true });
    try {
      stream = await openCamera("user");
      controller.signal.throwIfAborted();
      const preview = video.current!;
      preview.srcObject = stream;
      await preview.play();
      const { scanFace } = await import("@/capture/facePulse");
      const bpm = await scanFace(preview, controller.signal, (seconds) => {
        setMessage(
          seconds === null
            ? copy.align
            : format(copy.remaining, { n: seconds }),
        );
      });
      if (!controller.signal.aborted)
        setMessage(bpm ? format(copy.result, { bpm }) : copy.retry);
    } catch {
      if (!controller.signal.aborted)
        setMessage(stream ? copy.error : t.hr.cameraOff);
    } finally {
      controller.signal.removeEventListener("abort", release);
      await stopStream(stream);
      if (active.current === controller) {
        active.current = null;
        if (video.current) {
          video.current.srcObject = null;
          setRunning(false);
        }
      }
    }
  }

  function cancel() {
    active.current?.abort();
    // A permission prompt may resolve after cancellation. Its stream is stopped in finally.
    active.current = null;
    const preview = video.current;
    if (preview) {
      preview.srcObject = null;
    }
    setRunning(false);
    setMessage("");
  }

  return (
    <section className="flex flex-col gap-4">
      <PageTitle>{copy.title}</PageTitle>
      <p>{copy.guide}</p>
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        hidden={!running}
        className="aspect-[4/3] w-full -scale-x-100 rounded-xl bg-black object-contain"
      />
      <p role="status" className="text-lg font-semibold">
        {message}
      </p>
      <Button size="lg" onClick={running ? cancel : start}>
        {running ? copy.cancel : copy.start}
      </Button>
      <p className="text-sm text-muted-foreground">{copy.limit}</p>
    </section>
  );
}
