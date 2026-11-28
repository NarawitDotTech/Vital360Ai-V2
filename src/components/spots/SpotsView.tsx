"use client";

import { BellRing, ChevronRight, FileText, ScanSearch } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { format } from "@/i18n";
import { isDue, latestCheckin, listSpots, nextDue, type Spot } from "@/storage/spots";
import { Disclaimer } from "../Disclaimer";
import { useI18n } from "../I18nProvider";
import { PageTitle } from "../PageTitle";
import { TierBadge } from "../TierBadge";
import { UrgentGuide } from "../UrgentGuide";
import { fmtDate } from "./format";

export function SpotsView() {
  const { locale, t } = useI18n();
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let off = false;
    listSpots().then(
      (l) => !off && setSpots(l),
      () => {
        if (off) return;
        setError(true);
        setSpots([]);
      },
    );
    return () => {
      off = true;
    };
  }, []);

  const now = new Date();
  const sorted = (spots ?? []).slice().sort((a, b) => nextDue(a).getTime() - nextDue(b).getTime());

  return (
    <div className="flex flex-col gap-5">
      <PageTitle>{t.spots.title}</PageTitle>
      <p className="text-muted-foreground">{t.spots.intro}</p>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t.spots.loadFailed}</AlertDescription>
        </Alert>
      )}
      {spots === null ? (
        <p role="status">{t.common.loading}</p>
      ) : sorted.length === 0 ? (
        <Card size="sm">
          <CardContent className="gap-3">
            <p>{t.spots.empty}</p>
            <Button asChild size="lg" className="w-full">
              <Link href={`/${locale}/capture/skin/`}>
                <ScanSearch aria-hidden="true" />
                {t.spots.startCheck}
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="spots-list">
          {sorted.map((s) => {
            const last = latestCheckin(s);
            const due = isDue(s, now);
            return (
              <li key={s.id}>
                <Card size="sm" data-tier={last.tier}>
                  <CardContent className="gap-3">
                    <div className="flex gap-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={last.thumb} alt="" width={80} height={80} className="size-20 shrink-0 rounded-lg border object-cover" />
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <p className="text-lg font-semibold break-words">{s.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {t.spots.areas[s.area]} · {format(t.spots.checks, { n: s.checkins.length })}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <TierBadge tier={last.tier} />
                        </div>
                      </div>
                    </div>
                    <p className="flex items-center gap-2">
                      {due && (
                        <Badge variant="outline" className="gap-1 border-tier-amber-border bg-tier-amber-bg text-tier-amber-fg">
                          <BellRing aria-hidden="true" />
                          {t.spots.dueNow}
                        </Badge>
                      )}
                      <span className="text-sm">{format(t.spots.nextDue, { date: fmtDate(locale, nextDue(s)) })}</span>
                    </p>
                    <Button asChild variant="outline" size="lg">
                      <Link href={`/${locale}/spots/view/?id=${encodeURIComponent(s.id)}`} aria-label={`${t.spots.open}: ${s.name}`}>
                        {t.spots.open}
                        <ChevronRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {sorted.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button asChild variant="outline" size="lg">
            <Link href={`/${locale}/report/`}>
              <FileText aria-hidden="true" />
              {t.report.make}
            </Link>
          </Button>
        </div>
      )}
      <p className="text-sm text-muted-foreground">{t.spots.privacy}</p>
      <Disclaimer />
      <UrgentGuide />
    </div>
  );
}
