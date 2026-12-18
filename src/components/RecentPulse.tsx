"use client";

import { usePreferences } from "@/components/preferences";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HeartPulse } from "lucide-react";
import { bcp47 } from "@/i18n";
import { listHistory } from "@/storage/db";
import { isMockModel } from "./MockNotice";
import { useI18n } from "./I18nProvider";

export function RecentPulse() {
  const { locale, t } = useI18n();
  const [points, setPoints] = useState<{time: string; value: number}[]>([]);
  useEffect(() => {
    listHistory().then(entries => {
      const pulses = entries.filter(e => e.modality === "hr" && e.heartBpm &&
        e.tier !== "uncertain" && !isMockModel(e.modelVersion));
      setPoints(pulses.filter(e => e.modelVersion === pulses[0].modelVersion)
        .slice(0, 5).reverse().map(e => ({time: e.createdAt, value: Math.round(e.heartBpm!)})));
    }).catch(() => { /* History is optional. */ });
  }, []);
  const { pulse } = usePreferences();
  if (!pulse || points.length < 2) return null;
  const max = Math.max(...points.map(p => p.value));
  const date = new Intl.DateTimeFormat(bcp47[locale], { day: "numeric", month: "short" });
  return (
    <section className="grid gap-3 rounded-2xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <HeartPulse className="size-5 text-primary" aria-hidden="true" />
        {t.checkIn.recent} ({t.checkIn.unit})
      </h2>
      <ol className="flex items-end gap-1">
        {points.map(({time, value}) => (
          <li key={time} className="grid flex-1 justify-items-center gap-1 text-sm">
            <strong>{value}</strong>
            <span className="w-5 rounded-t-md bg-primary" style={{height: 64 * value / max}} />
            <time dateTime={time} className="text-xs text-muted-foreground">{date.format(new Date(time))}</time>
          </li>
        ))}
      </ol>
      <Link className="text-primary underline" href={`/${locale}/history/`}>{t.home.history}</Link>
    </section>
  );
}
