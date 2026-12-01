"use client";

import {
  Check,
  FileText,
  History,
  Loader2,
  RotateCcw,
  Save,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Prediction } from "@/inference/types";
import {
  needsMoreChecks,
  screeningGroup,
  screeningMode,
  sessionParts,
} from "@/session/results";
import { useSessionResults } from "@/session/useSession";
import { saveHistoryGroup } from "@/storage/db";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Disclaimer } from "./Disclaimer";
import { useI18n } from "./I18nProvider";
import { PageTitle } from "./PageTitle";
import { SummaryCard } from "./SummaryCard";
import { isMockModel } from "./MockNotice";

export function ResultsView() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const results = useSessionResults();
  const parts = useMemo(
    () => (results === null ? null : sessionParts(results)),
    [results],
  );
  const locked = parts !== null && needsMoreChecks(parts);
  useEffect(() => {
    if (locked) router.replace(`/${locale}/capture/`);
  }, [locked, router, locale]);
  // fusion result tagged with the modalities it was computed from, so stale results are never shown
  const key = parts ? parts.map((p) => p.modality).join(",") : "";
  const [fusionState, setFusionState] = useState<{
    key: string;
    value: Prediction | null;
  } | null>(null);
  const savedAt = useRef("");
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");

  useEffect(() => {
    if (locked || !parts || parts.length < 2) return;
    let cancelled = false;
    import("@/inference")
      .then(({ inference }) => inference.predict({ modality: "fusion", parts }))
      .then((f) => !cancelled && setFusionState({ key, value: f }))
      .catch(() => !cancelled && setFusionState({ key, value: null }));
    return () => {
      cancelled = true;
    };
  }, [parts, key, locked]);

  const fusing = !!parts && parts.length >= 2 && fusionState?.key !== key;
  // the combined model is untrained (demo): hide it rather than contradict the AI summary
  const fusedRaw = fusionState?.key === key ? fusionState.value : null;
  const fusion =
    fusedRaw && !isMockModel(fusedRaw.modelVersion) ? fusedRaw : null;

  if (parts === null || locked) return <p role="status">{t.common.loading}</p>;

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

  const shown = fusion ? [fusion, ...parts] : parts;

  async function save(): Promise<boolean> {
    setSaveState("saving");
    if (!savedAt.current) savedAt.current = new Date().toISOString();
    try {
      const groupId = screeningGroup() ?? savedAt.current;
      await saveHistoryGroup(
        shown.map((p, position) => ({
          id: groupId + "/" + p.modality,
          groupId,
          position,
          createdAt: savedAt.current,
          locale,
          modality: p.modality,
          tier: p.tier,
          label: p.label,
          confidence: p.confidence,
          probs: p.probs,
          modelVersion: p.modelVersion,
          tierProbs: p.tierProbs,
          hrIssue: p.extras?.hrIssue,
          breathsPerMin: p.extras?.breathsPerMin,
          heartBpm: p.extras?.heartBpm,
        })),
      );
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
        context={screeningMode()}
        fusion={fusion}
        onMakeReport={() => void makeReport()}
        busy={saveState === "saving"}
      />

      {fusing && (
        <Alert role="status">
          <Loader2 aria-hidden="true" className="animate-spin" />
          <AlertDescription>{t.results.combinedPending}</AlertDescription>
        </Alert>
      )}

      <Disclaimer />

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
