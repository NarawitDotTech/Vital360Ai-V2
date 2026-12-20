"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { updatePreferences, usePreferences } from "./preferences";

export function InteractiveBanner({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const { banner, motion } = usePreferences();

  useEffect(() => {
    const hero = ref.current;
    if (!hero || !banner || !motion) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    // Coordinates relative to the centre, from -1 to 1. No React render per pointer move.
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || reduced.matches) return;
      const box = hero.getBoundingClientRect();
      hero.style.setProperty("--pointer-x", String(2 * (event.clientX - box.left) / box.width - 1));
      hero.style.setProperty("--pointer-y", String(2 * (event.clientY - box.top) / box.height - 1));
      hero.dataset.tracking = "true";
    };
    const reset = () => {
      delete hero.dataset.tracking;
      hero.style.removeProperty("--pointer-x");
      hero.style.removeProperty("--pointer-y");
    };

    hero.addEventListener("pointermove", follow);
    hero.addEventListener("pointerleave", reset);
    hero.addEventListener("pointercancel", reset);
    window.addEventListener("blur", reset);
    reduced.addEventListener("change", reset);
    return () => {
      reset();
      hero.removeEventListener("pointermove", follow);
      hero.removeEventListener("pointerleave", reset);
      hero.removeEventListener("pointercancel", reset);
      window.removeEventListener("blur", reset);
      reduced.removeEventListener("change", reset);
    };
  }, [banner, motion]);

  return (
    <section ref={ref} className="prism-hero v-enter relative isolate grid gap-4 overflow-clip rounded-3xl border border-teal-100 bg-linear-to-br from-[#e1faf3] via-[#e3f6f6] to-[#f6fffd] p-5 sm:p-7">
      {children}
    </section>
  );
}

export function BannerMotion() {
  const {t} = useI18n();
  const {banner} = usePreferences();
  const Icon = banner ? Pause : Play;
  return (
    <button type="button" aria-label={banner ? t.settings.pause : t.settings.play}
      className="banner-control grid size-11 shrink-0 place-items-center rounded-full border border-teal-700/20 bg-white/75 text-primary hover:bg-white"
      onClick={() => updatePreferences({banner: !banner})}>
      <Icon className="size-4" aria-hidden="true" fill="currentColor" />
    </button>
  );
}
