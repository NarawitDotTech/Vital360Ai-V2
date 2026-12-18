import { entryToPrediction } from "./report";
import { describe, expect, it } from "vitest";
import { dictionaries } from "@/i18n";
import type { HistoryEntry } from "@/storage/db";
import { dateSpan, filterByRange, heartRate, latestPerModality, matchRows, modalityName } from "./report";

const e = (id: string, createdAt: string, modality: HistoryEntry["modality"] = "skin"): HistoryEntry => ({
  id, createdAt, locale: "en", modality, tier: "green", label: "nevus", confidence: 0.8,
  probs: { nevus: 0.6, melanoma: 0.25, eczema: 0.1, psoriasis: 0.05 }, modelVersion: "skin-v1",
});

describe("report helpers", () => {
  const now = new Date("2026-06-30T00:00:00Z");
  const items = [e("a", "2026-06-20T00:00:00Z"), e("b", "2026-04-20T00:00:00Z"), e("c", "2026-01-01T00:00:00Z")];
  it("filters by range and gives the span", () => {
    expect(filterByRange(items, "all", now)).toHaveLength(3);
    expect(filterByRange(items, "90", now).map((x) => x.id)).toEqual(["a", "b"]);
    expect(filterByRange(items, "30", now).map((x) => x.id)).toEqual(["a"]);
    expect(dateSpan(items)).toEqual({ from: "2026-01-01T00:00:00Z", to: "2026-06-20T00:00:00Z" });
    expect(dateSpan([])).toBeNull();
  });
  it("keeps the newest per modality, skips fusion, accepts unknown modalities", () => {
    const hr = e("h", "2026-06-25T00:00:00Z", "hr" as HistoryEntry["modality"]);
    const out = latestPerModality([...items, e("f", "2026-06-26T00:00:00Z", "fusion"), hr]);
    expect(out.map((x) => x.id).sort()).toEqual(["a", "h"]);
  });
  it("names unknown modalities by id and reads heart rate generically", () => {
    expect(modalityName(dictionaries.en, "skin")).toBe("Skin");
    expect(modalityName(dictionaries.en, "zzz")).toBe("zzz");
    expect(heartRate({ bpm: 71.6 })).toBe(72);
    expect(heartRate({})).toBeUndefined();
    const pulse = { ...e("h", "2026-06-25T00:00:00Z", "hr"), heartBpm: 74 };
    expect(heartRate(pulse)).toBe(74);
    expect(entryToPrediction(pulse).extras?.heartBpm).toBe(74);
    expect(matchRows(pulse, dictionaries.en)).toEqual([]);
  });
  it("lists closest match plus two alternatives with percentages; none for mock", () => {
    const rows = matchRows(e("x", "2026-06-20T00:00:00Z"), dictionaries.en);
    expect(rows.map((r) => r.pct)).toEqual([60, 25, 10]);
    expect(rows[0].name).toMatch(/mole/i);
    expect(matchRows({ ...e("y", "x"), modelVersion: "mock-1" }, dictionaries.en)).toEqual([]);
  });
});
