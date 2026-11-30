import { fft, nextPow2 } from "./fft";
import { HR_BAND_HZ, motionFraction, resampleUniform } from "./hr";

export type Rgb = [number, number, number];
export interface CheekSample {
  time: number;
  cheeks: [Rgb, Rgb];
}

const FS = 24;

// Plane-orthogonal-to-skin projection (Wang et al., 2017). Normalize locally
// and overlap-add 1.6-second windows to suppress shared illumination changes.
function pulseSignal(samples: CheekSample[], side: number, times: number[]) {
  const channels = [0, 1, 2].map((c) =>
    resampleUniform(
      times,
      samples.map((s) => s.cheeks[side][c]),
      FS,
    ),
  );
  const signal = new Float64Array(channels[0].length);
  const width = Math.round(1.6 * FS);
  for (let start = 0; start + width <= signal.length; start++) {
    const means = channels.map(
      (x) => x.slice(start, start + width).reduce((a, b) => a + b, 0) / width,
    );
    const x = new Float64Array(width);
    const y = new Float64Array(width);
    let xx = 0,
      yy = 0;
    for (let i = 0; i < width; i++) {
      const [r, g, b] = channels.map((ch, c) => ch[start + i] / means[c]);
      x[i] = g - b;
      y[i] = g + b - 2 * r;
      xx += x[i] ** 2;
      yy += y[i] ** 2;
    }
    const weight = yy > 1e-12 ? Math.sqrt(xx / yy) : 0;
    for (let i = 0; i < width; i++)
      signal[start + i] += (x[i] + weight * y[i]) / width;
  }
  return signal.slice(width, -width);
}

// Find the strongest pulse-band peak and the fraction of band power near it.
// A Hann window limits leakage when the clip ends between heartbeats.
function spectralRate(signal: Float64Array, minShare: number): number | null {
  const n = nextPow2(signal.length * 8);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < signal.length; i++)
    re[i] = signal[i] * (1 - Math.cos((2 * Math.PI * i) / (signal.length - 1)));
  fft(re, im);
  const lo = Math.ceil((HR_BAND_HZ[0] * n) / FS);
  const hi = Math.floor((HR_BAND_HZ[1] * n) / FS);
  let peak = lo,
    total = 0;
  const power = (i: number) => re[i] ** 2 + im[i] ** 2;
  for (let i = lo; i <= hi; i++) {
    total += power(i);
    if (power(i) > power(peak)) peak = i;
  }
  const radius = Math.round((5 * n) / (60 * FS));
  let near = 0;
  for (
    let i = Math.max(lo, peak - radius);
    i <= Math.min(hi, peak + radius);
    i++
  )
    near += power(i);
  return total > 0 && near >= minShare * total ? (peak * FS * 60) / n : null;
}

export function facePulseBpm(samples: CheekSample[]): number | null {
  if (samples.length < 2) return null;
  const times = samples.map((s) => s.time);
  const seconds = (times.at(-1)! - times[0]) / 1000;
  if (seconds < 24 || seconds > 40 || samples.length / seconds < 12)
    return null;
  for (let i = 0; i < samples.length; i++) {
    const dt = times[i] - times[i - 1];
    if (!Number.isFinite(times[i]) || (i && (dt <= 0 || dt > 250))) return null;
    if (
      samples[i].cheeks.some((rgb) =>
        rgb.some((v) => !Number.isFinite(v) || v < 8 || v > 247),
      )
    )
      return null;
  }
  const signals = [0, 1].map((side) => pulseSignal(samples, side, times));
  for (const signal of signals) {
    const rms = Math.sqrt(
      signal.reduce((sum, v) => sum + v * v, 0) / signal.length,
    );
    if (rms < 0.00015 || rms > 0.05 || motionFraction(signal, FS) > 0.15)
      return null;
  }
  const combined = signals[0].map((v, i) => (v + signals[1][i]) / 2);
  const bpm = spectralRate(combined, 0.35);
  if (bpm === null) return null;
  // Check spatial agreement as well as persistence across the scan.
  const windows = [
    ...signals,
    combined.slice(0, combined.length * 0.6),
    combined.slice(combined.length * 0.4),
  ];
  return windows.every((w) => {
    const rate = spectralRate(w, 0.2);
    return rate !== null && Math.abs(rate - bpm) <= 6;
  })
    ? Math.round(bpm)
    : null;
}
