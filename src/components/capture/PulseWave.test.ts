import { describe, expect, it } from "vitest";
import { waveSteady } from "./PulseWave";

const pulse = (bpm: number, seconds: number, noise = 0, fps = 30) =>
  Array.from({ length: seconds * fps }, (_, i) => 200 + 3 * Math.sin((2 * Math.PI * bpm * i) / (60 * fps)) + noise * (Math.random() - 0.5));

describe("waveSteady", () => {
  it("is steady for a regular pulse", () => {
    expect(waveSteady(pulse(72, 6))).toBe(true);
    expect(waveSteady(pulse(110, 6, 1))).toBe(true);
  });
  it("is not steady for noise, a flat signal or too little data", () => {
    expect(waveSteady(Array.from({ length: 180 }, () => 200 + 6 * (Math.random() - 0.5)))).toBe(false);
    expect(waveSteady(Array(180).fill(200))).toBe(false);
    expect(waveSteady(pulse(72, 2))).toBe(false);
  });
});
