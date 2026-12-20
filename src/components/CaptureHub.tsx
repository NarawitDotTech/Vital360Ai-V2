"use client";

import {
  Camera,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Heart,
  Mic,
  Sparkles,
  Video,
} from "lucide-react";
import Link from "next/link";
import { UrgentGuide } from "./UrgentGuide";
import { useMemo } from "react";
import { RecentPulse } from "./RecentPulse";
import { Button } from "@/components/ui/button";
import { doneModalities } from "@/session/results";
import { useSessionResults } from "@/session/useSession";
import type { Modality } from "@/inference/types";
import { useI18n } from "./I18nProvider";
import { PageTitle } from "./PageTitle";
import { SpeakButton } from "./SpeakButton";

export function CaptureHub() {
  const { locale, t } = useI18n();

  const results = useSessionResults();
  const done = useMemo<Set<Modality>>(
    () => doneModalities(results ?? []),
    [results],
  );

  const items = [
    {
      id: "skin",
      label: t.capture.skin,
      hint: t.capture.skinHint,
      Icon: Camera,
    },
    {
      id: "audio",
      label: t.capture.audio,
      hint: t.capture.audioHint,
      Icon: Mic,
    },
    {
      id: "resp",
      label: t.capture.resp,
      hint: t.capture.respHint,
      Icon: Video,
    },
    {
      id: "hr",
      label: t.capture.hr,
      hint: t.capture.hrHint,
      Icon: Heart,
    },
  ] as const;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-1">
        <p className="text-sm font-semibold text-primary">{t.capture.title}</p>
        <PageTitle>{t.checkIn.title}</PageTitle>
      </div>
      <ul className="grid grid-cols-2 gap-3">
        {items.map(({ id, label, hint, Icon }, i) => (
          <li key={id} className="v-enter" style={{ "--i": i } as React.CSSProperties}>
            <Link href={`/${locale}/capture/${id}/`}
              className="group v-press flex h-full flex-col gap-2 rounded-2xl border bg-card p-3 text-foreground no-underline shadow-xs transition-colors hover:border-primary sm:p-5">
              <span className="flex items-center justify-between">
                <span className="relative grid size-12 place-items-center rounded-2xl bg-accent text-primary dark:bg-transparent dark:justify-items-start motion-safe:transition-transform group-hover:rotate-6">
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                <ChevronRight aria-hidden="true" className="size-5 text-primary dark:text-muted-foreground"/>
              </span>
              <span className="font-semibold leading-snug">{t.checkIn[id]}</span>
              <span className="text-sm font-medium text-primary dark:text-foreground">{label}{(id === "resp" || id === "audio") && <span className="block font-semibold">{t.measurement.tag}</span>}</span>
              <span className="text-sm text-muted-foreground">{hint}</span>
              {done.has(id) && <span className="flex items-center gap-1 text-sm font-semibold text-primary">
                <CircleCheck aria-hidden="true" className="size-4" />{t.capture.done}
              </span>}
            </Link>
          </li>
        ))}
      </ul>
      <details className="rounded-xl border bg-card px-4">
        <summary className="cursor-pointer py-3 font-medium text-primary">{t.checkIn.help}</summary>
        <div className="pb-4"><UrgentGuide /></div>
      </details>
      {done.size > 0 ? (
        <>
          <Button
            asChild
            size="lg"
            className="w-full"
            data-testid="see-summary"
          >
            <Link href={`/${locale}/results/`}>
              <Sparkles aria-hidden="true" />
              {t.capture.seeSummary}
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="w-full">
            <Link href={`/${locale}/results/`}>
              <ClipboardList aria-hidden="true" />
              {t.capture.viewResults}
            </Link>
          </Button>
        </>
      ) : null}
      <RecentPulse />
      <Link className="py-2 font-medium text-primary underline" href={`/${locale}/spots/`}>{t.spots.homeLink}</Link>
      <SpeakButton
        text={[t.checkIn.title, ...items.map(item => item.label + ". " + item.hint)].join(". ")}
        label={t.capture.speak}
      />
    </div>
  );
}
