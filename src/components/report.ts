// Pure helpers for the doctor report. Modalities are handled generically: new check types (e.g. "hr") need no code here.
import type { Dict } from "@/i18n";
import type { Prediction } from "@/inference/types";
import type { HistoryEntry } from "@/storage/db";
import { className } from "./names";

export type RangeKey = "all" | "90" | "30";
export const RANGES: RangeKey[] = ["all", "90", "30"];
const DAY_MS = 86_400_000;

export function filterByRange<T extends { createdAt: string }>(items: T[], range: RangeKey, now = new Date()): T[] {
  if (range === "all") return items;
  const from = now.getTime() - Number(range) * DAY_MS;
  return items.filter((e) => new Date(e.createdAt).getTime() >= from);
}

export function dateSpan(items: { createdAt: string }[]): { from: string; to: string } | null {
  if (!items.length) return null;
  const ts = items.map((e) => e.createdAt).sort();
  return { from: ts[0], to: ts[ts.length - 1] };
}

/** Newest saved check of each check type (fusion excluded), the input of the AI summary. */
export function latestPerModality(entries: HistoryEntry[]): HistoryEntry[] {
  const seen = new Map<string, HistoryEntry>();
  for (const e of entries) {
    if (e.modality === "fusion") continue;
    const cur = seen.get(e.modality);
    if (!cur || e.createdAt > cur.createdAt) seen.set(e.modality, e);
  }
  return [...seen.values()];
}

export function entryToPrediction(e: HistoryEntry): Prediction {
  return {
    modality: e.modality,
    probs: e.probs,
    label: e.label,
    tier: e.tier,
    confidence: e.confidence,
    modelVersion: e.modelVersion,
    latencyMs: 0,
    extras: { breathsPerMin: e.breathsPerMin, heartBpm: heartRate(e) },
  };
}

/** Readable name of any check type; unknown ones fall back to the raw id. */
export function modalityName(t: Dict, m: string): string {
  return (t.results.modality as Record<string, string>)[m] ?? m;
}

/** Heart rate (beats/min) if a newer entry type carries it, under any of the plausible field names. */
export function heartRate(e: object): number | undefined {
  const r = e as Record<string, unknown>;
  for (const k of ["heartBpm", "bpm", "heartRate", "heartRateBpm"]) {
    const v = r[k];
    if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  }
  return undefined;
}

export interface MatchRow {
  name: string;
  pct: number;
}

function nameOf(t: Dict, modality: string, key: string): string {
  const m = modality as Prediction["modality"];
  return className(t.results, m, key) ?? (t.results.labels as Record<string, string>)[key] ?? key;
}

/** Closest match first, then up to two alternatives, as {name, pct}. Empty for demo (mock) results. */
export function matchRows(e: Pick<HistoryEntry, "modality" | "probs" | "label" | "modelVersion">, t: Dict): MatchRow[] {
  if (e.modelVersion.startsWith("mock") || e.modality === "hr" || e.modality === "resp") return [];
  return Object.entries(e.probs)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, v]) => ({ name: nameOf(t, e.modality, k), pct: Math.round(v * 100) }));
}
