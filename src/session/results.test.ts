import { describe, expect, it } from "vitest";
import type { Prediction } from "@/inference/types";
import { clearSessionResults, doneModalities, getSessionResults, sessionParts, setSessionResult } from "./results";

const p = (modality: Prediction["modality"], extra: Partial<Prediction> = {}): Prediction => ({
  modality,
  probs: { a: 1 },
  label: "a",
  tier: "green",
  confidence: 1,
  modelVersion: "t",
  latencyMs: 1,
  ...extra,
});

describe("session results", () => {
  it("replaces per modality, strips heatmaps, survives bad JSON", () => {
    clearSessionResults();
    expect(getSessionResults()).toEqual([]);
    setSessionResult(p("skin"));
    setSessionResult(p("skin", { tier: "red" }));
    setSessionResult(p("resp", { extras: { breathsPerMin: 16, heatmap: {} as ImageData } }));
    const r = getSessionResults();
    expect(r).toHaveLength(2);
    expect(r.find((x) => x.modality === "skin")?.tier).toBe("red");
    expect(r.find((x) => x.modality === "resp")?.extras).toEqual({ breathsPerMin: 16 });
    expect([...doneModalities(r)].sort()).toEqual(["resp", "skin"]);
    setSessionResult(p("fusion"));
    expect(sessionParts(getSessionResults())).toHaveLength(2);
    sessionStorage.setItem("v360.session", "{oops");
    expect(getSessionResults()).toEqual([]);
  });
});

it("requires three distinct guided checks and keeps individual readings separate", async () => {
  const { afterCheck, startScreening, screeningGroup } = await import("./results");
  startScreening("guided");
  const group = screeningGroup();
  for (const type of ["skin", "skin", "audio"] as const) {
    setSessionResult(p(type));
    expect(afterCheck("th")).toBe("/th/capture/");
  }
  setSessionResult(p("resp"));
  expect(afterCheck("th")).toBe("/th/results/");
  setSessionResult(p("hr"));
  expect(getSessionResults()).toHaveLength(4);
  expect(screeningGroup()).toBe(group);
  startScreening("individual");
  expect(getSessionResults()).toEqual([]);
  setSessionResult(p("audio"));
  const first = screeningGroup();
  setSessionResult(p("hr"));
  expect(getSessionResults().map(r => r.modality)).toEqual(["hr"]);
  expect(afterCheck("en")).toBe("/en/results/");
  expect(screeningGroup()).not.toBe(first);
});
