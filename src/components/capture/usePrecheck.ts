"use client";

import { useEffect, useState, type RefObject } from "react";
import { guideRect } from "@/capture/camera";
import {
  isReady,
  precheckHr,
  precheckResp,
  precheckSkin,
  type CheckResult,
  type PrecheckMode,
} from "@/capture/precheck";
import { CHEST_BOX } from "@/capture/video";

const TICK_MS = 200; // ~5 analyses per second
const HOLD_MS = 1000; // ready must hold this long before the button unlocks
const ANYWAY_MS = 8000; // not ready for this long: offer "Take anyway"
const FAILS_TO_FLIP = 2; // an item turns amber only after 2 bad frames in a row (no flicker)
const SIZE = { skin: 256, resp: 128, hr: 32 } as const;

export interface PrecheckState {
  items: CheckResult[];
  /** ready right now */
  ready: boolean;
  /** ready for HOLD_MS: the capture button may unlock */
  held: boolean;
  /** not ready for ANYWAY_MS: show "Take anyway" */
  anyway: boolean;
}

const INITIAL: PrecheckState = { items: [], ready: false, held: false, anyway: false };

/**
 * Analyses a tiny downscaled copy of the live preview ~5x/s while `stream` is set. Stops (interval cleared, canvas dropped) when the
 * stream goes away or the component unmounts. The state is only replaced when something visible changes.
 */
export function usePrecheck(
  videoRef: RefObject<HTMLVideoElement | null>,
  stream: MediaStream | null,
  mode: PrecheckMode,
): PrecheckState {
  const [tagged, setTagged] = useState<{ stream: MediaStream | null; s: PrecheckState }>({ stream: null, s: INITIAL });

  useEffect(() => {
    if (!stream) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const t0 = performance.now();
    let prev: ImageData | null = null;
    let lastReady = t0;
    let readySince = 0;
    const bad = new Map<string, number>();
    const stable = new Map<string, boolean>();
    const reds: number[] = [];
    let key = "";

    const sample = (v: HTMLVideoElement): CheckResult[] | null => {
      const vw = v.videoWidth;
      const vh = v.videoHeight;
      if (!vw || !vh) return null;
      if (mode === "skin") {
        const r = guideRect(vw, vh);
        canvas.width = SIZE.skin;
        canvas.height = SIZE.skin;
        ctx.drawImage(v, r.x, r.y, r.s, r.s, 0, 0, SIZE.skin, SIZE.skin);
        const cur = ctx.getImageData(0, 0, SIZE.skin, SIZE.skin);
        const out = precheckSkin(cur, prev);
        prev = cur;
        return out;
      }
      const W = SIZE[mode];
      const H = Math.max(1, Math.round((W * vh) / vw));
      canvas.width = W;
      canvas.height = H;
      ctx.drawImage(v, 0, 0, W, H);
      const cur = ctx.getImageData(0, 0, W, H);
      if (mode === "hr") {
        let r = 0;
        for (let i = 0; i < cur.data.length; i += 4) r += cur.data[i];
        reds.push(r / (W * H));
        if (reds.length > 5) reds.shift();
        return precheckHr(cur, reds);
      }
      const box = { x: CHEST_BOX.x * W, y: CHEST_BOX.y * H, w: CHEST_BOX.w * W, h: CHEST_BOX.h * H };
      const out = precheckResp(cur, prev, box);
      prev = cur;
      return out;
    };

    const tick = () => {
      const v = videoRef.current;
      if (!v || document.hidden) return;
      let raw: CheckResult[] | null = null;
      try {
        raw = sample(v);
      } catch {
        raw = null; // unreadable frame: leave the state, "Take anyway" appears after the timeout
      }
      const now = performance.now();
      let items: CheckResult[] = [];
      if (raw) {
        items = raw.map((c) => {
          const n = c.ok ? 0 : (bad.get(c.id) ?? 0) + 1;
          bad.set(c.id, n);
          const was = stable.get(c.id) ?? true;
          const ok = c.ok || (was && n < FAILS_TO_FLIP);
          stable.set(c.id, ok);
          return ok ? { id: c.id, ok: true } : { ...c, ok: false };
        });
      }
      const ready = isReady(items);
      if (ready) {
        if (!readySince) readySince = now;
        lastReady = now;
      } else readySince = 0;
      const held = ready && now - readySince >= HOLD_MS;
      const anyway = !held && now - Math.max(lastReady, t0) >= ANYWAY_MS;
      const k = `${items.map((i) => `${i.id}${i.ok ? 1 : 0}${i.reason ?? ""}`).join()}|${ready}|${held}|${anyway}`;
      if (k === key) return;
      key = k;
      setTagged({ stream, s: { items, ready, held, anyway } });
    };

    const id = window.setInterval(tick, TICK_MS);
    return () => window.clearInterval(id);
  }, [stream, mode, videoRef]);

  return tagged.stream === stream ? tagged.s : INITIAL;
}
