"use client";

import { Phone, Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "./I18nProvider";

/** Card 4: short red-flag list for the checks done + one-tap call to 1669. */
export function RedFlagsCard({
  flags,
  index,
}: {
  flags: string[];
  index: number;
}) {
  const { t } = useI18n();
  return (
    <Card
      className="v-enter border-tier-red-border bg-tier-red-bg text-tier-red-fg"
      style={{ ["--i" as string]: index }}
      role="region"
      aria-labelledby="flags-title"
      data-testid="urgent-guide"
    >
      <CardContent className="gap-4">
        <h2
          id="flags-title"
          className="flex items-center gap-3 text-2xl font-bold"
        >
          <Siren aria-hidden="true" className="size-7 shrink-0" />
          {t.summary.flagsTitle}
        </h2>
        <p className="text-lg leading-relaxed">{t.summary.flagsIntro}</p>
        <ul className="list-disc space-y-2 ps-6 text-lg leading-relaxed">
          {flags.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <Button
          asChild
          size="lg"
          variant="destructive"
          className="h-14 w-full text-lg"
        >
          <a href="tel:1669" data-testid="call-1669">
            <Phone aria-hidden="true" />
            {t.summary.call}
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}
