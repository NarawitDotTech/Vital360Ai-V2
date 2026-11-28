// The analysed skin crop of the current session (small JPEG thumbnail + stats) and the optional "re-check this spot" target.
// Lives in sessionStorage only until the user chooses to track the spot. Never leaves the device.
import type { SpotStats } from "@/capture/spot-stats";
import { KEY_PREFIX } from "@/storage/db";

const CROP_KEY = `${KEY_PREFIX}skincrop`;
const RECHECK_KEY = `${KEY_PREFIX}recheck`;
const RECHECK_TTL_MS = 60 * 60 * 1000;

export interface SkinCrop {
  thumb: string;
  stats: SpotStats;
  /** Set when this photo was taken to re-check an existing spot. */
  spotId?: string;
  spotName?: string;
}

export interface RecheckTarget {
  spotId: string;
  spotName: string;
}

function store(): Storage | undefined {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}

export function readRawCrop(): string {
  try {
    return store()?.getItem(CROP_KEY) ?? "";
  } catch {
    return "";
  }
}

export function parseCrop(raw: string | null): SkinCrop | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<SkinCrop>;
    if (typeof v.thumb !== "string" || !v.stats || !Array.isArray(v.stats.lab)) return null;
    return v as SkinCrop;
  } catch {
    return null;
  }
}

export function setRecheck(t: RecheckTarget): void {
  try {
    store()?.setItem(RECHECK_KEY, JSON.stringify({ ...t, at: Date.now() }));
  } catch {
    /* ignore */
  }
}

export function getRecheck(): RecheckTarget | null {
  try {
    const raw = store()?.getItem(RECHECK_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { spotId?: string; spotName?: string; at?: number };
    if (!v.spotId || typeof v.at !== "number" || Date.now() - v.at > RECHECK_TTL_MS) return null;
    return { spotId: v.spotId, spotName: v.spotName ?? "" };
  } catch {
    return null;
  }
}

export function clearRecheck(): void {
  try {
    store()?.removeItem(RECHECK_KEY);
  } catch {
    /* ignore */
  }
}

/** Save the crop of the photo just analysed; attaches (and consumes) the pending re-check target. */
export function saveSkinCrop(crop: { thumb: string; stats: SpotStats }): void {
  const target = getRecheck();
  clearRecheck();
  const full: SkinCrop = target ? { ...crop, spotId: target.spotId, spotName: target.spotName } : crop;
  try {
    store()?.setItem(CROP_KEY, JSON.stringify(full));
  } catch {
    /* storage full: tracking is simply not offered */
  }
}

export function clearSkinCrop(): void {
  try {
    store()?.removeItem(CROP_KEY);
  } catch {
    /* ignore */
  }
}
