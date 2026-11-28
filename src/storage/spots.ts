// Tracked skin spots. A spot holds small JPEG thumbnails (data URLs) of the analysed crop, stored ONLY in this
// browser's IndexedDB. deleteAllData() drops the whole database, so spot photos go with it.
import type { Prediction, Tier } from "@/inference/types";
import type { SpotStats } from "@/capture/spot-stats";
import { newId, SPOT_STORE, tx } from "./db";

export const BODY_AREAS = ["face", "neck", "chest", "back", "arm", "hand", "leg", "foot", "other"] as const;
export type BodyArea = (typeof BODY_AREAS)[number];
export const INTERVALS = [2, 4, 8] as const;
export type IntervalWeeks = (typeof INTERVALS)[number];
export const DEFAULT_INTERVAL: IntervalWeeks = 4;

export interface SpotCheckin {
  id: string;
  /** ISO 8601 */
  createdAt: string;
  tier: Tier;
  /** Top label, or "uncertain". */
  label: string;
  /** Top 3 class probabilities. */
  probs: Record<string, number>;
  modelVersion: string;
  /** JPEG data URL, <= 256 px square. */
  thumb: string;
  stats: SpotStats;
}

export interface Spot {
  id: string;
  name: string;
  area: BodyArea;
  createdAt: string;
  intervalWeeks: IntervalWeeks;
  /** Oldest first. */
  checkins: SpotCheckin[];
}

export function isBodyArea(v: string): v is BodyArea {
  return (BODY_AREAS as readonly string[]).includes(v);
}

export function topProbs(probs: Record<string, number>, n = 3): Record<string, number> {
  return Object.fromEntries(Object.entries(probs).sort((a, b) => b[1] - a[1]).slice(0, n));
}

export function makeCheckin(
  p: Pick<Prediction, "tier" | "label" | "probs" | "modelVersion">,
  crop: { thumb: string; stats: SpotStats },
  now = new Date(),
): SpotCheckin {
  return {
    id: newId(),
    createdAt: now.toISOString(),
    tier: p.tier,
    label: p.label,
    probs: topProbs(p.probs),
    modelVersion: p.modelVersion,
    thumb: crop.thumb,
    stats: crop.stats,
  };
}

const DAY_MS = 86_400_000;

export function latestCheckin(s: Spot): SpotCheckin {
  return s.checkins[s.checkins.length - 1];
}

/** When the next check is due: last check-in + interval. */
export function nextDue(s: Spot): Date {
  return new Date(new Date(latestCheckin(s).createdAt).getTime() + s.intervalWeeks * 7 * DAY_MS);
}

export function isDue(s: Spot, now = new Date()): boolean {
  return s.checkins.length > 0 && nextDue(s).getTime() <= now.getTime();
}

export function dueSpots(spots: Spot[], now = new Date()): Spot[] {
  return spots.filter((s) => isDue(s, now));
}

export async function createSpot(
  input: { name: string; area: BodyArea; intervalWeeks: IntervalWeeks },
  first: SpotCheckin,
): Promise<Spot> {
  const spot: Spot = {
    id: newId(),
    name: input.name.trim().slice(0, 60),
    area: input.area,
    createdAt: first.createdAt,
    intervalWeeks: input.intervalWeeks,
    checkins: [first],
  };
  await tx(SPOT_STORE, "readwrite", (s) => s.put(spot));
  return spot;
}

export async function getSpot(id: string): Promise<Spot | null> {
  const v = await tx<Spot | undefined>(SPOT_STORE, "readonly", (s) => s.get(id));
  return v ?? null;
}

/** Oldest-created first. */
export async function listSpots(): Promise<Spot[]> {
  const all = await tx<Spot[]>(SPOT_STORE, "readonly", (s) => s.getAll());
  return all.filter((s) => s.checkins?.length).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

export async function addCheckin(spotId: string, c: SpotCheckin): Promise<Spot> {
  const spot = await getSpot(spotId);
  if (!spot) throw new Error("spot not found");
  const next: Spot = { ...spot, checkins: [...spot.checkins, c] };
  await tx(SPOT_STORE, "readwrite", (s) => s.put(next));
  return next;
}

export async function setSpotInterval(spotId: string, intervalWeeks: IntervalWeeks): Promise<void> {
  const spot = await getSpot(spotId);
  if (!spot) return;
  await tx(SPOT_STORE, "readwrite", (s) => s.put({ ...spot, intervalWeeks }));
}

export async function deleteSpot(id: string): Promise<void> {
  await tx(SPOT_STORE, "readwrite", (s) => s.delete(id));
}
