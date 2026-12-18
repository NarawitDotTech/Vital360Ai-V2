"use client";

import { Check, Hourglass, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/I18nProvider";
import type { CheckResult } from "@/capture/precheck";
import type { PrecheckState } from "./usePrecheck";
import { Button } from "@/components/ui/button";

type Items = ReturnType<typeof useI18n>["t"]["precheck"]["items"];

/** Plain-language fix for a failed item. */
export function hintFor(c: CheckResult, items: Items): string {
  const it = items[c.id];
  if ("dark" in it) return c.reason === "bright" ? it.bright : it.dark;
  return it.fix;
}

/** Live checklist: each item has an icon AND a word (never colour alone); a polite live region speaks state changes only. */
export function Precheck({
  state,
  onTakeAnyway,
  busy = false,
  testId,
}: {
  state: PrecheckState;
  /** shown (as a small text button) after ~8 s without Ready */
  onTakeAnyway: () => void;
  busy?: boolean;
  testId?: string;
}) {
  const { t } = useI18n();
  const p = t.precheck;
  const firstBad = state.items.find((i) => !i.ok);
  // announce only when the headline changes (ready / waiting / the first problem), never per frame
  const headline = state.held ? p.ready : firstBad ? hintFor(firstBad, p.items) : state.items.length ? p.holdOn : p.looking;
  const [spoken, setSpoken] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setSpoken(headline), 600);
    return () => window.clearTimeout(id);
  }, [headline]);

  return (
    <section
      aria-label={p.title}
      data-testid={testId ?? "precheck"}
      data-ready={state.held}
      className="rounded-xl border bg-card p-4 text-card-foreground"
    >
      <p className="sr-only" role="status" aria-live="polite">
        {spoken}
      </p>
      <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold">
        {state.held ? (
          <Check aria-hidden="true" className="size-6 text-tier-green-fg" />
        ) : (
          <Hourglass aria-hidden="true" className="size-6 text-tier-amber-fg" />
        )}
        <span data-testid="precheck-headline">{state.held ? p.ready : p.title}</span>
      </h2>
      <ul className="flex flex-col gap-1.5">
        {state.items.map((c) => (
          <li
            key={c.id}
            data-testid={`precheck-${c.id}`}
            data-ok={c.ok}
            className="flex items-start gap-2 text-base"
          >
            {c.ok ? (
              <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-tier-green-fg" />
            ) : (
              <X aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-tier-amber-fg" />
            )}
            <span>
              <span className="font-medium">{p.items[c.id].label}</span>
              <span className="sr-only">: {c.ok ? p.okWord : p.fixWord}</span>
              {!c.ok && <span className="block text-amber-900 dark:text-amber-200">{hintFor(c, p.items)}</span>}
            </span>
          </li>
        ))}
        {state.items.length === 0 && <li className="text-muted-foreground">{p.looking}</li>}
      </ul>
      {!state.held && !state.anyway && <p className="mt-2 text-sm text-muted-foreground">{p.waitHint}</p>}
      {!state.held && state.anyway && (
        <div className="mt-2">
          <Button
            type="button"
            variant="link"
            className="h-12 px-0 text-base underline"
            onClick={onTakeAnyway}
            disabled={busy}
            data-testid="take-anyway"
          >
            {p.takeAnyway}
          </Button>
          <p className="text-sm text-muted-foreground">{p.takeAnywayNote}</p>
        </div>
      )}
    </section>
  );
}
