// Resting heart rate from a fingertip-over-camera video (photoplethysmography). Pure TS, no DOM.
// Screening only: a rate estimate, never a diagnosis; no SpO2, blood pressure or rhythm claims.
import { fft, nextPow2 } from "./fft";

/** Plausible pulse band: 42-210 bpm. */
export const HR_BAND_HZ = [0.7, 3.5] as const;
/** Below this quality the prediction is "uncertain". */
export const HR_MIN_QUALITY = 0.3;
/** Minimum usable recording, seconds (after the settling period is dropped). */
const MIN_SECONDS = 10;
/** The first seconds after the lens is covered (auto exposure, finger pressure) are discarded. */
const SETTLE_SECONDS = 4;
/** Fraction of frames that must show a finger over the lens. */
export const FINGER_MIN_COVERAGE = 0.8;
/** Fraction of 1 s windows with a burst far above the typical pulse amplitude => "motion". */
export const MOTION_MAX_FRACTION = 0.15;
/** Recordings at least this long (after the settling drop) are also analysed in overlapping sub-windows and fused. */
const FUSE_MIN_SECONDS = 12;
/** Sub-window length and hop, seconds. */
const SUB_SECONDS = 10;
const SUB_MIN_SECONDS = 8;
const SUB_HOP_SECONDS = 2.5;
/** Share of sub-windows that must agree on one rate for the fused estimate to count. */
const FUSE_MIN_SHARE = 0.4;
/** Sub-window rates within this many bpm of the median count as agreeing. */
const FUSE_TOL_BPM = 8;
/** A fundamental below this rate whose 2nd harmonic is at least HARMONIC_RATIO as strong is a mis-assigned sub-harmonic. */
const SUBHARMONIC_BELOW_HZ = 0.95;
const HARMONIC_RATIO = 0.5;
/** Slow-drift residue piles up at the bottom of the band; a rate below LOW_RATE_BPM is only believed at LOW_RATE_QUALITY or better. */
export const LOW_RATE_BPM = 55;
export const LOW_RATE_QUALITY = 0.9;

export type HrIssue = "noFinger" | "motion" | "weak";

export interface HrEstimate {
  /** 0 when no estimate */
  bpm: number;
  /** 0..1 */
  quality: number;
  bpmFft: number;
  bpmPeaks: number;
  /** true when the spectral and the peak-interval estimates agree */
  agree: boolean;
  motion: number;
  issue: HrIssue | null;
}

export interface FrameStats {
  r: number;
  g: number;
  b: number;
  /** std-dev of the red channel across pixels (low = evenly covered) */
  sd: number;
}

/** Mean RGB and red spatial spread of an RGBA pixel buffer (the downscaled camera frame). */
export function frameStats(data: ArrayLike<number>, pixels: number): FrameStats {
  let r = 0;
  let g = 0;
  let b = 0;
  let rr = 0;
  for (let p = 0; p < pixels; p++) {
    const i = p * 4;
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    rr += data[i] * data[i];
  }
  if (pixels === 0) return { r: 0, g: 0, b: 0, sd: 0 };
  const mr = r / pixels;
  return { r: mr, g: g / pixels, b: b / pixels, sd: Math.sqrt(Math.max(0, rr / pixels - mr * mr)) };
}

/** A fingertip over lens and flash: frame is very red, bright enough and evenly lit. */
export function isFingerFrame(s: FrameStats): boolean {
  return s.r >= 110 && s.r > 1.5 * (s.g + 1) && s.r > 1.5 * (s.b + 1) && s.sd <= 35;
}

/** Resample irregularly timed samples (ms) to a uniform grid at `fs` Hz by linear interpolation. */
export function resampleUniform(times: ArrayLike<number>, values: ArrayLike<number>, fs: number): Float32Array {
  const n = Math.min(times.length, values.length);
  if (n < 2 || !(fs > 0)) return new Float32Array(0);
  const span = (times[n - 1] - times[0]) / 1000;
  const m = Math.floor(span * fs) + 1;
  const out = new Float32Array(m);
  let j = 0;
  for (let k = 0; k < m; k++) {
    const t = times[0] + (k / fs) * 1000;
    while (j < n - 2 && times[j + 1] < t) j++;
    const dt = times[j + 1] - times[j];
    const a = dt > 0 ? Math.min(1, Math.max(0, (t - times[j]) / dt)) : 0;
    out[k] = values[j] * (1 - a) + values[j + 1] * a;
  }
  return out;
}

