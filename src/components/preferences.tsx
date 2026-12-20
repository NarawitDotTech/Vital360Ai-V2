"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { KEY_PREFIX } from "@/storage/db";
import { DEFAULT_INTERVAL, INTERVALS, type IntervalWeeks } from "@/storage/spots";
import type { RangeKey } from "./report";
import type { Locale } from "@/i18n";

const KEY = KEY_PREFIX + "preferences";
const CHANGE = "prism-preferences";

export const defaults = {
  language: "th" as Locale,
  dark: false, motion: true, banner: true, large: false, install: true,
  pulse: true, reminders: true, rate: 0.9,
  range: "all" as RangeKey, weeks: DEFAULT_INTERVAL as IntervalWeeks,
};

export type Preferences = typeof defaults;

function snapshot() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

function parse(raw: string | null): Preferences {
  if (!raw) return defaults;
  try {
    const p = JSON.parse(raw);
    return {
      language: p.language === "en" ? "en" : "th",
      dark: p.dark === true,
      motion: p.motion !== false, banner: p.banner !== false,
      large: p.large === true, install: p.install !== false,
      pulse: p.pulse !== false, reminders: p.reminders !== false,
      rate: [0.75, 0.9, 1.1].includes(p.rate) ? p.rate : defaults.rate,
      range: p.range === "90" || p.range === "30" ? p.range : "all",
      weeks: INTERVALS.includes(p.weeks) ? p.weeks : DEFAULT_INTERVAL,
    };
  } catch { return defaults; }
}

export function getPreferences() {
  return parse(snapshot());
}

export function updatePreferences(changes: Partial<Preferences>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({...getPreferences(), ...changes}));
    window.dispatchEvent(new Event(CHANGE));
    return true;
  } catch { return false; }
}

function subscribe(refresh: () => void) {
  window.addEventListener(CHANGE, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(CHANGE, refresh);
    window.removeEventListener("storage", refresh);
  };
}

export function usePreferences() {
  return parse(useSyncExternalStore(subscribe, snapshot, () => null));
}

// Run before paint on document loads only. Client-side locale changes reuse the document.
const restorePreferences = `try {
  const p = JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}));
  const root = document.documentElement.classList;
  if (p?.dark === true) root.add("dark");
  if (p?.large === true) root.add("large-text");
  if (p?.motion === false) root.add("motion-off");
  if (p?.banner === false) root.add("banner-off");
} catch {}`;

export function ApplyPreferences() {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return <script id="prism-preferences" dangerouslySetInnerHTML={{ __html: restorePreferences }} />;
  });

  // Read storage directly so the default server snapshot never overwrites the restored classes.
  useLayoutEffect(() => {
    function apply() {
      const { dark, motion, banner, large } = getPreferences();
      const root = document.documentElement.classList;
      root.toggle("dark", dark);
      root.toggle("motion-off", !motion);
      root.toggle("banner-off", !banner);
      root.toggle("large-text", large);
    }
    apply();
    return subscribe(apply);
  }, []);
  return null;
}
