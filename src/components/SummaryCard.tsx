"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { format } from "@/i18n";
import type { Prediction } from "@/inference/types";
import { useI18n } from "./I18nProvider";
import { RedFlagsCard } from "./RedFlagsCard";
import { SpeakButton } from "./SpeakButton";
import { SummaryActions } from "./SummaryActions";
import { SummaryFindings } from "./SummaryFindings";
import { TierIcon } from "./TierBadge";
import { summarize } from "./summary";

const TINT = {
  green: "border-tier-green-border bg-tier-green-bg text-tier-green-fg",
  amber: "border-tier-amber-border bg-tier-amber-bg text-tier-amber-fg",
  red: "border-tier-red-border bg-tier-red-bg text-tier-red-fg",
  uncertain:
    "border-tier-uncertain-border bg-tier-uncertain-bg text-tier-uncertain-fg",
} as const;

/** The whole summary page body: banner, what to do, what we found, when to get help, remaining checks. */
export function SummaryCard({
  parts,
  fusion,
  onMakeReport,
  busy,
  context,
}: {
  parts: Prediction[];
  fusion: Prediction | null;
  onMakeReport: () => void;
  busy: boolean;
  context?: "history" | "guided" | "individual" | null;
}) {
  const { locale, t } = useI18n();
  const s = useMemo(() => summarize(parts, fusion, t), [parts, fusion, t]);
  return (
    <div className="flex flex-col gap-6">
      <Card
        className={`v-enter ${TINT[s.tier]}`}
        role="region"
        aria-labelledby="ai-summary-title"
        data-testid="ai-summary"
        data-tier={s.tier}
      >
        <CardContent className="items-center gap-3 text-center">
          <TierIcon tier={s.tier} className="size-16 shrink-0" />
          <h2 id="ai-summary-title" className="text-lg font-medium">
            {t.summary.title}
          </h2>
          <p
            className="text-3xl leading-snug font-bold"
            data-testid="ai-summary-headline"
          >
            {s.headline}
          </p>
        </CardContent>
      </Card>

      <SummaryActions
        actions={s.actions}
        skin={
          context !== "history"
            ? parts.find((p) => p.modality === "skin")
            : undefined
        }
        onMakeReport={onMakeReport}
        busy={busy}
        index={1}
      />
      <SummaryFindings findings={s.findings} parts={parts} index={2} />
      <RedFlagsCard flags={s.redFlags} index={3} />

      {context !== "history" &&
        context !== "individual" &&
        s.missing.length > 0 && (
          <section
            className="flex flex-col gap-3"
            aria-label={t.summary.missing.split(":")[0]}
            data-testid="missing-checks"
          >
            <p className="text-lg">{s.missingText}</p>
            {s.missing.map((m) => (
              <Button key={m} asChild variant="outline" size="lg">
                <Link href={`/${locale}/capture/${m}/`}>
                  {format(t.summary.doCheck, { name: t.results.modality[m] })}
                </Link>
              </Button>
            ))}
          </section>
        )}
      <SpeakButton text={s.speech} label={t.summary.speak} />
      <p className="text-base text-muted-foreground">{t.summary.note}</p>
    </div>
  );
}
