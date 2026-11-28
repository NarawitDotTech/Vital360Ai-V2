// Pure image statistics for spot tracking: dark-area fraction and mean colour (CIE Lab) of the analysed square crop.

export interface SpotStats {
  /** Share of pixels that are clearly darker than the surrounding skin (0..1). */
  dark: number;
  /** Mean colour of the crop, CIE Lab (D65). */
  lab: [number, number, number];
}

interface PixelSource {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

/** A pixel counts as "dark" when its L* is this far below the skin reference (75th percentile of L*). */
export const DARK_DELTA_L = 20;

function lin(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function f(t: number): number {
  return t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
}

export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function spotStats(img: PixelSource): SpotStats {
  const n = img.width * img.height;
  if (n === 0) return { dark: 0, lab: [0, 0, 0] };
  const ls = new Float32Array(n);
  const hist = new Uint32Array(101);
  let sa = 0;
  let sb = 0;
  let sl = 0;
  for (let i = 0; i < n; i++) {
    const [L, a, b] = rgbToLab(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]);
    ls[i] = L;
    sl += L;
    sa += a;
    sb += b;
    hist[Math.max(0, Math.min(100, Math.round(L)))]++;
  }
  // skin reference: 75th percentile of L*
  let acc = 0;
  let ref = 100;
  for (let k = 0; k <= 100; k++) {
    acc += hist[k];
    if (acc >= 0.75 * n) {
      ref = k;
      break;
    }
  }
  let dark = 0;
  for (let i = 0; i < n; i++) if (ls[i] < ref - DARK_DELTA_L) dark++;
  return { dark: dark / n, lab: [sl / n, sa / n, sb / n] };
}
