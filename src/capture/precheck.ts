// Live camera pre-check: pure measurements on small downscaled frames (no DOM). Thresholds reuse quality.ts (IMAGE_LIMITS,
// measureImage) and inference/hr.ts (isFingerFrame) so "ready" means the post-capture checks will pass too.
import { isFingerFrame, frameStats } from "@/inference/hr";
import { IMAGE_LIMITS, luma, measureImage, type PixelData } from "./quality";

export type PrecheckMode = "skin" | "resp" | "hr";
export type CheckId = "light" | "sharp" | "still" | "spot" | "steady" | "person" | "backlight" | "cover" | "pressure" | "hold";
/** Which fix hint to show (a check can fail for more than one reason). */
export type CheckReason = "dark" | "bright" | null;

export interface CheckResult {
  id: CheckId;
  ok: boolean;
  reason?: CheckReason;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const PRECHECK_LIMITS = {
  /** share of near-white pixels above which highlights are "blown" */
  blownFraction: 0.2,
  blownLevel: 250,
  /** mean absolute luma change between frames ~0.2 s apart (0-255) */
  stillSkin: 7,
  stillResp: 5,
  /** luma std-dev inside the box: lower = blank wall / covered lens */
  spotSd: 5,
  personSd: 8,
  /** box mean below this share of the surroundings = backlit */
  backlitRatio: 0.55,
  backlitMinSurround: 110,
  /** fingertip red channel: finger is "pressed too hard / too dark" below the isFingerFrame floor, saturated above the ceiling */
  redMin: 110,
  redMax: 248,
  /** spread of mean red over the last ~1 s: a real pulse is a few units (the e2e fake video exaggerates it to ~50); lifting or sliding the finger swings it by 100+ */
  stillRedRange: 60,
} as const;

function crop(img: PixelData, b: Box): PixelData {
  const x0 = Math.max(0, Math.floor(b.x));
  const y0 = Math.max(0, Math.floor(b.y));
  const w = Math.max(0, Math.min(img.width, Math.ceil(b.x + b.w)) - x0);
  const h = Math.max(0, Math.min(img.height, Math.ceil(b.y + b.h)) - y0);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const s = ((y0 + y) * img.width + x0) * 4;
    for (let i = 0; i < w * 4; i++) out[y * w * 4 + i] = img.data[s + i];
  }
  return { data: out, width: w, height: h };
}

/** Mean luma, luma std-dev and the share of near-white pixels. */
export function lumaStats(img: PixelData, skip?: Box): { mean: number; sd: number; blown: number; n: number } {
  const { width: w, height: h, data } = img;
  let s = 0;
  let q = 0;
  let blown = 0;
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (skip && x >= skip.x && x < skip.x + skip.w && y >= skip.y && y < skip.y + skip.h) continue;
      const l = luma(data, (y * w + x) * 4);
      s += l;
      q += l * l;
      if (l >= PRECHECK_LIMITS.blownLevel) blown++;
      n++;
    }
  }
  if (n === 0) return { mean: 0, sd: 0, blown: 0, n: 0 };
  const mean = s / n;
  return { mean, sd: Math.sqrt(Math.max(0, q / n - mean * mean)), blown: blown / n, n };
}

/** Mean absolute luma difference between two same-size frames, optionally inside a box. 0 when sizes differ. */
export function frameDiff(prev: PixelData | null, cur: PixelData, box?: Box): number {
  if (!prev || prev.width !== cur.width || prev.height !== cur.height) return 0;
  const W = cur.width;
  const x0 = box ? Math.max(0, Math.floor(box.x)) : 0;
  const y0 = box ? Math.max(0, Math.floor(box.y)) : 0;
  const x1 = box ? Math.min(W, Math.ceil(box.x + box.w)) : W;
  const y1 = box ? Math.min(cur.height, Math.ceil(box.y + box.h)) : cur.height;
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      sum += Math.abs(luma(cur.data, i) - luma(prev.data, i));
      n++;
    }
  }
  return n ? sum / n : 0;
}

function lightCheck(brightness: number, blown: number): CheckResult {
  if (brightness < IMAGE_LIMITS.dark) return { id: "light", ok: false, reason: "dark" };
  if (brightness > IMAGE_LIMITS.bright || blown > PRECHECK_LIMITS.blownFraction) return { id: "light", ok: false, reason: "bright" };
  return { id: "light", ok: true };
}

/** Skin: `cur` is the guide-box crop (already square, ~256 px). */
export function precheckSkin(cur: PixelData, prev: PixelData | null): CheckResult[] {
  const { brightness, sharpness } = measureImage(cur);
  const st = lumaStats(cur);
  return [
    lightCheck(brightness, st.blown),
    { id: "sharp", ok: sharpness >= IMAGE_LIMITS.blurVariance },
    { id: "still", ok: frameDiff(prev, cur) <= PRECHECK_LIMITS.stillSkin },
    { id: "spot", ok: st.sd >= PRECHECK_LIMITS.spotSd },
  ];
}

/** Breathing: `cur` is the whole small frame; `box` is the chest box in the same pixels. */
export function precheckResp(cur: PixelData, prev: PixelData | null, box: Box): CheckResult[] {
  const inside = lumaStats(crop(cur, box));
  const around = lumaStats(cur, box);
  const whole = lumaStats(cur);
  const backlit = around.mean >= PRECHECK_LIMITS.backlitMinSurround && inside.mean < PRECHECK_LIMITS.backlitRatio * around.mean;
  return [
    lightCheck(whole.mean, whole.blown),
    { id: "steady", ok: frameDiff(prev, cur) <= PRECHECK_LIMITS.stillResp },
    { id: "person", ok: inside.sd >= PRECHECK_LIMITS.personSd },
    { id: "backlight", ok: !backlit },
  ];
}

/** Heart rate: `cur` is the whole tiny frame; `redHistory` the last ~1 s of mean-red values (newest last). */
export function precheckHr(cur: PixelData, redHistory: readonly number[]): CheckResult[] {
  const st = frameStats(cur.data as ArrayLike<number>, cur.width * cur.height);
  // covered = isFingerFrame, except that "too dark" (r below its floor) still counts as covered and is reported by `pressure`
  const dark = st.r < PRECHECK_LIMITS.redMin && st.r > 1.5 * (st.g + 1) && st.r > 1.5 * (st.b + 1) && st.sd <= 35;
  const covered = isFingerFrame(st) || dark;
  const lit = st.r >= PRECHECK_LIMITS.redMin && st.r <= PRECHECK_LIMITS.redMax;
  const tail = redHistory.slice(-5);
  const range = tail.length ? Math.max(...tail) - Math.min(...tail) : 0;
  return [
    { id: "cover", ok: covered },
    { id: "pressure", ok: lit },
    { id: "hold", ok: range <= PRECHECK_LIMITS.stillRedRange },
  ];
}

export const isReady = (items: readonly CheckResult[]): boolean => items.length > 0 && items.every((i) => i.ok);
