// Engine: the whole predict/explain logic, no worker plumbing. Runs inside the worker or on the main thread.
import { calibrateLogits, finalize, type Calibrated, type Extra } from "./calibrate";
import { estimateHeartRate, hrLabel, hrTier } from "./hr";
import { fuse, severity } from "./fusion";
import { mockLogits } from "./mock";
import { rankedRate } from "./resp-ranker";
import { estimateBreathingRate, RESP_MIN_QUALITY } from "./resp";
import type { LogitsRunner } from "./ort";
import { darkSpotArea, skinU8 } from "./skin-preprocess";
import type { Manifest, Modality, ModalityInput, ModelEntry, Prediction } from "./types";
import bundledManifest from "../../public/models/manifest.json";

export const MANIFEST_URL = "/models/manifest.json";

export async function fetchManifest(): Promise<Manifest> {
  try {
    const r = await fetch(MANIFEST_URL, { cache: "no-cache" });
    if (r.ok) return (await r.json()) as Manifest;
  } catch {
    /* offline or no fetch: use the copy bundled at build time */
  }
  return bundledManifest as unknown as Manifest;
}

/** ImageBitmap/ImageData -> ImageData when the context allows it (needs a canvas), else null. */
export function toImageData(img: ImageBitmap | ImageData): ImageData | null {
  if ("data" in img) return img;
  try {
    const canvas: OffscreenCanvas | HTMLCanvasElement | null =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(img.width, img.height)
        : typeof document !== "undefined"
          ? Object.assign(document.createElement("canvas"), { width: img.width, height: img.height })
          : null;
    const ctx = canvas?.getContext("2d") as CanvasRenderingContext2D | null;
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, img.width, img.height);
  } catch {
    return null;
  }
}

export interface EngineDeps {
  manifest?: () => Promise<Manifest>;
  ort?: (entry: ModelEntry) => Promise<LogitsRunner>;
}

