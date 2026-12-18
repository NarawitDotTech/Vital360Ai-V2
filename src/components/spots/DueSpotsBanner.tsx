"use client";

import { usePreferences } from "@/components/preferences";

import { BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { format } from "@/i18n";
import { dueSpots, listSpots } from "@/storage/spots";
import { useI18n } from "../I18nProvider";

/** Home-page banner: tracked spots whose re-check date has passed. Renders nothing otherwise. */
export function DueSpotsBanner() {
  const { locale, t } = useI18n();
  const [n, setN] = useState(0);
  useEffect(() => {
    let off = false;
    listSpots().then(
      (l) => !off && setN(dueSpots(l).length),
      () => {},
    );
    return () => {
      off = true;
    };
  }, []);
  const { reminders } = usePreferences();
  if (!reminders || n === 0) return null;
  return (
    <Alert variant="warning" role="status" data-testid="due-banner">
      <BellRing aria-hidden="true" />
      <AlertDescription className="flex flex-col gap-3">
        <span className="font-medium">{format(t.spots.dueBanner, { n })}</span>
        <Button asChild size="lg" variant="outline" className="self-start">
          <Link href={`/${locale}/spots/`}>{t.spots.dueBannerLink}</Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