function detrend(x: ArrayLike<number>): Float64Array {
  const n = x.length;
  let sx = 0;
  let sy = 0;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sx += i;
    sy += x[i];
    sxy += i * x[i];
    sxx += i * i;
  }
  const den = n * sxx - sx * sx;
  const slope = den === 0 ? 0 : (n * sxy - sx * sy) / den;
  const icpt = (sy - slope * sx) / n;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = x[i] - (icpt + slope * i);
  return out;
}

/** Zero-phase band-pass (FFT mask with raised-cosine edges) of the linearly detrended signal. */
export function bandpass(signal: ArrayLike<number>, fs: number, lo = HR_BAND_HZ[0], hi = HR_BAND_HZ[1]): Float64Array {
  const n = signal.length;
  if (n < 4 || !(fs > 0)) return new Float64Array(n);
  const x = detrend(signal);
  const N = nextPow2(n * 2);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let i = 0; i < n; i++) re[i] = Number.isFinite(x[i]) ? x[i] : 0;
  fft(re, im);
  const binHz = fs / N;
  const edge = 0.15; // Hz
  for (let k = 0; k < N; k++) {
    const f = (k <= N / 2 ? k : N - k) * binHz;
    let g = 1;
    if (f < lo - edge || f > hi + edge) g = 0;
    else if (f < lo) g = 0.5 - 0.5 * Math.cos((Math.PI * (f - (lo - edge))) / edge);
    else if (f > hi) g = 0.5 + 0.5 * Math.cos((Math.PI * (f - hi)) / edge);
    re[k] *= g;
    im[k] *= g;
  }
  // inverse FFT via conjugation
  for (let k = 0; k < N; k++) im[k] = -im[k];
  fft(re, im);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = re[i] / N;
  return out;
}

/** Peak bin of the strongest line within +-3 bins of `k` (0 outside the band). */
function localMax(pw: (k: number) => number, k: number, lo: number, hi: number): number {
  let m = 0;
  let at = k;
  for (let j = Math.max(lo, k - 3); j <= Math.min(hi, k + 3); j++) {
    if (pw(j) > m) {
      m = pw(j);
      at = j;
    }
  }
  return m > 0 ? at : -1;
}

/** Low-frequency noise or a strong 2nd harmonic can win the spectrum: if the peak is a slow rate and the line at twice its frequency is nearly as strong, the pulse is at 2f. */
export function correctSubHarmonic(pw: (k: number) => number, peak: number, lo: number, hi: number, binHz: number): number {
  if (peak * binHz >= SUBHARMONIC_BELOW_HZ) return peak;
  const k2 = localMax(pw, 2 * peak, lo, hi);
  return k2 > 0 && pw(k2) >= HARMONIC_RATIO * pw(peak) ? k2 : peak;
}

interface Spectrum {
  hz: number;
  quality: number;
}

function spectralPeak(x: Float64Array, fs: number): Spectrum | null {
  const n = x.length;
  const nFft = nextPow2(Math.max(n * 8, 4096));
  const re = new Float64Array(nFft);
  const im = new Float64Array(nFft);
  for (let i = 0; i < n; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
  fft(re, im);
  const binHz = fs / nFft;
  const lo = Math.max(1, Math.ceil(HR_BAND_HZ[0] / binHz));
  const hi = Math.min(nFft / 2 - 1, Math.floor(HR_BAND_HZ[1] / binHz));
  const pw = (k: number) => re[k] * re[k] + im[k] * im[k];
  let peak = lo;
  let total = 0;
  for (let k = lo; k <= hi; k++) {
    total += pw(k);
    if (pw(k) > pw(peak)) peak = k;
  }
  if (total <= 1e-18) return null;
  peak = correctSubHarmonic(pw, peak, lo, hi, binHz);
  let delta = 0;
  if (peak > lo && peak < hi) {
    const a = Math.log(Math.sqrt(pw(peak - 1)) + 1e-30);
    const b = Math.log(Math.sqrt(pw(peak)) + 1e-30);
    const c = Math.log(Math.sqrt(pw(peak + 1)) + 1e-30);
    const d = a - 2 * b + c;
    if (d < 0) delta = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d));
  }
  // Power around the peak and its harmonics counts as signal (a real pulse is not a pure sine); the rest of the band is noise.
  const half = Math.ceil(2 / (n / fs) / binHz);
  const counted = new Uint8Array(nFft / 2);
  let sig = 0;
  for (const mult of [1, 2, 0.5]) {
    const c = Math.round(peak * mult);
    for (let k = Math.max(lo, c - half); k <= Math.min(hi, c + half); k++) {
      if (!counted[k]) {
        counted[k] = 1;
        sig += pw(k);
      }
    }
  }
  const noise = Math.max(total - sig, 1e-9 * total);
  const snrDb = 10 * Math.log10(sig / noise);
  return { hz: (peak + delta) * binHz, quality: Math.max(0, Math.min(1, (snrDb - 1) / 8)) };
}

