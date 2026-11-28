"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { Comparison } from "@/capture/spot-compare";
import { useI18n } from "../I18nProvider";

export function ComparisonCard({ c }: { c: Comparison }) {
  const { t } = useI18n();
  const x = t.spots.compare;
  const diff = c.verdict === "different";
  const reasonText = {
    growth: x.reasonGrowth,
    colour: x.reasonColour,
    tier: x.reasonTier,
  } as const;
  return (
    <Card data-testid="spot-compare" data-verdict={c.verdict} className={diff ? "border-2 border-tier-amber-border" : undefined}>
      <CardContent className="gap-3">
        <h3 className="flex items-center gap-2 text-lg font-semibold" data-testid="spot-compare-title">
          {diff ? <TriangleAlert aria-hidden="true" className="size-6" /> : <CircleCheck aria-hidden="true" className="size-6" />}
          {diff ? x.differentTitle : x.similarTitle}
        </h3>
        <p className="text-lg leading-relaxed">{diff ? x.differentText : x.similarText}</p>
        {(c.reasons.length > 0 || c.labelChanged) && (
          <ul className="list-disc space-y-1 pl-5">
            {c.reasons.map((r) => (
              <li key={r}>{reasonText[r]}</li>
            ))}
            {c.labelChanged && <li>{x.labelChanged}</li>}
          </ul>
        )}
        <p className="text-sm text-muted-foreground">{x.caveat}</p>
      </CardContent>
    </Card>
  );
}
