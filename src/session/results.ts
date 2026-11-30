// Results of the current screening session, passed between pages via sessionStorage
// (static export: no server state). Holds Prediction summaries only, never media.
import type { Modality, Prediction } from "@/inference/types";
import { KEY_PREFIX, newId } from "@/storage/db";
import { clearSkinCrop } from "./skin-crop";

const KEY = `${KEY_PREFIX}session`;

export type ScreeningMode = "individual" | "guided";
export const GUIDED_MINIMUM = 3;
const MODE = KEY + ".mode";
const GROUP = KEY + ".group";

export function screeningMode(storage = safeSession()): ScreeningMode | null {
  const mode = storage?.getItem(MODE);
  return mode === "individual" || mode === "guided" ? mode : null;
}

export function startScreening(mode: ScreeningMode) {
  const storage = safeSession();
  if (!storage) throw new Error("Session storage unavailable");
  storage.setItem(MODE, mode);
  storage.setItem(GROUP, newId());
  clearSessionResults(storage);
}

export function screeningGroup(storage = safeSession()) {
  return storage?.getItem(GROUP);
}

export function needsMoreChecks(results: Prediction[]) {
  return screeningMode() === "guided" && doneModalities(sessionParts(results)).size < GUIDED_MINIMUM;
}

export function afterCheck(locale: string) {
  return `/${locale}/${needsMoreChecks(getSessionResults()) ? "capture" : "results"}/`;
}

/** Drop non-serialisable / heavy parts (heatmap ImageData). */
export function toSerializable(p: Prediction): Prediction {
  const { extras, ...rest } = p;
  const slim: NonNullable<Prediction["extras"]> = {};
  if (extras?.breathsPerMin !== undefined) slim.breathsPerMin = extras.breathsPerMin;
  if (extras?.heartBpm !== undefined) slim.heartBpm = extras.heartBpm;
  if (extras?.hrIssue !== undefined) slim.hrIssue = extras.hrIssue;
  return Object.keys(slim).length > 0 ? { ...rest, extras: slim } : rest;
}

function isPrediction(v: unknown): v is Prediction {
  if (!v || typeof v !== "object") return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.modality === "string" &&
    typeof p.tier === "string" &&
    typeof p.label === "string" &&
    typeof p.confidence === "number" &&
    !!p.probs &&
    typeof p.probs === "object"
  );
}

export function getSessionResults(storage: Storage | undefined = safeSession()): Prediction[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPrediction) : [];
  } catch {
    return [];
  }
}

/** Store (or replace) the latest result for a modality. */
export function setSessionResult(p: Prediction, storage: Storage | undefined = safeSession()): void {
  if (!storage) return;
  const individual = screeningMode(storage) === "individual";
  const rest = individual ? [] : getSessionResults(storage).filter((x) => x.modality !== p.modality);
  try {
    if (individual) storage.setItem(GROUP, newId());
    storage.setItem(KEY, JSON.stringify([...rest, toSerializable(p)]));
  } catch {
    /* storage full or blocked: results page will show the empty state */
  }
}

export function clearSessionResults(storage: Storage | undefined = safeSession()): void {
  try {
    storage?.removeItem(KEY);
    clearSkinCrop();
  } catch {
    /* ignore */
  }
}

/** The non-fusion parts. */
export function sessionParts(results: Prediction[]): Prediction[] {
  return results.filter((r) => r.modality !== "fusion");
}

export function doneModalities(results: Prediction[]): Set<Modality> {
  return new Set(results.map((r) => r.modality));
}

function safeSession(): Storage | undefined {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}

/** Raw sessionStorage payload for useSyncExternalStore: "" when empty or unavailable. */
export function readRawSession(storage: Storage | undefined = safeSession()): string {
  try {
    return storage?.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function parseSession(raw: string | null): Prediction[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPrediction) : [];
  } catch {
    return [];
  }
}
