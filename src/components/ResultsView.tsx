"use client";

import {
  Check,
  FileText,
  History,
  RotateCcw,
  Save,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { sessionParts } from "@/session/results";
import { useSessionResults } from "@/session/useSession";
import { addHistory, newId } from "@/storage/db";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckComparison } from "./CheckComparison";
import { Disclaimer } from "./Disclaimer";
import { useI18n } from "./I18nProvider";
import { PageTitle } from "./PageTitle";
import { SummaryCard } from "./SummaryCard";

export function ResultsView() {
  const { locale, t } = useI18n();
  const [note, setNote] = useState("");
  const router = useRouter();
  const results = useSessionResults();
  const parts = useMemo(
    () => (results === null ? null : sessionParts(results)),
    [results],
  );
  // stable ids per modality: retrying after a partial failure overwrites instead of duplicating entries
  const saveIds = useRef<{ at: string; ids: Map<string, string> }>({
    at: "",
    ids: new Map(),
  });
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");

  if (parts === null) return <p role="status">{t.common.loading}</p>;

  if (parts.length === 0) {
    return (
      <div className="flex flex-col gap-5">
        <PageTitle>{t.results.title}</PageTitle>
        <p>{t.results.empty}</p>
        <Button asChild size="lg" className="w-full">
          <Link href={`/${locale}/capture/`}>{t.results.startCheck}</Link>
        </Button>
      </div>
    );
  }


  async function save(): Promise<boolean> {
    setSaveState("saving");
    const ids = saveIds.current;
    if (!ids.at) ids.at = new Date().toISOString();
    try {
      for (const p of parts ?? []) {
        if (!ids.ids.has(p.modality)) ids.ids.set(p.modality, newId());
        await addHistory({
          id: ids.ids.get(p.modality),
          createdAt: ids.at,
          locale,
          modality: p.modality,
          tier: p.tier,
          ...(note.trim() ? { note: note.trim() } : {}),
          label: p.label,
          confidence: p.confidence,
          probs: p.probs,
          modelVersion: p.modelVersion,
          ...(p.extras?.breathsPerMin !== undefined
            ? { breathsPerMin: p.extras.breathsPerMin }
            : {}),
          ...(p.extras?.heartBpm ? { heartBpm: p.extras.heartBpm } : {}),
        });
      }
      setSaveState("saved");
      return true;
    } catch {
      setSaveState("error");
      return false;
    }
  }

  async function makeReport() {
    if (saveState === "saved" || (await save()))
      router.push(`/${locale}/report/`);
  }

  return (
    <div className="flex flex-col gap-6 text-lg">
      <PageTitle>{t.results.title}</PageTitle>

      <SummaryCard
        parts={parts}
        fusion={null}
        onMakeReport={() => void makeReport()}
        busy={saveState === "saving"}
      />

      <CheckComparison parts={parts} />
      <Disclaimer />
      <label className="grid gap-2 text-base font-semibold">
        {t.checkIn.note}
        <textarea className="rounded-xl border bg-card p-3 font-normal" rows={2}
          maxLength={400} value={note} onChange={e => setNote(e.target.value)}
          disabled={saveState === "saving" || saveState === "saved"} />
        <span className="text-sm font-normal text-muted-foreground">{t.checkIn.hint}</span>
      </label>

      <div className="flex flex-col gap-3">
        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={() => void save()}
          disabled={saveState === "saving" || saveState === "saved"}
        >
          {saveState === "saved" ? (
            <Check aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {saveState === "saved" ? t.results.saved : t.results.save}
        </Button>
        {saveState === "error" && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{t.results.saveFailed}</AlertDescription>
          </Alert>
        )}
        {saveState === "saved" && (
          <p role="status" className="sr-only">
            {t.results.saved}
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={makeReport}
          disabled={saveState === "saving"}
          data-testid="make-report"
        >
          <FileText aria-hidden="true" />
          {t.report.make}
        </Button>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button asChild variant="outline" size="lg">
            <Link href={`/${locale}/capture/`}>
              <RotateCcw aria-hidden="true" />
              {t.results.again}
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={`/${locale}/history/`}>
              <History aria-hidden="true" />
              {t.results.viewHistory}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
