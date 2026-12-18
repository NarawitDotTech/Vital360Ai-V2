import model from "./resp-weights.json";

// Same fixed 20 s input and frequency grid as training/resp/train.py.
// Rank plausible periodic rates, without inferring a clinical category.
export function rankedRate(signal: Float32Array, fps: number): number | null {
  const n = 200;
  if (!Number.isFinite(fps) || fps < 8 || signal.length < 19.8 * fps) return null;
  const x = new Float64Array(n);
  let mean = 0, xy = 0, xx = 0;
  for (let i = 0; i < n; i++) {
    const pos = i * fps / 10;
    const j = Math.floor(pos);
    if (j >= signal.length) return null;
    const v = signal[j] + ((signal[j + 1] ?? signal[j]) - signal[j]) * (pos - j);
    if (!Number.isFinite(v)) return null;
    x[i] = v;
    mean += v / n;
    xy += v * (i - 99.5);
    xx += (i - 99.5) ** 2;
  }
  for (let i = 0; i < n; i++)
    x[i] = (x[i] - mean - xy / xx * (i - 99.5)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));

  const cache = new Map<number, number>();
  function power(rate: number) {
    const cached = cache.get(rate);
    if (cached !== undefined) return cached;
    let re = 0, im = 0;
    const omega = 2 * Math.PI * rate / 600;
    for (let i = 0; i < n; i++) {
      re += x[i] * Math.cos(i * omega);
      im += x[i] * Math.sin(i * omega);
    }
    const p = re * re + im * im;
    cache.set(rate, p);
    return p;
  }

  const rates = Array.from({length: 73}, (_, i) => 6 + i * .5);
  const peak = Math.max(...rates.map(power));
  if (peak < 1e-15) return null;
  const posPeak = Math.max(...rates.map(r => power(r) / (r*r)));
  const total = rates.reduce((s,r) => s + power(r), 0);
  let best = 0, result: number | null = null;
  for (const rate of rates) {
    const p = power(rate);
    const features = [p / peak, p / (rate * rate * posPeak), Math.min(1, power(rate*2) / peak),
      Math.min(1, power(rate/2) / peak), p / total];
    const score = features.reduce((s,f,i) => s + f * model.weights[i], model.bias);
    if (score > best) { best = score; result = rate; }
  }
  return result;
}
