import type { Modality, Prediction, Tier } from "@/inference/types";
import { format } from "@/i18n";
import type { Dict } from "@/i18n";
import { measurementText } from "./measurement";
import { canNameMatch, className } from "./names";

export type SummaryT = Dict;
export type CheckId = Exclude<Modality, "fusion">;
export const ALL_CHECKS: CheckId[] = ["skin", "audio", "resp"];

const RANK: Record<Tier, number> = { green: 0, uncertain: 1, amber: 2, red: 3 };
const isMock = (p: Prediction) => p.modelVersion.startsWith("mock");

export type ActionKind = "clinician" | "remeasure" | "track" | "retry" | "none";
export interface SummaryAction {
  kind: ActionKind;
  text: string;
}
export interface SummaryFinding {
  modality: Modality;
  name: string;
  tier: Tier;
  tierWord: string;
  demo: boolean;
  /** Key value for the row (closest match + %, breaths/min, bpm); null when there is none. */
  value: string | null;
}

export interface Summary {
  tier: Tier;
  headline: string;
  lines: string[];
  next: string;
  missing: CheckId[];
  missingText: string | null;
  /** True when every part is a demo (mock) result. */
  demoOnly: boolean;
  speech: string;
  /** Up to 3 short actions, most important first. */
  actions: SummaryAction[];
  findings: SummaryFinding[];
  /** Short red-flag symptoms relevant to the checks done (max 5). */
  redFlags: string[];
}

const MAX_FLAGS = 5;

function buildActions(
  parts: Prediction[],
  tier: Tier,
  demoOnly: boolean,
  t: SummaryT,
): SummaryAction[] {
  const a = t.summary.actions;
  const out: SummaryAction[] = [];
  if (demoOnly) out.push({ kind: "retry", text: a.demoOnly });
  else if (tier === "red" || tier === "amber")
    out.push({ kind: "clinician", text: a[tier] });
  else if (tier === "uncertain") out.push({ kind: "retry", text: a.uncertain });
  else out.push({ kind: "none", text: a.green });
  const real = parts.filter((p) => !isMock(p) && !measurementText(p, t));
  const vitalsOff = real.some(
    (p) => (p.modality === "resp" || p.modality === "hr") && p.tier !== "green",
  );
  if (vitalsOff) out.push({ kind: "remeasure", text: a.remeasure });
  if (real.some((p) => p.modality === "skin" && p.tier !== "uncertain"))
    out.push({ kind: "track", text: a.track });
  return out.slice(0, 3);
}

function buildFlags(parts: Prediction[], t: SummaryT): string[] {
  const f = t.summary.flags;
  const has = (m: Modality) => parts.some((p) => p.modality === m);
  const list: string[] = [];
  if (has("skin")) list.push(f.skin);
  if (has("resp") || has("audio")) list.push(f.breath);
  if (has("hr")) list.push(f.heart);
  if (has("resp") || has("audio") || has("hr")) list.push(f.chest);
  if (has("audio")) list.push(f.cough);
  if (has("resp")) list.push(f.blue);
  // fainting/confusion is always shown, so it must survive the cap
  return [...list.slice(0, MAX_FLAGS - 1), f.faint];
}

/** Deterministic, on-device summary of all checks in the session. Demo (mock) results never drive the headline. */
export function summarize(
  parts: Prediction[],
  fusion: Prediction | null,
  t: SummaryT,
): Summary {
  const real = parts.filter((p) => !isMock(p) && !measurementText(p, t));
  const tiered = fusion && !isMock(fusion) ? [...real, fusion] : real;
  const tier = tiered.reduce<Tier>(
    (w, p) => (RANK[p.tier] > RANK[w] ? p.tier : w),
    "green",
  );
  const demoOnly = parts.length > 0 && parts.every(isMock);
  const onlyReadings = !demoOnly && !tiered.length && parts.some(p => measurementText(p, t));
  const finalTier: Tier = tiered.length === 0 ? "uncertain" : tier;

  const findings: SummaryFinding[] = parts.map((p) => {
    const demo = isMock(p);
    let value = measurementText(p, t);
    if (!demo && !value) {
      if (canNameMatch(p, t.results))
        value = format(t.results.similarTo, {
          name: className(t.results, p.modality, p.label) ?? "",
          pct: Math.round((p.probs[p.label] ?? 0) * 100),
        });
      else if (p.extras?.heartBpm)
        value = format(t.hr.bpm, { n: Math.round(p.extras.heartBpm) });
      else if (p.extras?.breathsPerMin !== undefined)
        value = format(t.results.breaths, {
          n: Math.round(p.extras.breathsPerMin),
        });
    }
    return {
      modality: p.modality,
      name: t.results.modality[p.modality],
      tier: p.tier,
      tierWord: t.tiers[p.tier].word,
      demo,
      value,
    };
  });

  const lines = parts.map((p) => {
    const name = t.results.modality[p.modality];
    const reading = measurementText(p,t);
    if (reading) return [name, reading, t.measurement.tag].join(" · ");
    if (isMock(p)) return format(t.summary.demoLine, { name });
    let s = format(t.summary.line, { name, word: t.tiers[p.tier].word });
    if (canNameMatch(p, t.results)) {
      s +=
        " " +
        format(t.results.similarTo, {
          name: className(t.results, p.modality, p.label) ?? "",
          pct: Math.round((p.probs[p.label] ?? 0) * 100),
        }) +
        ".";
    }
    if (p.extras?.heartBpm)
      s += " " + format(t.hr.bpm, { n: Math.round(p.extras.heartBpm) }) + ".";
    const bpm = p.extras?.breathsPerMin;
    if (bpm !== undefined)
      s += " " + format(t.results.breaths, { n: Math.round(bpm) }) + ".";
    return s;
  });

  const done = new Set(parts.map((p) => p.modality));
  const missing = ALL_CHECKS.filter((m) => !done.has(m));
  const missingText = missing.length
    ? format(t.summary.missing, {
        list: missing.map((m) => t.results.modality[m]).join(", "),
      })
    : null;
  const next = onlyReadings ? t.measurement.limitation : demoOnly ? t.summary.demoOnly : t.tiers[finalTier].next;
  const headline = onlyReadings ? t.measurement.title : t.summary.headline[finalTier];
  const actions: SummaryAction[] = onlyReadings ? [{kind: "none", text: t.measurement.limitation}] : buildActions(parts, finalTier, demoOnly, t);
  const redFlags = buildFlags(parts, t);
  const speech = [
    t.summary.title,
    headline,
    t.summary.actionsTitle,
    ...actions.map((x) => x.text),
    t.summary.findingsTitle,
    ...lines,
    missingText ?? t.summary.allDone,
    t.summary.flagsTitle,
    t.summary.flagsIntro,
    ...redFlags,
  ].join(". ");
  return {
    tier: finalTier,
    headline,
    lines,
    next,
    missing,
    missingText,
    demoOnly,
    speech,
    actions,
    findings,
    redFlags,
  };
}
