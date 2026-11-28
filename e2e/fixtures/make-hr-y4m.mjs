// Generates e2e/fixtures/hr-72bpm.y4m: a flat red 32x24 video whose red level pulses at exactly 72 bpm (1.2 Hz).
// 30 fps and 600 frames = 24 whole beats, so the loop Chromium plays has no phase jump. Run: node e2e/fixtures/make-hr-y4m.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 32;
const H = 24;
const FPS = 30;
const FRAMES = 600;
const HZ = 1.2;
const clamp = (v) => Math.max(16, Math.min(240, Math.round(v)));
const parts = [Buffer.from(`YUV4MPEG2 W${W} H${H} F${FPS}:1 Ip A1:1 C420jpeg\n`)];
for (let n = 0; n < FRAMES; n++) {
  const ph = 2 * Math.PI * HZ * (n / FPS);
  const R = 205 + 22 * Math.sin(ph) + 6 * Math.sin(2 * ph + 0.6);
  const G = 45;
  const B = 35;
  const y = clamp(16 + (65.481 * R + 128.553 * G + 24.966 * B) / 255);
  const u = clamp(128 + (-37.797 * R - 74.203 * G + 112 * B) / 255);
  const v = clamp(128 + (112 * R - 93.786 * G - 18.214 * B) / 255);
  parts.push(Buffer.from("FRAME\n"), Buffer.alloc(W * H, y), Buffer.alloc((W / 2) * (H / 2), u), Buffer.alloc((W / 2) * (H / 2), v));
}
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "hr-72bpm.y4m"), Buffer.concat(parts));
