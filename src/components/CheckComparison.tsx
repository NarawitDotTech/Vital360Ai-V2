"use client";

import { useEffect, useState } from "react";
import { bcp47, format } from "@/i18n";
import type { Prediction } from "@/inference/types";
import { listHistory, type HistoryEntry } from "@/storage/db";
import { useI18n } from "./I18nProvider";
import { measurementText } from "./measurement";
import { TierBadge } from "./TierBadge";
import { isMockModel } from "./MockNotice";

export function CheckComparison({ parts }: { parts: Prediction[] }) {
  const { t, locale } = useI18n();
  const [history, setHistory] = useState<HistoryEntry[] | null>();
  useEffect(() => {
    listHistory().then(setHistory, () => setHistory(null));
  }, []);
  if (history === undefined) return null;
  if (!history) return <p>{t.history.loadFailed}</p>;
  const checks = parts.filter(p => !isMockModel(p.modelVersion));
  if (!checks.length) return null;

  function reading(data?: { heartBpm?: number; breathsPerMin?: number }) {
    if (data?.heartBpm) return format(t.hr.bpm, { n: Math.round(data.heartBpm) });
    if (data?.breathsPerMin) return format(t.results.breaths, { n: Math.round(data.breathsPerMin) });
  }

  return (
    <section className="grid gap-4 rounded-2xl border bg-card p-4 text-base">
      <h2 className="text-lg font-semibold">{t.checkIn.compare}</h2>
      {checks.map(p => {
        const last = history.find(e => e.modality === p.modality && e.modelVersion === p.modelVersion);
        return (
          <div key={p.modality} className="grid gap-2 border-t pt-3">
            <h3 className="font-medium">{t.results.modality[p.modality]}</h3>
            {last ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="grid content-start gap-2 rounded-xl bg-muted p-3">
                    <span>{t.checkIn.previous} · {new Date(last.createdAt).toLocaleDateString(bcp47[locale])}</span>
                    {measurementText(last, t) ?? <><TierBadge tier={last.tier} />{reading(last)}</>}
                  </div>
                  <div className="grid content-start gap-2 rounded-xl bg-accent p-3">
                    <span>{t.checkIn.now}</span>
                    {measurementText(p, t) ?? <><TierBadge tier={p.tier} />{reading(p.extras)}</>}
                  </div>
                </div>
                {last.note && <p className="whitespace-pre-wrap break-all text-sm">{t.checkIn.previous} · {last.note}</p>}
              </>
            ) : <p className="text-sm text-muted-foreground">{t.checkIn.first}</p>}
          </div>
        );
      })}
    </section>
  );
}