/** Beat-to-beat estimate: local maxima of the band-passed signal at least 0.6 periods apart, mean of the plausible intervals. */
function peakIntervalBpm(x: Float64Array, fs: number, hintHz: number): number {
  const minGap = Math.max(2, Math.floor((0.6 * fs) / hintHz));
  const cand: number[] = [];
  for (let i = 1; i < x.length - 1; i++) if (x[i] > x[i - 1] && x[i] >= x[i + 1] && x[i] > 0) cand.push(i);
  const chosen: number[] = [];
  for (const i of [...cand].sort((a, b) => x[b] - x[a])) {
    if (chosen.every((j) => Math.abs(j - i) >= minGap)) chosen.push(i);
  }
  chosen.sort((a, b) => a - b);
  const pos = chosen.map((i) => {
    const a = x[i - 1];
    const b = x[i];
    const c = x[i + 1];
    const d = a - 2 * b + c;
    return i + (d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : 0);
  });
  const iv: number[] = [];
  for (let k = 1; k < pos.length; k++) iv.push(pos[k] - pos[k - 1]);
  if (iv.length < 5) return 0;
  const sorted = [...iv].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)];
  const good = iv.filter((v) => Math.abs(v - med) <= 0.3 * med);
  if (good.length < Math.max(4, iv.length * 0.6)) return 0;
  return (60 * fs) / (good.reduce((a, b) => a + b, 0) / good.length);
}

/** Fraction of 1 s windows whose peak-to-peak is more than 3x the typical (median) one: bursts from moving the finger or hand. */
export function motionFraction(x: ArrayLike<number>, fs: number): number {
  const w = Math.max(2, Math.round(fs));
  const p2p: number[] = [];
  for (let s = 0; s + w <= x.length; s += w) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = s; i < s + w; i++) {
      if (x[i] < lo) lo = x[i];
      if (x[i] > hi) hi = x[i];
    }
    p2p.push(hi - lo);
  }
  if (p2p.length < 3) return 0;
  const med = [...p2p].sort((a, b) => a - b)[Math.floor(p2p.length / 2)];
  if (med <= 1e-12) return 1;
  return p2p.filter((v) => v > 3 * med).length / p2p.length;
}

const NONE = { bpm: 0, quality: 0, bpmFft: 0, bpmPeaks: 0, agree: false, motion: 0 } as const;

interface Analysis {
  hz: number;
  quality: number;
  bpmFft: number;
  bpmPeaks: number;
  agree: boolean;
}

