import { describe, expect, it } from "vitest";
import { dictionaries } from "@/i18n";
import type { Prediction } from "@/inference/types";
import { summarize } from "./summary";

const en = dictionaries.en;
const p = (o: Partial<Prediction>): Prediction => ({
  modality: "skin",
  probs: { nevus: 0.7 },
  label: "nevus",
  tier: "green",
  confidence: 0.7,
  modelVersion: "skin-v1",
  latencyMs: 1,
  ...o,
});

describe("summarize", () => {
  it("one check: green, lists the two missing", () => {
    const s = summarize([p({})], null, en);
    expect(s.headline).toBe("Nothing of concern found");
    expect(s.missing).toEqual(["audio", "resp"]);
    expect(s.lines[0]).toMatch(/Closest match/);
  });
  it("all three: nothing missing", () => {
    const s = summarize(
      [
        p({}),
        p({ modality: "audio", label: "normal", probs: { normal: 0.9 } }),
        p({ modality: "resp" }),
      ],
      null,
      en,
    );
    expect(s.missing).toEqual([]);
    expect(s.missingText).toBeNull();
    expect(s.speech).toContain(en.summary.allDone);
  });
  it("mixed tiers: worst wins (red > amber > uncertain > green)", () => {
    expect(
      summarize(
        [p({ tier: "amber" }), p({ modality: "resp", tier: "red" })],
        null,
        en,
      ).tier,
    ).toBe("red");
    expect(
      summarize(
        [p({ tier: "green" }), p({ modality: "resp", tier: "uncertain" })],
        null,
        en,
      ).tier,
    ).toBe("uncertain");
    expect(
      summarize(
        [p({ tier: "uncertain" }), p({ modality: "resp", tier: "amber" })],
        null,
        en,
      ).headline,
    ).toBe("Worth having a clinician look");
  });
  it("uncertain: cannot tell yet, no closest match", () => {
    const s = summarize(
      [p({ tier: "uncertain", label: "uncertain" })],
      null,
      en,
    );
    expect(s.headline).toBe("Cannot tell yet");
    expect(s.lines[0]).not.toMatch(/Closest/);
  });
  it("mock results are demo only and do not drive the headline", () => {
    const only = summarize(
      [p({ modelVersion: "mock-0.1", tier: "red" })],
      null,
      en,
    );
    expect(only.headline).toBe("Cannot tell yet");
    expect(only.demoOnly).toBe(true);
    expect(only.lines[0]).toMatch(/demo only/);
    const mixed = summarize(
      [
        p({ modelVersion: "mock-0.1", tier: "red" }),
        p({ modality: "resp", tier: "green" }),
      ],
      null,
      en,
    );
    expect(mixed.headline).toBe("Nothing of concern found");
    expect(
      summarize(
        [p({ tier: "green" })],
        p({ modality: "fusion", tier: "amber" }),
        en,
      ).tier,
    ).toBe("amber");
  });
  it("breaths per minute and Thai", () => {
    const r = p({ modality: "resp", extras: { breathsPerMin: 17.4 } });
    expect(summarize([r], null, en).lines[0]).toContain(
      "About 17 breaths per minute",
    );
    expect(summarize([r], null, dictionaries.th).lines[0]).toContain("17");
    expect(
      summarize([p({ tier: "red" })], null, dictionaries.th).headline,
    ).toBe("ควรพบแพทย์โดยเร็ว");
  });

  it("structured: findings, actions, red flags", () => {
    const s = summarize(
      [
        p({ tier: "amber", label: "melanoma" }),
        p({ modality: "resp", tier: "red", extras: { breathsPerMin: 28 } }),
        p({ modality: "hr", tier: "green", extras: { heartBpm: 72 } }),
      ],
      null,
      en,
    );
    expect(s.findings.map((f) => f.modality)).toEqual(["skin", "resp", "hr"]);
    expect(s.findings[1].value).toBe("About 28 breaths per minute");
    expect(s.findings[2].value).toContain("72");
    expect(s.actions.length).toBeLessThanOrEqual(3);
    expect(s.actions[0].kind).toBe("clinician");
    expect(s.actions.map((a) => a.kind)).toEqual([
      "clinician",
      "remeasure",
      "track",
    ]);
    expect(s.redFlags.length).toBeLessThanOrEqual(5);
    expect(s.redFlags).toContain(en.summary.flags.skin);
    expect(s.redFlags).toContain(en.summary.flags.faint);
    expect(s.speech).toContain(en.summary.flags.chest);
  });
  it("structured: demo results are marked and carry no value or tracking", () => {
    const s = summarize(
      [p({ modelVersion: "mock-0.1", tier: "red" })],
      null,
      en,
    );
    expect(s.findings[0].demo).toBe(true);
    expect(s.findings[0].value).toBeNull();
    expect(s.actions).toEqual([
      { kind: "retry", text: en.summary.actions.demoOnly },
    ]);
  });
  it("structured: green skin only", () => {
    const s = summarize([p({})], null, dictionaries.th);
    expect(s.actions[0].kind).toBe("none");
    expect(s.findings[0].value).toContain("70%");
    expect(s.redFlags).not.toContain(dictionaries.th.summary.flags.cough);
  });
});

it("measurement-only models don't drive risk advice or produce percentages", () => {
  const cough = p({modelVersion:"yamnet-cough-1.0",modality:"audio",label:"cough-like",tier:"uncertain",probs:{}});
  const breathing = p({modelVersion:"resp-motion-1.0",modality:"resp",tier:"uncertain",extras:{breathsPerMin:15}});
  const s = summarize([cough,breathing],null,en);
  expect(s.headline).toBe(en.measurement.title);
  expect(s.lines[0]).toContain(en.measurement.detected);
  expect(s.lines[1]).toContain("15 breaths");
  expect(s.lines.join(" ")).not.toMatch(/%|demo/i);
  expect(summarize([p({tier:"red"}),cough,breathing],null,en).tier).toBe("red");
});
