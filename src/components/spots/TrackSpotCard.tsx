"use client";

import { usePreferences } from "@/components/preferences";

import { CircleCheck, Lock, MapPin } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { format } from "@/i18n";
import type { Prediction } from "@/inference/types";
import { parseCrop, readRawCrop } from "@/session/skin-crop";
import {
  addCheckin,
  BODY_AREAS,
  createSpot,
  INTERVALS,
  makeCheckin,
  type BodyArea,
  type IntervalWeeks,
} from "@/storage/spots";
import { useI18n } from "../I18nProvider";
import { SelectField } from "./SelectField";

const noop = () => () => {};

/** Opt-in offer after a skin result: keep this spot (small photo, on this phone only) and re-check it later. */
export function TrackSpotCard({ p }: { p: Prediction }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const raw = useSyncExternalStore(noop, readRawCrop, () => "");
  const crop = parseCrop(raw);
  const [open, setOpen] = useState(false);
  const [asNew, setAsNew] = useState(false);
  const [name, setName] = useState("");
  const [area, setArea] = useState<BodyArea>("other");
  const [choice, setWeeks] = useState<IntervalWeeks>();
  const prefs = usePreferences();
  const weeks = choice ?? prefs.weeks;
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error" | "noname">("idle");
  const [savedId, setSavedId] = useState("");

  if (!crop || p.modality !== "skin") return null;
  const thumb = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={crop.thumb} alt="" width={96} height={96} className="size-24 shrink-0 rounded-lg border object-cover" />
  );

  async function addToExisting() {
    if (!crop?.spotId) return;
    setState("saving");
    try {
      await addCheckin(crop.spotId, makeCheckin(p, crop));
      router.push(`/${locale}/spots/view/?id=${encodeURIComponent(crop.spotId)}`);
    } catch {
      setState("error");
    }
  }

  async function saveNew() {
    if (!crop) return;
    if (!name.trim()) {
      setState("noname");
      return;
    }
    setState("saving");
    try {
      const s = await createSpot({ name, area, intervalWeeks: weeks }, makeCheckin(p, crop));
      setSavedId(s.id);
      setState("saved");
    } catch {
      setState("error");
    }
  }

  if (state === "saved") {
    return (
      <Alert variant="success" role="status" data-testid="spot-saved">
        <CircleCheck aria-hidden="true" />
        <AlertDescription className="flex flex-col gap-3">
          <span>{t.spots.saved}</span>
          <Button asChild variant="outline" size="lg" className="self-start">
            <Link href={`/${locale}/spots/view/?id=${encodeURIComponent(savedId)}`}>{t.spots.viewSpot}</Link>
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (crop.spotId && !asNew) {
    return (
      <Card data-testid="spot-add-card">
        <CardContent className="gap-3">
          <div className="flex gap-4">
            {thumb}
            <div className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold">{format(t.spots.addToSpot, { name: crop.spotName ?? "" })}</h2>
              <p className="text-sm text-muted-foreground">{t.spots.addToSpotText}</p>
            </div>
          </div>
          {state === "error" && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{t.spots.saveFailed}</AlertDescription>
            </Alert>
          )}
          <Button type="button" size="lg" className="w-full" onClick={addToExisting} disabled={state === "saving"} data-testid="spot-add-checkin">
            <MapPin aria-hidden="true" />
            {format(t.spots.addToSpot, { name: crop.spotName ?? "" })}
          </Button>
          <Button type="button" variant="outline" size="lg" onClick={() => setAsNew(true)}>
            {t.spots.notThisSpot}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="spot-offer">
      <CardContent className="gap-4">
        <div className="flex gap-4">
          {thumb}
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{t.spots.offerTitle}</h2>
            <p className="flex gap-2 text-sm text-muted-foreground">
              <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{t.spots.offerText}</span>
            </p>
          </div>
        </div>
        {!open ? (
          <Button type="button" variant="outline" size="lg" onClick={() => setOpen(true)} data-testid="spot-track-open">
            <MapPin aria-hidden="true" />
            {t.spots.offerButton}
          </Button>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveNew();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="spot-name" className="font-medium">
                {t.spots.nameLabel}
              </label>
              <input
                id="spot-name"
                data-testid="spot-name"
                value={name}
                maxLength={60}
                placeholder={t.spots.namePlaceholder}
                onChange={(e) => {
                  setName(e.target.value);
                  if (state === "noname") setState("idle");
                }}
                className="h-12 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring"
              />
            </div>
            <SelectField
              label={t.spots.areaLabel}
              value={area}
              testId="spot-area"
              onChange={setArea}
              options={BODY_AREAS.map((a) => ({ value: a, label: t.spots.areas[a] }))}
            />
            <SelectField
              label={t.spots.intervalLabel}
              value={weeks}
              testId="spot-interval"
              onChange={setWeeks}
              options={INTERVALS.map((n) => ({ value: n, label: format(t.spots.intervalOption, { n }) }))}
            />
            {(state === "noname" || state === "error") && (
              <Alert variant={state === "error" ? "destructive" : "warning"} role="alert">
                <AlertDescription>{state === "noname" ? t.spots.nameRequired : t.spots.saveFailed}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={state === "saving"} data-testid="spot-save">
              {t.spots.save}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