/** Spectral peak + beat-interval cross-check on one band-passed segment. */
function analyse(x: Float64Array, fs: number): Analysis | null {
  const sp = spectralPeak(x, fs);
  if (!sp) return null;
  const bpmFft = sp.hz * 60;
  const bpmPeaks = peakIntervalBpm(x, fs, sp.hz);
  const agree = bpmPeaks > 0 && Math.abs(bpmPeaks - bpmFft) <= Math.max(5, 0.08 * bpmFft);
  return { hz: sp.hz, quality: agree ? sp.quality : Math.min(sp.quality, 0.25), bpmFft, bpmPeaks, agree };
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/** Overlapping 10 s sub-windows: the rate most of them agree on, and the share of sub-windows behind it (0 when none). */
function fuseSubWindows(x: Float64Array, fs: number): { bpm: number; share: number } {
  const len = Math.round(Math.max(SUB_MIN_SECONDS, Math.min(SUB_SECONDS, 0.6 * (x.length / fs))) * fs);
  const hop = Math.max(1, Math.round(SUB_HOP_SECONDS * fs));
  const rates: number[] = [];
  let total = 0;
  for (let a = 0; a + len <= x.length; a += hop) {
    total++;
    const r = analyse(x.subarray(a, a + len), fs);
    if (r && r.agree && r.quality >= HR_MIN_QUALITY) rates.push(r.bpmFft);
  }
  if (rates.length < 2) return { bpm: 0, share: 0 };
  const m = median(rates);
  const near = rates.filter((v) => Math.abs(v - m) <= FUSE_TOL_BPM);
  return { bpm: near.reduce((s, v) => s + v, 0) / near.length, share: near.length / total };
}

/**
 * signal: per-frame mean red (uniformly sampled at fps). finger: fraction of frames that showed a fingertip (default 1 = unknown/ok).
 * Order of the gates: finger -> enough data -> motion -> spectral peak quality -> agreement with the peak-interval method.
 * Recordings of 18 s or more are additionally fused from overlapping 10 s sub-windows, which keeps a long recording usable
 * when only part of it is clean and when the rate drifts (a single long spectrum smears and loses SNR).
 */
export function estimateHeartRate(signal: ArrayLike<number>, fps: number, finger = 1): HrEstimate {
  if (finger < FINGER_MIN_COVERAGE) return { ...NONE, issue: "noFinger" };
  if (!(fps > 0)) return { ...NONE, issue: "weak" };
  const skip = signal.length / fps > MIN_SECONDS + SETTLE_SECONDS ? Math.round(SETTLE_SECONDS * fps) : 0;
  const raw = Array.prototype.slice.call(signal, skip) as number[];
  if (raw.length < fps * MIN_SECONDS) return { ...NONE, issue: "weak" };
  const x = bandpass(raw, fps);
  const motion = motionFraction(x, fps);
  if (motion > MOTION_MAX_FRACTION) return { ...NONE, motion, issue: "motion" };
  const full = analyse(x, fps);
  if (!full) return { ...NONE, motion, issue: "weak" };
  const fused = x.length / fps >= FUSE_MIN_SECONDS ? fuseSubWindows(x, fps) : { bpm: 0, share: 0 };
  const fusedOk = fused.share >= FUSE_MIN_SHARE;
  const fullOk = full.quality >= HR_MIN_QUALITY;
  let bpm = 0;
  let quality = full.quality;
  if (fusedOk) {
    // the whole-window spectrum is sharper when it agrees with the sub-windows; otherwise trust the sub-windows
    bpm = fullOk && Math.abs(full.bpmFft - fused.bpm) <= FUSE_TOL_BPM ? full.bpmFft : fused.bpm;
    quality = Math.max(fullOk ? full.quality : 0, Math.min(1, HR_MIN_QUALITY + (fused.share - FUSE_MIN_SHARE)));
  } else if (fullOk) {
    bpm = full.bpmFft;
  }
  const ok = bpm > 0 && quality >= (bpm < LOW_RATE_BPM ? LOW_RATE_QUALITY : HR_MIN_QUALITY);
  return {
    bpm: ok ? bpm : 0,
    quality,
    bpmFft: full.bpmFft,
    bpmPeaks: full.bpmPeaks,
    agree: full.agree,
    motion,
    issue: ok ? null : "weak",
  };
}

export type HrLabel = "low" | "normal" | "high";

export function hrLabel(bpm: number): HrLabel {
  const r = Math.round(bpm);
  return r < 50 ? "low" : r > 100 ? "high" : "normal";
}

/** Resting adult screening tiers: 50-100 green; 40-49 or 101-120 amber; <40 or >120 red. */
export function hrTier(bpm: number): "green" | "amber" | "red" {
  const r = Math.round(bpm);
  if (r < 40 || r > 120) return "red";
  if (r < 50 || r > 100) return "amber";
  return "green";
}
