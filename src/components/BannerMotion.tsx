"use client";

import { Pause, Play } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { updatePreferences, usePreferences } from "./preferences";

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
