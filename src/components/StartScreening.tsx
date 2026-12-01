"use client";

import { HeartPulse, ListChecks, Stethoscope } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { startScreening, type ScreeningMode } from "@/session/results";
import { Button } from "./ui/button";
import { useI18n } from "./I18nProvider";

export function StartScreening() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [error, setError] = useState(false);
  function choose(mode: ScreeningMode) {
    try {
      startScreening(mode);
      router.push(`/${locale}/capture/`);
    } catch {
      setError(true);
    }
  }
  return (
    <Dialog.Root onOpenChange={() => setError(false)}>
      <Dialog.Trigger asChild>
        <Button size="lg" className="w-full">
          <span className="hero-glow flex">
            <HeartPulse aria-hidden="true" />
          </span>
          {t.home.start}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="screening-scrim fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="screening-choices fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-auto rounded-xl border bg-card p-5 text-card-foreground shadow-lg"
        >
          <Dialog.Title className="text-xl font-bold">
            {t.flow.choose}
          </Dialog.Title>
          {(["individual", "guided"] as const).map((mode) => {
            const Icon = mode === "guided" ? ListChecks : Stethoscope;
            return (
              <Button
                key={mode}
                variant="outline"
                className="h-auto justify-start gap-3 whitespace-normal px-4 py-3 text-left"
                onClick={() => choose(mode)}
              >
                <Icon
                  aria-hidden="true"
                  className="size-6 shrink-0 text-primary"
                />
                <span>
                  <span className="block font-semibold">{t.flow[mode]}</span>
                  <span className="block text-sm font-normal text-muted-foreground">
                    {mode === "guided"
                      ? t.flow.guidedHint
                      : t.flow.individualHint}
                  </span>
                </span>
              </Button>
            );
          })}
          {error && <p role="alert">{t.common.problem}</p>}
          <Dialog.Close asChild>
            <Button variant="ghost">{t.common.cancel}</Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
