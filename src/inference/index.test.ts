import { describe, expect, it } from "vitest";
import { Engine } from "./engine";
import type { Manifest, Prediction } from "./types";
import { inference } from "@/inference";

// The bundled manifest now points skin (and audio) at real ONNX models, which need a browser to run (see e2e/skin-model.spec.ts).
// These unit tests exercise the deterministic mock backend through an injected mock manifest instead.
const mockManifest: Manifest = {
  schemaVersion: 1,
  models: [
    { id: "fusion", version: "mock-0.1.0", url: null, sha256: null, bytes: 0, labels: ["low", "moderate", "high"], tiers: { low: "green", moderate: "amber", high: "red" }, threshold: 0.45, temperature: 1 },
    { id: "skin", version: "mock-0.1.0", url: null, sha256: null, bytes: 0, labels: ["benign", "needs-review", "urgent-referral"], tiers: { benign: "green", "needs-review": "amber", "urgent-referral": "red" }, threshold: 0.55, temperature: 1.5 },
    { id: "audio", version: "mock-0.1.0", url: null, sha256: null, bytes: 0, labels: ["normal", "wheeze", "crackle", "cough-abnormal"], tiers: { normal: "green", wheeze: "amber", crackle: "amber", "cough-abnormal": "amber" }, threshold: 0.5, temperature: 1.5 },
  ],
};
const mockEngine = () => new Engine({ manifest: async () => mockManifest });

describe("inference (main-thread fallback, bundled manifest)", () => {
  it("skin: deterministic, filled metadata", async () => {
    const image = { data: new Uint8ClampedArray(8 * 8 * 4).fill(90), width: 8, height: 8, colorSpace: "srgb" } as ImageData;
    const eng = mockEngine();
    const a = await eng.predict({ modality: "skin", image });
    const b = await eng.predict({ modality: "skin", image });
    expect({ ...a, latencyMs: 0 }).toEqual({ ...b, latencyMs: 0 });
    expect(a.modelVersion).toBe("mock-0.1.0");
    expect(a.latencyMs).toBeGreaterThanOrEqual(0);
    expect(Object.keys(a.probs)).toEqual(["benign", "needs-review", "urgent-referral"]);
  });
  it("audio rejects unusable input and never assigns medical risk", async () => {
    const samples = new Float32Array(160000);
    const input = {modality:"audio" as const, samples, sampleRate:16000};
    expect((await inference.predict(input)).label).toBe("uncertain");
    samples.fill(1);
    expect((await inference.predict(input)).label).toBe("uncertain");
    samples.fill(.05);
    for (const score of [.2, .8]) {
      const eng = new Engine({ort: async () => ({run: async () => [0,score]})});
      const p = await eng.predict(input);
      expect(p.label).toBe(score > .5 ? "cough-like" : "no-clear-cough");
      expect(p.tier).toBe("uncertain");
      expect(p.probs).toEqual({});
    }
  });
  it("resp: rate only, no risk class, no number for flat input", async () => {
    const mk = (bpm: number) => new Float32Array(600).map((_, i) => Math.sin((2 * Math.PI * (bpm / 60) * i) / 30));
    const ok = await inference.predict({ modality: "resp", signal: mk(15), fps: 30 });
    expect(ok.tier).toBe("uncertain");
    expect(ok.modelVersion).toBe("resp-motion-1.0");
    expect(ok.extras?.breathsPerMin).toBeCloseTo(15, 0);
    const fast = await inference.predict({ modality: "resp", signal: mk(28), fps: 30 });
    expect(fast.extras?.breathsPerMin).toBeCloseTo(28, 0);
    expect(fast.probs).toEqual({});
    const bad = await inference.predict({ modality: "resp", signal: new Float32Array(600), fps: 30 });
    expect([bad.label, bad.tier]).toEqual(["uncertain", "uncertain"]);
    expect(bad.extras?.breathsPerMin).toBeUndefined();
  });
  it("hr: 72 bpm green with bpm extras, no finger and noise uncertain, 130 bpm red", async () => {
    const mk = (bpm: number) =>
      new Float32Array(750).map((_, i) => 200 + Math.sin((2 * Math.PI * (bpm / 60) * i) / 30) + 0.3 * Math.sin((4 * Math.PI * (bpm / 60) * i) / 30));
    const ok = await inference.predict({ modality: "hr", signal: mk(72), fps: 30 });
    expect(ok.tier).toBe("green");
    expect(ok.modelVersion).not.toMatch(/^mock/);
    expect(ok.extras?.heartBpm).toBeCloseTo(72, 0);
    const fast = await inference.predict({ modality: "hr", signal: mk(130), fps: 30 });
    expect([fast.label, fast.tier]).toEqual(["hr-high", "red"]);
    const none = await inference.predict({ modality: "hr", signal: mk(72), fps: 30, finger: 0.1 });
    expect([none.tier, none.extras?.hrIssue]).toEqual(["uncertain", "noFinger"]);
    const flat = await inference.predict({ modality: "hr", signal: new Float32Array(750).fill(200), fps: 30 });
    expect(flat.tier).toBe("uncertain");
  });
  it("fusion ignores hr", async () => {
    const hr = await inference.predict({ modality: "hr", signal: new Float32Array(750).map((_, i) => Math.sin(i / 4.7)), fps: 30 });
    const f = await mockEngine().predict({ modality: "fusion", parts: [hr] });
    expect(f.tier).toBe("uncertain");
  });
  it("fusion: uncertain with no usable parts; escalates with severe parts", async () => {
    const none = await mockEngine().predict({ modality: "fusion", parts: [] });
    expect(none.tier).toBe("uncertain");
    const part = (modality: "skin" | "audio" | "resp", label: string, tier: "red") =>
      ({ modality, label, tier, probs: { [label]: 1 }, confidence: 1, modelVersion: "x", latencyMs: 0 }) as Prediction;
    const hi = await mockEngine().predict({
      modality: "fusion",
      parts: [part("skin", "urgent-referral", "red"), part("resp", "fast", "red")],
    });
    expect(hi.label).toBe("high");
    expect(hi.tier).toBe("red");
  });
  it("explain is undefined for mock; loadModel resolves", async () => {
    await expect(inference.loadModel("resp")).resolves.toBeUndefined();
    expect(await inference.explain({ modality: "resp", signal: new Float32Array(1), fps: 30 })).toBeUndefined();
  });
});
