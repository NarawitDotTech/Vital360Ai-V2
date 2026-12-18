import { format, type Dict } from "@/i18n";

type Reading = { modelVersion: string; label: string; breathsPerMin?: number; extras?: { breathsPerMin?: number } };
export function measurementText(p: Reading, t: Dict): string | null {
  if (p.modelVersion.startsWith("yamnet-cough-")) {
    if (p.label === "cough-like") return t.measurement.detected;
    if (p.label === "no-clear-cough") return t.measurement.absent;
    return t.measurement.retry;
  }
  if (p.modelVersion.startsWith("resp-motion-")) {
    const n = p.extras?.breathsPerMin ?? p.breathsPerMin;
    return n && Number.isFinite(n) ? format(t.results.breaths, { n: Math.round(n) }) : t.measurement.retry;
  }
  return null;
}
