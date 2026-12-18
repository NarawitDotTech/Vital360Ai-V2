"use client";

import { usePreferences } from "@/components/preferences";

import { Printer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { compareCheckins } from "@/capture/spot-compare";
import { format } from "@/i18n";
import { listHistory, type HistoryEntry } from "@/storage/db";
import { isDue, latestCheckin, listSpots, nextDue, type Spot } from "@/storage/spots";
import { useI18n } from "../I18nProvider";
import { PageTitle } from "../PageTitle";
import { SelectField } from "../spots/SelectField";
import { fmtDate } from "../spots/format";
import { measurementText } from "../measurement";
import { TierIcon } from "../TierBadge";
import { summarize } from "../summary";
import { isMockModel } from "../MockNotice";
import {
  dateSpan,
  entryToPrediction,
  filterByRange,
  heartRate,
  latestPerModality,
  matchRows,
  modalityName,
  RANGES,
  type RangeKey,
} from "../report";

export function ReportView() {
  const { locale, t } = useI18n();
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [error, setError] = useState(false);
  const prefs = usePreferences();
  const [choice, setRange] = useState<RangeKey>();
  const range = choice ?? prefs.range;
  const [photos, setPhotos] = useState(false);

  useEffect(() => {
    let off = false;
    Promise.all([listHistory(), listSpots().catch(() => [] as Spot[])]).then(
      ([h, s]) => {
        if (off) return;
        setEntries(h);
        setSpots(s);
      },
      () => {
        if (off) return;
        setError(true);
        setEntries([]);
      },
    );
    return () => {
      off = true;
    };
  }, []);

  const now = useMemo(() => new Date(), []);
  const shown = useMemo(() => filterByRange(entries ?? [], range, now), [entries, range, now]);
  const span = dateSpan(shown);
  const summary = useMemo(() => {
    const latest = latestPerModality(shown);
    return latest.length ? summarize(latest.map(entryToPrediction), null, t) : null;
  }, [shown, t]);
  const hasContent = shown.length > 0 || spots.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="no-print flex flex-col gap-5">
        <PageTitle>{t.report.title}</PageTitle>
        <p className="text-muted-foreground">{t.report.intro}</p>
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{t.report.loadFailed}</AlertDescription>
          </Alert>
        )}
        <SelectField
          label={t.report.rangeLabel}
          value={range}
          onChange={setRange}
          testId="report-range"
          options={RANGES.map((r) => ({ value: r, label: t.report.ranges[r] }))}
        />
        <label className="flex min-h-12 items-start gap-3 py-1">
          <input
            type="checkbox"
            className="mt-0.5 size-6 shrink-0 accent-primary"
            checked={photos}
            onChange={(e) => setPhotos(e.target.checked)}
            data-testid="report-photos"
          />
          <span>
            <span className="font-medium">{t.report.includePhotos}</span>
            <span className="block text-sm text-muted-foreground">{t.report.includePhotosHint}</span>
          </span>
        </label>
        <Button type="button" size="lg" className="w-full" onClick={() => window.print()} disabled={entries === null} data-testid="report-print">
          <Printer aria-hidden="true" />
          {t.report.print}
        </Button>
        <div className="rounded-lg bg-muted/70 p-4">
          <h2 className="font-semibold">{t.report.howTitle}</h2>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {t.report.how.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      </div>

      {entries === null ? (
        <p role="status">{t.common.loading}</p>
      ) : !hasContent ? (
        <p className="no-print" data-testid="report-empty">{t.report.noData}</p>
      ) : (
        <article className="report-doc min-w-0 wrap-anywhere rounded-lg border bg-white p-5 text-black" data-testid="report-doc" aria-label={t.report.docTitle}>
          <header className="border-b-2 border-black pb-3">
            <p className="text-sm font-semibold">{t.meta.appName}</p>
            <h1 className="text-2xl font-bold">{t.report.docTitle}</h1>
            <p className="text-sm">{format(t.report.createdOn, { date: fmtDate(locale, now, true) })}</p>
            {span && (
              <p className="text-sm" data-testid="report-period">
                {format(t.report.period, { from: fmtDate(locale, span.from), to: fmtDate(locale, span.to) })}
              </p>
            )}
            <p className="mt-2 font-bold">{t.report.screeningOnly}</p>
          </header>

          {summary && (
            <section className="mt-4" aria-labelledby="rp-sum">
              <h2 id="rp-sum" className="text-lg font-bold">
                {t.report.summaryTitle}
              </h2>
              <p className="font-semibold" data-testid="report-summary">{summary.headline}</p>
              <ul className="list-disc pl-5">
                {summary.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <p>{summary.next}</p>
              <p className="text-sm">{t.report.summaryNote}</p>
            </section>
          )}

          {shown.length > 0 && (
            <section className="mt-4" aria-labelledby="rp-checks">
              <h2 id="rp-checks" className="text-lg font-bold">
                {t.report.checksTitle}
              </h2>
              <div role="region" aria-labelledby="rp-checks" tabIndex={0} className="overflow-x-auto print:overflow-visible">
              <table className="report-table min-w-[36rem] print:min-w-0 mt-1 w-full border-collapse text-sm" data-testid="report-checks">
                <thead>
                  <tr>
                    <th scope="col">{t.report.colDate}</th>
                    <th scope="col">{t.report.colType}</th>
                    <th scope="col">{t.report.colTier}</th>
                    <th scope="col">{t.report.colMatch}</th>
                    <th scope="col">{t.report.colMeasure}</th>
                    <th scope="col">{t.report.colModel}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((e) => {
                    const rows = matchRows(e, t);
                    const reading = measurementText(e,t);
                    const demo = isMockModel(e.modelVersion);
                    const bpm = heartRate(e);
                    return (
                      <tr key={e.id}>
                        <td>{fmtDate(locale, e.createdAt, true)}</td>
                        <td>{modalityName(t, e.modality)}</td>
                        <td>
                          {reading ? t.measurement.tag : demo ? t.summary.demoChip : <span className="inline-flex items-center gap-1 font-semibold">
                            <TierIcon tier={e.tier} className="size-4" />
                            {t.tiers[e.tier].word}
                          </span>}
                        </td>
                        <td>
                          {rows.length === 0 ? (
                            isMockModel(e.modelVersion) ? t.report.demo : "-"
                          ) : (
                            <>
                              <span className="font-semibold">
                                {t.report.closest}: {rows[0].name} ({rows[0].pct}%)
                              </span>
                              {rows.length > 1 && (
                                <span className="block">
                                  {t.report.others}: {rows.slice(1).map((r) => `${r.name} (${r.pct}%)`).join("; ")}
                                </span>
                              )}
                            </>
                          )}
                        </td>
                        <td>
                          {reading}
                          {!reading && !demo && e.breathsPerMin !== undefined && <span className="block">{format(t.results.breaths, { n: Math.round(e.breathsPerMin) })}</span>}
                          {!demo && bpm !== undefined && <span className="block">{format(t.report.heart, { n: bpm })}</span>}
                          {!reading && (demo || (e.breathsPerMin === undefined && bpm === undefined)) && "-"}
                        </td>
                        <td>{e.modelVersion}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </section>
          )}

          {spots.length > 0 && (
            <section className="mt-4" aria-labelledby="rp-spots">
              <h2 id="rp-spots" className="text-lg font-bold">
                {t.report.spotsTitle}
              </h2>
              <ul className="mt-1 flex flex-col gap-3" data-testid="report-spots">
                {spots.map((s) => {
                  const first = s.checkins[0];
                  const last = latestCheckin(s);
                  const cmp = s.checkins.length > 1 ? compareCheckins(first, last) : null;
                  return (
                    <li key={s.id} className="report-spot border p-3">
                      <p className="font-semibold">
                        {s.name} ({t.spots.areas[s.area]})
                      </p>
                      <p className="text-sm">
                        {format(t.report.spotChecks, {
                          n: s.checkins.length,
                          from: fmtDate(locale, first.createdAt),
                          to: fmtDate(locale, last.createdAt),
                        })}
                      </p>
                      <p className="text-sm">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          {t.report.spotLatest}: <TierIcon tier={last.tier} className="size-4" />
                          {t.tiers[last.tier].word}
                        </span>
                        {" · "}
                        {format(t.report.spotNext, { date: fmtDate(locale, nextDue(s)) })}
                        {isDue(s, now) ? ` (${t.spots.dueNow})` : ""}
                      </p>
                      {cmp && (
                        <p className="text-sm">
                          {t.report.spotChange}: {cmp.verdict === "different" ? t.spots.compare.differentTitle : t.spots.compare.similarTitle}
                        </p>
                      )}
                      {photos && (
                        <div className="mt-2 flex gap-3">
                          {[
                            { c: first, label: t.report.photoFirst },
                            ...(s.checkins.length > 1 ? [{ c: last, label: t.report.photoLatest }] : []),
                          ].map(({ c, label }) => (
                            <figure key={c.id}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={c.thumb} alt={`${s.name}, ${label}`} className="size-32 border object-cover" />
                              <figcaption className="text-xs">
                                {label}, {fmtDate(locale, c.createdAt)}
                              </figcaption>
                            </figure>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {spots.length > 0 && <p className="mt-1 text-sm">{t.spots.compare.caveat}</p>}
            </section>
          )}

          <section className="mt-4 border-t pt-3" aria-labelledby="rp-disc">
            <h2 id="rp-disc" className="text-lg font-bold">
              {t.disclaimer.title}
            </h2>
            <p>{t.disclaimer.text}</p>
            <p className="mt-1 font-bold">{t.report.screeningOnly}</p>
          </section>

          <section className="report-notes mt-4" aria-labelledby="rp-notes">
            <h2 id="rp-notes" className="text-lg font-bold">
              {t.report.notesTitle}
            </h2>
            <div className="mt-1 h-48 border border-black" data-testid="report-notes" />
          </section>

          <footer className="mt-4 text-xs">{t.report.footer}</footer>
        </article>
      )}
    </div>
  );
}
