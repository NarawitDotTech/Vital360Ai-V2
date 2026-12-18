"use client";

import { ClipboardList } from "lucide-react";
import dynamic from "next/dynamic";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent } from "@/components/ui/card";
import type { Prediction } from "@/inference/types";
import { useI18n } from "./I18nProvider";
import { TierBadge } from "./TierBadge";
import { measurementText } from "./measurement";
import { tierText } from "./tierText";
import type { SummaryFinding } from "./summary";

// The expanded details (bars, shares) load only when needed, keeping the initial JS small.
const ResultDetailsBody = dynamic(
  () => import("./ResultDetails").then((m) => m.ResultDetailsBody),
  { ssr: false },
);

function Note({ p }: { p: Prediction }) {
  const { t } = useI18n();
  if (p.modality === "hr" && p.extras?.heartBpm) return <>{t.hr.bpmNote}</>;
  if (p.extras?.breathsPerMin !== undefined)
    return <>{t.results.breathsNote}</>;
  if (p.modality === "skin" || p.modality === "audio")
    return <>{t.results.similarNote}</>;
  return null;
}

/** Card 3: one compact row per check; each row expands to the existing details. */
export function SummaryFindings({
  findings,
  parts,
  index,
}: {
  findings: SummaryFinding[];
  parts: Prediction[];
  index: number;
}) {
  const { t } = useI18n();
  return (
    <Card
      className="v-enter"
      style={{ ["--i" as string]: index }}
      role="region"
      aria-labelledby="findings-title"
      data-testid="findings"
    >
      <CardContent className="gap-4">
        <h2
          id="findings-title"
          className="flex items-center gap-3 text-2xl font-bold"
        >
          <ClipboardList aria-hidden="true" className="size-7 text-primary" />
          {t.summary.findingsTitle}
        </h2>
        <Accordion type="multiple" className="gap-3">
          {findings.map((f, i) => {
            const p = parts[i];
            const reading = measurementText(p, t);
            const tier = tierText(p, t);
            return (
              <AccordionItem
                key={`${f.modality}-${i}`}
                value={`${f.modality}-${i}`}
                className="rounded-xl border px-4 not-last:border-b"
                data-testid={`result-${f.modality}`}
                data-tier={f.tier}
              >
                <AccordionTrigger
                  className="min-h-14 gap-3 text-lg font-semibold"
                  aria-label={`${f.name}, ${t.summary.showMore}`}
                >
                  <span className="flex flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <span>{f.name}</span>
                    {reading ? <span className="text-base font-medium text-primary">{t.measurement.tag}</span> : f.demo ? (
                      <span
                        className="rounded-full border border-tier-uncertain-border bg-tier-uncertain-bg px-3 py-1 text-base text-tier-uncertain-fg"
                        data-testid="demo-chip"
                      >
                        {t.summary.demoChip}
                      </span>
                    ) : (
                      <TierBadge tier={f.tier} />
                    )}
                  </span>
                </AccordionTrigger>
                {f.value && (
                  <div
                    className="-mt-1 pb-3"
                    data-testid={
                      f.modality === "hr"
                        ? "hr-bpm"
                        : f.modality === "resp"
                          ? "resp-value"
                          : reading ? "sound-result" : "similar-match"
                    }
                  >
                    <p className="text-lg font-medium">{f.value}</p>
                  </div>
                )}
                <AccordionContent className="space-y-3 text-lg">
                  {reading ? <p>{p.modality === "audio" ? t.measurement.audio : t.measurement.resp}</p> : f.demo ? (
                    <p>{t.results.mockText}</p>
                  ) : (
                    <>
                      <p className="leading-relaxed">{tier.sentence}</p>
                      <p className="text-base text-muted-foreground">
                        <Note p={p} />
                      </p>
                    </>
                  )}
                  {!reading && !f.demo && <ResultDetailsBody p={p} />}
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </CardContent>
    </Card>
  );
}
