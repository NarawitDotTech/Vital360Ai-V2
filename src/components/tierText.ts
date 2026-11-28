import type { Dict } from "@/i18n";
import type { Prediction } from "@/inference/types";

/** Sentence + next step for a result. Heart rate has its own wording (rest 5 minutes and re-measure; when to call 1669). */
export function tierText(
  p: Pick<Prediction, "modality" | "tier">,
  t: Dict,
): { sentence: string; next: string } {
  if (p.modality === "hr") return t.hr.tier[p.tier];
  const x = t.tiers[p.tier];
  return { sentence: x.sentence, next: x.next };
}
