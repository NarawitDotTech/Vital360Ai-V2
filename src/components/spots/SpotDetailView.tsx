"use client";

import { CircleCheck, FileText, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { compareCheckins } from "@/capture/spot-compare";
import { format } from "@/i18n";
import { setRecheck } from "@/session/skin-crop";
import {
  deleteSpot,
  getSpot,
  INTERVALS,
  latestCheckin,
  nextDue,
  setSpotInterval,
  type IntervalWeeks,
  type Spot,
  type SpotCheckin,
} from "@/storage/spots";
import { Disclaimer } from "../Disclaimer";
import { useI18n } from "../I18nProvider";
import { canNameMatch, className } from "../names";
import { PageTitle } from "../PageTitle";
import { TierBadge } from "../TierBadge";
import { UrgentGuide } from "../UrgentGuide";
import { ComparisonCard } from "./ComparisonCard";
import { fmtDate, readQueryId } from "./format";
import { SelectField } from "./SelectField";

const noop = () => () => {};

function Photo({ c, name, locale, label }: { c: SpotCheckin; name: string; locale: "th" | "en"; label: string }) {
  const { t } = useI18n();
  return (
    <figure className="flex min-w-0 flex-col gap-1.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={c.thumb}
        alt={format(t.spots.photoAlt, { name, date: fmtDate(locale, c.createdAt) })}
        className="aspect-square w-full rounded-lg border object-cover"
      />
      <figcaption className="text-sm">
        <strong>{label}</strong>
        <br />
        {fmtDate(locale, c.createdAt)}
      </figcaption>
    </figure>
  );
}

export function SpotDetailView() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const id = useSyncExternalStore(noop, readQueryId, () => "");
  const [spot, setSpot] = useState<Spot | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleted, setDeleted] = useState(false);

  useEffect(() => {
    if (!id) return;
    let off = false;
    getSpot(id).then(
      (s) => !off && setSpot(s),
      () => {
        if (off) return;
        setError(true);
        setSpot(null);
      },
    );
    return () => {
      off = true;
    };
  }, [id]);

  if (deleted) {
    return (
      <div className="flex flex-col gap-5">
        <Alert variant="success" role="status" data-testid="spot-deleted">
          <CircleCheck aria-hidden="true" />
          <AlertDescription>{t.spots.deleted}</AlertDescription>
        </Alert>
        <Button asChild size="lg">
          <Link href={`/${locale}/spots/`}>{t.spots.backToList}</Link>
        </Button>
      </div>
    );
  }
  if (!id || spot === null) {
    return (
      <div className="flex flex-col gap-5">
        <p role="alert">{error ? t.spots.loadFailed : t.spots.notFound}</p>
        <Button asChild size="lg">
          <Link href={`/${locale}/spots/`}>{t.spots.backToList}</Link>
        </Button>
      </div>
    );
  }
  if (spot === undefined) return <p role="status">{t.common.loading}</p>;

  const first = spot.checkins[0];
  const last = latestCheckin(spot);
  const multi = spot.checkins.length > 1;
  const overall = multi ? compareCheckins(first, last) : null;
  const nm = canNameMatch({ modality: "skin", modelVersion: last.modelVersion, label: last.label }, t.results)
    ? className(t.results, "skin", last.label)
    : undefined;

  async function changeInterval(n: IntervalWeeks) {
    if (!spot) return;
    setSpot({ ...spot, intervalWeeks: n });
    try {
      await setSpotInterval(spot.id, n);
    } catch {
      setError(true);
    }
  }
  async function remove() {
    if (!spot) return;
    try {
      await deleteSpot(spot.id);
      setDeleted(true);
    } catch {
      setError(true);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <PageTitle>{spot.name}</PageTitle>
        <p className="text-muted-foreground">
          {t.spots.areas[spot.area]} · {format(t.spots.nextDue, { date: fmtDate(locale, nextDue(spot)) })}
        </p>
      </div>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t.spots.loadFailed}</AlertDescription>
        </Alert>
      )}

      <Card data-tier={last.tier}>
        <CardContent className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t.spots.latest}</h2>
            <TierBadge tier={last.tier} size="lg" />
          </div>
          <p className="text-lg">{t.tiers[last.tier].sentence}</p>
          {nm && (
            <p className="font-medium">
              {format(t.results.similarTo, { name: nm, pct: Math.round((last.probs[last.label] ?? 0) * 100) })}
            </p>
          )}
          <p>
            <strong>{t.results.nextStep}: </strong>
            {t.tiers[last.tier].next}
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          size="lg"
          className="w-full"
          data-testid="spot-recheck"
          onClick={() => {
            setRecheck({ spotId: spot.id, spotName: spot.name });
            router.push(`/${locale}/capture/skin/`);
          }}
        >
          <RefreshCw aria-hidden="true" />
          {t.spots.recheck}
        </Button>
        <p className="text-sm text-muted-foreground">{t.spots.recheckHint}</p>
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="fl-title">
        <h2 id="fl-title" className="text-xl font-semibold">
          {multi ? t.spots.firstLatest : t.spots.latest}
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <Photo c={first} name={spot.name} locale={locale} label={t.spots.first} />
          {multi && <Photo c={last} name={spot.name} locale={locale} label={t.spots.latestPhoto} />}
        </div>
        {overall ? (
          <>
            <h2 className="text-xl font-semibold">{t.spots.compare.title}</h2>
            <ComparisonCard c={overall} />
          </>
        ) : (
          <p>{t.spots.onlyOne}</p>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="tl-title">
        <h2 id="tl-title" className="text-xl font-semibold">
          {t.spots.timeline}
        </h2>
        <ol className="flex flex-col gap-3" data-testid="spot-timeline">
          {spot.checkins
            .map((c, i) => ({ c, prev: i > 0 ? spot.checkins[i - 1] : null }))
            .reverse()
            .map(({ c, prev }) => (
              <li key={c.id}>
                <Card size="sm" data-tier={c.tier}>
                  <CardContent className="flex-row gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.thumb} alt="" width={64} height={64} className="size-16 shrink-0 rounded-lg border object-cover" />
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="font-semibold">{fmtDate(locale, c.createdAt, true)}</p>
                      <div>
                        <TierBadge tier={c.tier} />
                      </div>
                      {prev && (
                        <p className="text-sm">
                          {format(t.spots.vsPrevious, {
                            verdict:
                              compareCheckins(prev, c).verdict === "different"
                                ? t.spots.compare.differentTitle
                                : t.spots.compare.similarTitle,
                          })}
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
        </ol>
      </section>

      <Card size="sm">
        <CardContent className="gap-3">
          <SelectField
            label={t.spots.reminderTitle + ": " + t.spots.intervalLabel}
            value={spot.intervalWeeks}
            onChange={changeInterval}
            options={INTERVALS.map((n) => ({ value: n, label: format(t.spots.intervalOption, { n }) }))}
          />
        </CardContent>
      </Card>

      <Button asChild variant="outline" size="lg">
        <Link href={`/${locale}/report/`}>
          <FileText aria-hidden="true" />
          {t.report.make}
        </Link>
      </Button>

      {confirmDel ? (
        <Card role="group" aria-labelledby="sd-title">
          <CardContent className="gap-3">
            <h2 id="sd-title" className="text-lg font-semibold">
              {t.spots.deleteTitle}
            </h2>
            <p>{t.spots.deleteText}</p>
            <Button type="button" variant="destructive" size="lg" onClick={remove} data-testid="spot-delete-yes">
              <Trash2 aria-hidden="true" />
              {t.spots.deleteYes}
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={() => setConfirmDel(false)}>
              {t.spots.keep}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Button type="button" variant="outline" size="lg" className="self-start" onClick={() => setConfirmDel(true)} data-testid="spot-delete">
          <Trash2 aria-hidden="true" />
          {t.spots.deleteSpot}
        </Button>
      )}

      <p className="text-sm text-muted-foreground">{t.spots.privacy}</p>
      <Disclaimer />
      <UrgentGuide />
    </div>
  );
}
