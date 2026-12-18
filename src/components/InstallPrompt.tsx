"use client";

import { getPreferences, updatePreferences, usePreferences } from "@/components/preferences";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Download, X } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { Button } from "./ui/button";

type InstallEvent = Event & { prompt(): Promise<unknown> };

// Dismissal lasts for this document, including client-side route changes.
let dismissed = false;

export function InstallPrompt() {
  const { t: { install: copy, settings } } = useI18n();
  const preferences = usePreferences();
  const [saveFailed, setSaveFailed] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const [platform, setPlatform] = useState<"ios" | "android" | "desktop" | null>(null);
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [steps, setSteps] = useState(false);

  function close() {
    dismissed = true;
    setPlatform(null);
    setOffer(null);
  }

  useEffect(() => {
    if (dismissed || !getPreferences().install || matchMedia("(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone) return;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const timer = window.setTimeout(() => {
      if (!dismissed && getPreferences().install) setPlatform(ios ? "ios" : /Android/.test(navigator.userAgent) ? "android" : "desktop");
    }, 500);
    function capture(event: Event) {
      if (dismissed) return;
      event.preventDefault();
      setOffer(event as InstallEvent);
      // Chrome may become eligible while manual instructions are already open.
      setSteps(false);
    }
    function outside(event: Event) {
      if (event.target instanceof Node && !panel.current?.contains(event.target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("click", outside);
    document.addEventListener("keydown", escape);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  if (!platform) return null;
  async function install() {
    if (!offer) return setSteps(true);
    setOffer(null);
    try {
      await offer.prompt();
      close();
    } catch {
      setSteps(true);
    }
  }
  return (
    <div ref={panel} role="dialog" aria-labelledby="install-heading"
      className="v-enter fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto max-h-[65dvh] max-w-sm overflow-auto rounded-3xl border bg-card p-5 shadow-[0_12px_56px_#053a4040] sm:left-auto sm:right-5">
      <div className="flex items-center gap-3">
        <Image src="/icon.svg" alt="" width={46} height={46} unoptimized />
        <h2 id="install-heading" className="flex-1 font-semibold">{copy.title}</h2>
        <Button variant="ghost" size="icon" className="-mr-2" aria-label={copy.later} onClick={close}><X /></Button>
      </div>
      <p className="my-3 text-sm leading-relaxed text-muted-foreground" aria-live="polite">
        {steps ? copy[platform] : copy.description}
      </p>
      <label className="mb-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" className="size-5 shrink-0 accent-primary"
          checked={!preferences.install}
          onChange={event => setSaveFailed(!updatePreferences({ install: !event.target.checked }))} />
        {copy.hideReminder}
      </label>
      {saveFailed && <p role="alert" className="mb-2 text-sm">{settings.error}</p>}
      <div className="flex flex-wrap gap-2">
        {!steps && <Button variant="ghost" onClick={close}>{copy.later}</Button>}
        <Button className="flex-1" onClick={steps ? close : install}>
          {!steps && <Download aria-hidden="true" />}
          {steps ? copy.done : offer ? copy.install : copy.how}
        </Button>
      </div>
    </div>
  );
}
