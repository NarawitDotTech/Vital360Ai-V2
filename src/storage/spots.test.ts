import { beforeEach, describe, expect, it } from "vitest";
import {
  DB_NAME,
  addHistory,
  deleteAllData,
  listHistory,
} from "./db";
import {
  addCheckin,
  createSpot,
  deleteSpot,
  dueSpots,
  getSpot,
  listSpots,
  makeCheckin,
  nextDue,
  setSpotInterval,
  topProbs,
} from "./spots";

const crop = { thumb: "data:image/jpeg;base64,AAAA", stats: { dark: 0.1, lab: [60, 10, 10] as [number, number, number] } };
const pred = { tier: "amber" as const, label: "nevus", probs: { nevus: 0.5, a: 0.2, b: 0.15, c: 0.1, d: 0.05 }, modelVersion: "skin-v1" };

beforeEach(async () => {
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = r.onerror = () => res();
  });
});

describe("spots storage", () => {
  it("keeps top-3 probs, creates, appends, lists and deletes", async () => {
    expect(Object.keys(topProbs(pred.probs))).toEqual(["nevus", "a", "b"]);
    const s = await createSpot({ name: " Left arm ", area: "arm", intervalWeeks: 4 }, makeCheckin(pred, crop));
    expect(s.name).toBe("Left arm");
    await addCheckin(s.id, makeCheckin(pred, crop));
    expect((await getSpot(s.id))?.checkins).toHaveLength(2);
    expect(await listSpots()).toHaveLength(1);
    await setSpotInterval(s.id, 8);
    expect((await getSpot(s.id))?.intervalWeeks).toBe(8);
    await deleteSpot(s.id);
    expect(await getSpot(s.id)).toBeNull();
    await expect(addCheckin("nope", makeCheckin(pred, crop))).rejects.toThrow();
  });

  it("computes next due and due spots", async () => {
    const old = new Date("2026-01-01T00:00:00Z");
    const s = await createSpot({ name: "x", area: "face", intervalWeeks: 2 }, makeCheckin(pred, crop, old));
    expect(nextDue(s).toISOString()).toBe("2026-01-15T00:00:00.000Z");
    expect(dueSpots([s], new Date("2026-01-14T00:00:00Z"))).toHaveLength(0);
    expect(dueSpots([s], new Date("2026-01-15T00:00:00Z"))).toHaveLength(1);
  });

  it("deleteAllData removes spot photos and history survives a v1 -> v2 upgrade", async () => {
    // build a v1 database with a history entry
    await new Promise<void>((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("consent");
        r.result.createObjectStore("history", { keyPath: "id" }).put({
          id: "h1", createdAt: "2026-01-01T00:00:00Z", locale: "th", modality: "skin", tier: "green",
          label: "nevus", confidence: 0.9, probs: {}, modelVersion: "m",
        });
      };
      r.onsuccess = () => { r.result.close(); res(); };
      r.onerror = () => rej(r.error);
    });
    expect((await listHistory()).map((h) => h.id)).toEqual(["h1"]); // opens at v2
    await createSpot({ name: "x", area: "hand", intervalWeeks: 4 }, makeCheckin(pred, crop));
    await addHistory({ locale: "th", modality: "skin", tier: "green", label: "l", confidence: 1, probs: {}, modelVersion: "m" });
    await deleteAllData();
    expect(await listSpots()).toEqual([]);
    expect(await listHistory()).toEqual([]);
  });
});
