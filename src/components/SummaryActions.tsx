"use client";

import { FileText, ListChecks, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Prediction } from "@/inference/types";
import { useI18n } from "./I18nProvider";
import { TrackSpotCard } from "./spots/TrackSpotCard";
import type { SummaryAction } from "./summary";

/** Card 2: 1-3 short actions, most important first, with buttons where they help. */
export function SummaryActions({
  actions,
  skin,
  onMakeReport,
  busy,
  index,
}: {
  actions: SummaryAction[];
  skin: Prediction | undefined;
  onMakeReport: () => void;
  busy: boolean;
  index: number;
}) {
  const { t } = useI18n();
  const wantsReport = actions.some((a) => a.kind === "clinician");
  const wantsTrack = !!skin && actions.some((a) => a.kind === "track");
  return (
    <Card
      className="v-enter"
      style={{ ["--i" as string]: index }}
      role="region"
      aria-labelledby="actions-title"
      data-testid="actions"
    >
      <CardContent className="gap-4">
        <h2
          id="actions-title"
          className="flex items-center gap-3 text-2xl font-bold"
        >
          <ListChecks aria-hidden="true" className="size-7 text-primary" />
          {t.summary.actionsTitle}
        </h2>
        <ol className="flex flex-col gap-3">
          {actions.map((a, i) => (
            <li key={a.text} className="flex items-start gap-3 text-lg">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-base font-bold text-primary-foreground"
              >
                {i + 1}
              </span>
              <span
                className={`leading-relaxed ${i === 0 ? "font-semibold" : ""}`}
              >
                {a.text}
              </span>
            </li>
          ))}
        </ol>
        {wantsReport && (
          <Button
            type="button"
            size="lg"
            className="h-14 w-full text-lg"
            onClick={onMakeReport}
            disabled={busy}
            data-testid="make-report-action"
          >
            {busy ? (
              <Loader2 aria-hidden="true" className="animate-spin" />
            ) : (
              <FileText aria-hidden="true" />
            )}
            {t.report.make}
          </Button>
        )}
        {wantsTrack && skin && <TrackSpotCard p={skin} />}
      </CardContent>
    </Card>
  );
}