/** Heart rate is plain signal processing with no model file, so it has a built-in entry instead of a manifest one. */
const HR_ENTRY: ModelEntry = {
  id: "hr",
  version: "dsp-1.0.0",
  url: null,
  sha256: null,
  bytes: 0,
  labels: ["hr-normal", "hr-low", "hr-high"],
  tiers: { "hr-normal": "green", "hr-low": "amber", "hr-high": "amber" },
  threshold: 0.5,
  temperature: 1,
  notes: "Fingertip PPG, src/inference/hr.ts. Tier by rate in hrTier: 50-100 green; 40-49 or 101-120 amber; <40 or >120 red.",
};

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export class Engine {
  private manifestP?: Promise<Manifest>;
  private runners = new Map<Modality, Promise<LogitsRunner | null>>();

  constructor(private deps: EngineDeps = {}) {}

  private async entry(m: Modality): Promise<ModelEntry> {
    if (m === "fusion" && !this.deps.manifest) throw new Error("Combined prediction is unavailable");
    // Measurement code and its version must stay together even with a cached manifest.
    if (m === "resp" || m === "audio")
      return bundledManifest.models.find(model => model.id === m) as unknown as ModelEntry;
    this.manifestP ??= (this.deps.manifest ?? fetchManifest)();
    const e = (await this.manifestP).models.find((x) => x.id === m) ?? (m === "hr" ? HR_ENTRY : undefined);
    if (!e) throw new Error(`No manifest entry for ${m}`);
    return e;
  }

  private runner(e: ModelEntry): Promise<LogitsRunner | null> {
    let p = this.runners.get(e.id);
    if (!p) {
      p = e.url && (e.id === "skin" || e.id === "audio")
        ? (this.deps.ort ? this.deps.ort(e) : import("./ort").then((o) => o.createOrtRunner(e)))
        : Promise.resolve(null);
      p.catch(() => this.runners.delete(e.id)); // allow retry after a failed download
      this.runners.set(e.id, p);
    }
    return p;
  }

  async loadModel(m: Modality): Promise<void> {
    await this.runner(await this.entry(m));
  }

  async predict(input: ModalityInput): Promise<Prediction> {
    const t0 = now();
    const e = await this.entry(input.modality);
    const core = await this.core(e, input);
    return {
      modality: input.modality,
      ...core.cal,
      ...(core.extras ? { extras: core.extras } : {}),
      modelVersion: e.version,
      latencyMs: Math.round((now() - t0) * 100) / 100,
    };
  }

  /** Grad-CAM style explanations are future work: undefined for the mock and for ONNX for now. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async explain(_input?: ModalityInput): Promise<Prediction["extras"]> {
    return undefined;
  }

  private async core(e: ModelEntry, input: ModalityInput): Promise<{ cal: Calibrated; extras?: Prediction["extras"] }> {
    switch (input.modality) {
      case "skin": {
        const pixels = input.modality === "skin" ? toImageData(input.image) : null;
        const runner = await this.runner(e);
        if (!runner && !this.deps.manifest) throw new Error("Skin model unavailable");
        const logits = runner ? await runner.run(input, pixels) : mockLogits(input, e.labels.length, pixels);
        const extra: Extra = {};
        if (pixels && e.darkSpot) extra.darkSpot = darkSpotArea(skinU8(pixels, e.onnx?.imageSize ?? 224), e.darkSpot);
        return { cal: calibrateLogits(e, logits, extra) };
      }
      case "audio": {
        const { samples, sampleRate } = input;
        const uncertain = { cal: {label: "uncertain", tier: "uncertain" as const, confidence: 0, probs: {}} };
        if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 192000 ||
            samples.length < 9.9 * sampleRate || samples.length > 10.1 * sampleRate) return uncertain;
        let clipped = 0, energy = 0;
        for (const v of samples) {
          if (!Number.isFinite(v)) return uncertain;
          if (Math.abs(v) >= .999) clipped++;
          energy += v * v;
        }
        if (energy / samples.length < 1e-7 || clipped > samples.length * .05) return uncertain;
        const model = await this.runner(e);
        if (!model) throw new Error("Cough model unavailable");
        const scores = await model.run(input, null);
        if (!scores.length || !scores.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) return uncertain;
        const label = Math.max(...scores) >= e.threshold ? "cough-like" : "no-clear-cough";
        return { cal: { ...uncertain.cal, label } };
      }
      case "resp": {
        const { breathsPerMin, quality } = estimateBreathingRate(input.signal, input.fps);
        const ranked = rankedRate(input.signal, input.fps);
        const valid = quality >= RESP_MIN_QUALITY && ranked !== null &&
          Math.abs(ranked - breathsPerMin) <= 1.5;
        return {
          cal: { label: valid ? "breathing-rate" : "uncertain", tier: "uncertain", confidence: 0, probs: {} },
          extras: valid ? { breathsPerMin } : undefined,
        };
      }
      case "hr": {
        const est = estimateHeartRate(input.signal, input.fps, input.finger);
        const label = `hr-${hrLabel(est.bpm)}`;
        const top = 0.5 + 0.5 * est.quality;
        const probs = e.labels.map((l) => (l === label ? top : (1 - top) / (e.labels.length - 1)));
        const cal = finalize(e, probs);
        const extras = { heartBpm: est.bpm, ...(est.issue ? { hrIssue: est.issue } : {}) };
        if (est.issue || est.bpm <= 0) {
          return { cal: { ...cal, label: "uncertain", tier: "uncertain", confidence: est.quality }, extras };
        }
        return { cal: { ...cal, tier: hrTier(est.bpm) }, extras };
      }
      case "fusion": {
        const feats: Partial<Record<Modality, number>> = {};
        const manifest = await (this.manifestP ??= (this.deps.manifest ?? fetchManifest)());
        for (const p of input.parts) {
          if (p.tier === "uncertain" || p.modality === "fusion" || p.modality === "hr") continue; // heart rate is not a fusion feature
          const pe = manifest.models.find((x) => x.id === p.modality);
          if (!pe) continue;
          feats[p.modality] = severity(p, (l) => pe.tiers[l]);
          // resp tier is rate-dependent: use the realised tier instead of the label default
          if (p.modality === "resp") feats.resp = { green: 0, amber: 1, red: 2 }[p.tier];
        }
        const { probs, present } = fuse(feats);
        const cal = finalize(e, probs);
        if (present === 0) return { cal: { ...cal, label: "uncertain", tier: "uncertain" } };
        return { cal };
      }
    }
  }
}
