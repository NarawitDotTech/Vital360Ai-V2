// Pure comparison of two check-ins of the same spot. Never a diagnosis: it only says "looks similar" or "looks different".
import type { Tier } from "@/inference/types";
import type { SpotStats } from "./spot-stats";

export interface Comparable {
  tier: Tier;
  label: string;
  stats: SpotStats;
}

export type ChangeReason = "growth" | "colour" | "tier";

export interface Comparison {
  verdict: "similar" | "different";
  reasons: ChangeReason[];
  /** Relative change of the dark-area fraction (0.3 = 30% larger). */
  growth: number;
  /** Absolute change of the dark-area fraction. */
  darkDelta: number;
  /** CIE76 colour difference between the mean colours. */
  deltaE: number;
  labelChanged: boolean;
  tierRose: boolean;
}

export const THRESHOLDS = {
  /** Dark area at least this much larger (relative) ... */
  growthRel: 0.25,
  /** ... and at least this much larger in absolute crop share. */
  growthAbs: 0.03,
  /** Mean colour moved by at least this ΔE (CIE76). */
  deltaE: 10,
} as const;

const RANK: Record<Tier, number> = { green: 0, uncertain: 1, amber: 2, red: 3 };

export function deltaE76(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function compareCheckins(a: Comparable, b: Comparable): Comparison {
  const darkDelta = b.stats.dark - a.stats.dark;
  const growth = darkDelta / Math.max(a.stats.dark, 0.02);
  const deltaE = deltaE76(a.stats.lab, b.stats.lab);
  const tierRose = RANK[b.tier] > RANK[a.tier] && (b.tier === "amber" || b.tier === "red");
  const reasons: ChangeReason[] = [];
  if (darkDelta >= THRESHOLDS.growthAbs && growth >= THRESHOLDS.growthRel) reasons.push("growth");
  if (deltaE >= THRESHOLDS.deltaE) reasons.push("colour");
  if (tierRose) reasons.push("tier");
  return {
    verdict: reasons.length ? "different" : "similar",
    reasons,
    growth,
    darkDelta,
    deltaE,
    labelChanged: a.label !== b.label,
    tierRose,
  };
}
