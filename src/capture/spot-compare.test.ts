import { describe, expect, it } from "vitest";
import { compareCheckins, deltaE76 } from "./spot-compare";
import { spotStats } from "./spot-stats";

function img(w: number, h: number, fn: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fn(x, y);
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  return { data, width: w, height: h };
}
const skin: [number, number, number] = [220, 180, 150];
const mole: [number, number, number] = [60, 40, 30];
const withSpot = (r: number) => img(40, 40, (x, y) => (Math.hypot(x - 20, y - 20) < r ? mole : skin));

describe("spotStats", () => {
  it("is ~0 dark for plain skin and grows with the spot", () => {
    expect(spotStats(withSpot(0)).dark).toBe(0);
    const small = spotStats(withSpot(5)).dark;
    const big = spotStats(withSpot(9)).dark;
    expect(small).toBeGreaterThan(0.03);
    expect(big).toBeGreaterThan(small * 2);
  });
  it("handles empty input", () => {
    expect(spotStats({ data: [], width: 0, height: 0 }).dark).toBe(0);
  });
});

describe("compareCheckins", () => {
  const mk = (r: number, tier: "green" | "amber" | "red" | "uncertain" = "green", label = "nevus") => ({
    tier,
    label,
    stats: spotStats(withSpot(r)),
  });
  it("same photo looks similar", () => {
    const c = compareCheckins(mk(6), mk(6));
    expect(c.verdict).toBe("similar");
    expect(c.reasons).toEqual([]);
  });
  it("grown dark area looks different", () => {
    const c = compareCheckins(mk(5), mk(9));
    expect(c.verdict).toBe("different");
    expect(c.reasons).toContain("growth");
  });
  it("notable colour change looks different", () => {
    const a = { tier: "green" as const, label: "x", stats: { dark: 0.1, lab: [60, 10, 10] as [number, number, number] } };
    const b = { ...a, stats: { dark: 0.1, lab: [45, 25, 20] as [number, number, number] } };
    expect(deltaE76(a.stats.lab, b.stats.lab)).toBeGreaterThan(10);
    expect(compareCheckins(a, b).reasons).toEqual(["colour"]);
  });
  it("tier rising to amber or red is flagged, falling or green is not", () => {
    expect(compareCheckins(mk(6, "green"), mk(6, "amber")).reasons).toEqual(["tier"]);
    expect(compareCheckins(mk(6, "amber"), mk(6, "red")).tierRose).toBe(true);
    expect(compareCheckins(mk(6, "amber"), mk(6, "green")).verdict).toBe("similar");
    expect(compareCheckins(mk(6, "green"), mk(6, "uncertain")).verdict).toBe("similar");
  });
  it("label change alone is reported but not a reason", () => {
    const c = compareCheckins(mk(6, "green", "nevus"), mk(6, "green", "eczema"));
    expect(c.labelChanged).toBe(true);
    expect(c.verdict).toBe("similar");
  });
});
