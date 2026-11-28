import { describe, expect, it } from "vitest";
import {
  bandpass,
  estimateHeartRate,
  frameStats,
  hrLabel,
  hrTier,
  isFingerFrame,
  resampleUniform,
} from "./hr";

const FPS = 30;

// small deterministic PRNG so the tests never flake
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  };
}

/** Mean-red like signal: big DC level, slow drift, a pulse with a second harmonic, optional noise. */
function pulse(bpm: number, seconds = 25, noise = 0.2, seed = 1): Float32Array {
  const r = rng(seed);
  const f = bpm / 60;
  const n = Math.round(seconds * FPS);
  return Float32Array.from({ length: n }, (_, i) => {
    const t = i / FPS;
    return 200 + 0.4 * t + 0.5 * Math.sin(2 * Math.PI * 0.1 * t) +
      Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t + 0.6) + noise * r() * 2;
  });
}

describe("estimateHeartRate", () => {
  it.each([60, 90, 150])("finds %i bpm within 2", (bpm) => {
    const e = estimateHeartRate(pulse(bpm), FPS);
    expect(e.issue).toBeNull();
    expect(Math.abs(e.bpm - bpm)).toBeLessThan(2);
    expect(e.agree).toBe(true);
    expect(Math.abs(e.bpmPeaks - bpm)).toBeLessThan(4);
  });

  it("still works with moderate noise", () => {
    const e = estimateHeartRate(pulse(75, 25, 1.2, 7), FPS);
    expect(e.issue).toBeNull();
    expect(Math.abs(e.bpm - 75)).toBeLessThan(3);
  });

  it("copes with uneven frame timing after resampling", () => {
    const r = rng(3);
    const times: number[] = [];
    const vals: number[] = [];
    let t = 0;
    while (t < 25000) {
      times.push(t);
      vals.push(200 + Math.sin(2 * Math.PI * (72 / 60) * (t / 1000)));
      t += 33.3 + r() * 30;
    }
    const u = resampleUniform(times, vals, FPS);
    expect(u.length).toBeGreaterThan(700);
    const e = estimateHeartRate(u, FPS);
    expect(Math.abs(e.bpm - 72)).toBeLessThan(2);
  });

  it("pure noise is weak, not a number", () => {
    const r = rng(11);
    const x = Float32Array.from({ length: 25 * FPS }, () => 200 + r() * 4);
    const e = estimateHeartRate(x, FPS);
    expect(e.issue).toBe("weak");
    expect(e.bpm).toBe(0);
  });

  it("big movement bursts are flagged as motion", () => {
    const x = pulse(80, 25, 0.1);
    for (const at of [4, 8, 12, 16, 20]) {
      for (let i = 0; i < FPS; i++) x[at * FPS + i] += 12 * Math.sin(2 * Math.PI * (1.3 + 0.1 * at) * (i / FPS));
    }
    expect(estimateHeartRate(x, FPS).issue).toBe("motion");
  });

  it("no finger coverage is reported first", () => {
    expect(estimateHeartRate(pulse(80), FPS, 0.2).issue).toBe("noFinger");
  });

  it("too short a recording is weak", () => {
    expect(estimateHeartRate(pulse(80, 6), FPS).issue).toBe("weak");
    expect(estimateHeartRate(pulse(80), 0).issue).toBe("weak");
  });
});

describe("helpers", () => {
  it("bandpass removes the DC level and slow drift", () => {
    const y = bandpass(pulse(70, 20, 0), FPS);
    const mean = y.reduce((a, b) => a + b, 0) / y.length;
    expect(Math.abs(mean)).toBeLessThan(0.05);
  });

  it("tiers: 50-100 green, 40-49 and 101-120 amber, else red", () => {
    expect(hrTier(50)).toBe("green");
    expect(hrTier(100.4)).toBe("green");
    expect(hrTier(49.6)).toBe("green");
    expect(hrTier(49)).toBe("amber");
    expect(hrTier(40)).toBe("amber");
    expect(hrTier(101)).toBe("amber");
    expect(hrTier(120)).toBe("amber");
    expect(hrTier(39)).toBe("red");
    expect(hrTier(121)).toBe("red");
    expect([hrLabel(45), hrLabel(70), hrLabel(110)]).toEqual(["low", "normal", "high"]);
  });

  it("finger frame: red, bright and even; not a room or a dark lens", () => {
    const px = (r: number, g: number, b: number, n = 100) =>
      Uint8ClampedArray.from({ length: n * 4 }, (_, i) => [r, g, b, 255][i % 4]);
    expect(isFingerFrame(frameStats(px(220, 40, 30), 100))).toBe(true);
    expect(isFingerFrame(frameStats(px(120, 118, 110), 100))).toBe(false); // grey room
    expect(isFingerFrame(frameStats(px(40, 8, 6), 100))).toBe(false); // covered but dark: no light
    const mixed = Uint8ClampedArray.from({ length: 400 }, (_, i) =>
      i % 8 < 4 ? [250, 20, 20, 255][i % 4] : [10, 10, 10, 255][i % 4]);
    expect(isFingerFrame(frameStats(mixed, 100))).toBe(false); // high spatial variance
  });
});
