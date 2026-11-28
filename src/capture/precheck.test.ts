import { describe, expect, it } from "vitest";
import { checkImage } from "./quality";
import { frameDiff, isReady, precheckHr, precheckResp, precheckSkin, type CheckId } from "./precheck";

type Px = [number, number, number];
function img(w: number, h: number, fn: (x: number, y: number) => number | Px) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = fn(x, y);
      const [r, g, b] = typeof v === "number" ? [v, v, v] : v;
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  return { data, width: w, height: h };
}
const tex = (x: number, y: number) => 110 + ((x * 37 + y * 91 + x * y * 13) % 60);
const fails = (r: { id: CheckId; ok: boolean }[]) => r.filter((c) => !c.ok).map((c) => c.id);

describe("skin precheck", () => {
  const good = img(64, 64, tex);
  it("is ready on a textured, lit, steady frame and agrees with checkImage", () => {
    expect(isReady(precheckSkin(good, good))).toBe(true);
    expect(checkImage(good)).toBeNull();
  });
  it("flags dark, blown, blurry, moving and blank frames", () => {
    expect(precheckSkin(img(64, 64, (x, y) => tex(x, y) - 100), good)[0]).toMatchObject({ ok: false, reason: "dark" });
    expect(precheckSkin(img(64, 64, () => 255), null)[0]).toMatchObject({ ok: false, reason: "bright" });
    expect(fails(precheckSkin(img(64, 64, () => 128), null))).toEqual(expect.arrayContaining(["sharp", "spot"]));
    const moved = img(64, 64, (x, y) => tex(y, x));
    expect(fails(precheckSkin(moved, good))).toContain("still");
  });
  it("blown highlights alone fail the light check", () => {
    const f = img(64, 64, (x) => (x < 20 ? 255 : 120 + (x % 7) * 8));
    expect(precheckSkin(f, null)[0]).toMatchObject({ id: "light", ok: false, reason: "bright" });
  });
});

describe("resp precheck", () => {
  const box = { x: 20, y: 30, w: 60, h: 40 };
  const scene = img(100, 100, (x, y) => tex(x, y));
  it("is ready with a textured chest, steady phone", () => {
    expect(isReady(precheckResp(scene, scene, box))).toBe(true);
  });
  it("flags a blank chest box, shake and backlight", () => {
    const blank = img(100, 100, () => 130);
    expect(fails(precheckResp(blank, blank, box))).toContain("person");
    expect(fails(precheckResp(img(100, 100, (x, y) => tex(y, x)), scene, box))).toContain("steady");
    const back = img(100, 100, (x, y) => (x >= 20 && x < 80 && y >= 30 && y < 70 ? 50 + (x % 5) * 6 : 200));
    expect(fails(precheckResp(back, back, box))).toEqual(["backlight"]);
  });
});

describe("hr precheck", () => {
  const finger = img(16, 16, () => [200, 40, 30]);
  it("is ready for a red, even frame with a flat signal", () => {
    expect(isReady(precheckHr(finger, [200, 201, 200, 202, 200]))).toBe(true);
  });
  it("flags an uncovered lens, a saturated finger and a moving one", () => {
    expect(fails(precheckHr(img(16, 16, (x, y) => tex(x, y)), []))).toContain("cover");
    expect(fails(precheckHr(img(16, 16, () => [255, 120, 120]), []))).toEqual(["pressure"]);
    expect(fails(precheckHr(img(16, 16, () => [90, 20, 15]), []))).toEqual(["pressure"]);
    expect(fails(precheckHr(finger, [100, 200, 120, 215, 130]))).toContain("hold");
  });
});

describe("frameDiff", () => {
  it("is 0 for identical or differently sized frames", () => {
    const a = img(8, 8, tex);
    expect(frameDiff(a, a)).toBe(0);
    expect(frameDiff(img(4, 4, tex), a)).toBe(0);
    expect(frameDiff(null, a)).toBe(0);
  });
});
