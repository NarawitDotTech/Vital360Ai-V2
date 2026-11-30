"use client";

import { CircleCheck, FileText, MapPin, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { SummaryCard } from "./SummaryCard";
import { entryToPrediction } from "./report";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { bcp47, format } from "@/i18n";
import {
  clearHistory,
  deleteHistory,
  listHistory,
  type HistoryEntry,
} from "@/storage/db";
import { Disclaimer } from "./Disclaimer";
import { useI18n } from "./I18nProvider";
import { isMockModel, MockNotice } from "./MockNotice";
import { canNameMatch, className } from "./names";
import { PageTitle } from "./PageTitle";
import { TierBadge } from "./TierBadge";
import { UrgentGuide } from "./UrgentGuide";

export function HistoryView() {
  const { locale, t } = useI18n();
  const selected = useSearchParams().get("summary");
  const router = useRouter();
  const [items, setItems] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  // the delete button disappears with its row: move keyboard focus to the confirmation instead of losing it
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let cancelled = false;
    listHistory().then(
      (list) => {
        if (cancelled) return;
        setItems(list);
        setError(false);
      },
      () => {
        if (cancelled) return;
        setError(true);
        setItems([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [version]);

  const fmtDate = (iso: string) =>
    new Intl.DateTimeFormat(bcp47[locale], {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));

  async function removeOne(id: string) {
    try {
      await deleteHistory(id);
      setNotice(t.history.deleted);
      reload();
    } catch {
      setError(true);
    }
  }
  async function removeAll() {
    try {
      await clearHistory();
      setConfirmAll(false);
      setNotice(t.history.deleted);
      reload();
    } catch {
      setError(true);
    }
  }

  // Older saves already share the exact timestamp assigned by ResultsView.
  const groups = new Map<string, HistoryEntry[]>();
  for (const entry of items ?? []) {
    const key = entry.groupId ?? entry.createdAt;
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  const saved = selected ? groups.get(selected) : undefined;
  if (saved) {
    const predictions = [...saved]
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map(entryToPrediction);
    return (
      <div className="flex flex-col gap-6 text-lg">
        <PageTitle>{t.results.title}</PageTitle>
        <p className="text-muted-foreground">{fmtDate(saved[0].createdAt)}</p>
        <SummaryCard
          parts={predictions.filter((p) => p.modality !== "fusion")}
          fusion={
            predictions.find(
              (p) => p.modality === "fusion" && !isMockModel(p.modelVersion),
            ) ?? null
          }
          context="history"
          busy={false}
          onMakeReport={() => router.push(`/${locale}/report/`)}
        />
        <Disclaimer />
        <Button asChild variant="outline" size="lg">
          <Link href={`/${locale}/history/`}>{t.flow.history}</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <PageTitle>{t.history.title}</PageTitle>
      <p className="text-muted-foreground">{t.history.note}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button asChild variant="outline" size="lg">
          <Link href={`/${locale}/report/`}>
            <FileText aria-hidden="true" />
            {t.report.make}
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href={`/${locale}/spots/`}>
            <MapPin aria-hidden="true" />
            {t.spots.homeLink}
          </Link>
        </Button>
      </div>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t.history.loadFailed}</AlertDescription>
        </Alert>
      )}
      {notice && (
        <Alert
          ref={noticeRef}
          tabIndex={-1}
          variant="success"
          role="status"
          className="outline-none"
        >
          <CircleCheck aria-hidden="true" />
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      {items === null ? (
        <p role="status">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <Card size="sm">
          <CardContent>
            <p>{t.history.empty}</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {Array.from(groups, ([groupId, entries]) => (
              <li key={groupId} className="flex flex-col gap-2">
                <ul className="flex flex-col gap-2">
                  {entries.map((e) => {
                    const what = t.results.modality[e.modality];
                    const date = fmtDate(e.createdAt);
                    return (
                      <li key={e.id}>
                        <Card size="sm" data-tier={e.tier}>
                          <CardContent className="gap-3">
                            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                              <div className="min-w-0">
                                <p className="font-semibold">{what}</p>
                                <p className="text-sm text-muted-foreground">
                                  {date}
                                </p>
                                {canNameMatch(e, t.results) && (
                                  <p className="text-sm">
                                    {format(t.results.similarTo, {
                                      name:
                                        className(
                                          t.results,
                                          e.modality,
                                          e.label,
                                        ) ?? e.label,
                                      pct: Math.round(
                                        (e.probs[e.label] ?? 0) * 100,
                                      ),
                                    })}
                                  </p>
                                )}
                                {e.heartBpm !== undefined && (
                                  <p className="text-sm">
                                    {format(t.hr.bpm, {
                                      n: Math.round(e.heartBpm),
                                    })}
                                  </p>
                                )}
                                {e.breathsPerMin !== undefined && (
                                  <p className="text-sm">
                                    {format(t.results.breaths, {
                                      n: Math.round(e.breathsPerMin),
                                    })}
                                  </p>
                                )}
                              </div>
                              <TierBadge tier={e.tier} />
                            </div>
                            {isMockModel(e.modelVersion) && <MockNotice />}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="self-start"
                              onClick={() => removeOne(e.id)}
                              aria-label={format(t.history.deleteOneLabel, {
                                what,
                                date,
                              })}
                            >
                              <Trash2 aria-hidden="true" />
                              {t.history.deleteOne}
                            </Button>
                          </CardContent>
                        </Card>
                      </li>
                    );
                  })}
                </ul>
                <Button asChild variant="outline" size="lg">
                  <Link
                    href={`/${locale}/history/?summary=${encodeURIComponent(groupId)}`}
                  >
                    {t.flow.summary}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
          {confirmAll ? (
            <Card size="sm">
              <CardContent className="gap-3">
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  onClick={removeAll}
                >
                  <Trash2 aria-hidden="true" />
                  {t.history.confirmAll}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => setConfirmAll(false)}
                >
                  {t.history.keep}
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="self-start"
              onClick={() => setConfirmAll(true)}
            >
              <Trash2 aria-hidden="true" />
              {t.history.deleteAll}
            </Button>
          )}
        </>
      )}
      <Disclaimer />
      <UrgentGuide />
    </div>
  );
}
