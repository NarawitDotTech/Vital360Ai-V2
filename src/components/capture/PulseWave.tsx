"use client";

import { usePreferences } from "@/components/preferences";

import { useEffect, useRef, type RefObject } from "react";

const WINDOW = 150; // about 5 s at 30 fps
const AVG = 24;

/** Pure: samples -> band-limited look (subtract a moving average), scaled to -1..1 for drawing. */
export function waveShape(samples: number[]): number[] {
  const w = samples.slice(-WINDOW);
  const out = w.map((v, i) => {
    const from = Math.max(0, i - AVG);
    let s = 0;
    for (let k = from; k <= i; k++) s += w[k];
    return v - s / (i - from + 1);
  });
  const peak = Math.max(0.6, ...out.map((v) => Math.abs(v)));
  return out.map((v) => v / peak);
}

/**
 * Pure: the last ~4 s of samples look like a regular pulse (autocorrelation peak at a 40-150 bpm lag).
 * Only a hint for the user that the finger is placed well; the real estimate comes from the full recording.
 */
export function waveSteady(samples: number[], fps = 30): boolean {
  const n = Math.round(4 * fps);
  if (samples.length < n) return false;
  const w = waveShape(samples.slice(-(n + AVG))).slice(-n);
  const mean = w.reduce((a, b) => a + b, 0) / n;
  const x = w.map((v) => v - mean);
  const e = x.reduce((a, v) => a + v * v, 0);
  if (e < 1e-6) return false;
  let best = 0;
  for (let lag = Math.round((fps * 60) / 150); lag <= Math.round((fps * 60) / 40); lag++) {
    let c = 0;
    for (let i = lag; i < n; i++) c += x[i] * x[i - lag];
    best = Math.max(best, c / e);
  }
  return best > 0.5;
}

/**
 * Live pulse graph drawn from the real per-frame red values the parent pushes into `feed`.
 * Decorative for screen readers (the text status carries the meaning). With reduced motion it refreshes twice a second.
 */
export function PulseWave({
  feed,
  label,
}: {
  feed: RefObject<number[]>;
  label: string;
}) {
  const { motion, dark } = usePreferences();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const reduce = !motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stroke = getComputedStyle(c).getPropertyValue("--primary").trim();
    let raf = 0;
    let timer = 0;
    const draw = () => {
      const { width: W, height: H } = c;
      ctx.clearRect(0, 0, W, H);
      const y = waveShape(feed.current ?? []);
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.strokeStyle = stroke;
      ctx.beginPath();
      y.forEach((v, i) => {
        const px = (i / (WINDOW - 1)) * W;
        const py = H / 2 - v * (H / 2 - 6);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      if (reduce) timer = window.setTimeout(draw, 500);
      else raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [feed, motion, dark]);
  return (
    <canvas
      ref={ref}
      width={600}
      height={120}
      role="img"
      aria-label={label}
      data-testid="pulse-wave"
      className="h-24 w-full rounded-lg border bg-card"
    />
  );
}
