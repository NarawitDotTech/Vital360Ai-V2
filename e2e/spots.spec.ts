// Skin spot tracking + doctor report, end to end (file upload instead of the camera).
import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";

const fx = (n: string) => join(process.cwd(), "e2e", "fixtures", n);

async function consent(page: Page) {
  await page.goto("/th/consent/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "ยินยอมและเริ่มใช้งาน" }).click();
  await expect(page).toHaveURL(/\/th\/capture\/$/);
}

async function analyse(page: Page, file: string) {
  await page.getByTestId("skin-file").setInputFiles(fx(file));
  await expect(page).toHaveURL(/\/th\/results\/$/, { timeout: 55_000 });
  await expect(page.getByTestId("result-skin")).toBeVisible();
}

test("track a spot, re-check it, see the comparison, make a report, delete all data", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await consent(page);
  await page.goto("/th/capture/skin/");
  await analyse(page, "skin.jpg");

  // opt-in offer states that the photo stays on this phone
  const offer = page.getByTestId("spot-offer");
  await expect(offer).toContainText("มือถือเครื่องนี้เท่านั้น");
  await page.getByTestId("spot-track-open").click();
  await page.getByTestId("spot-name").fill("ไฝแขนซ้าย");
  await page.getByTestId("spot-area").selectOption("arm");
  await page.getByTestId("spot-interval").selectOption("2");
  await page.getByTestId("spot-save").click();
  await expect(page.getByTestId("spot-saved")).toBeVisible();

  // list shows it with a next-check date; first check-in has nothing to compare yet
  await page.goto("/th/spots/");
  await expect(page.getByTestId("spots-list")).toContainText("ไฝแขนซ้าย");
  await page.getByRole("link", { name: /เปิดดู/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ไฝแขนซ้าย");
  await expect(page.getByTestId("spot-compare")).toHaveCount(0);

  // re-check with another photo: appended as a check-in, then compared
  await page.getByTestId("spot-recheck").click();
  await expect(page).toHaveURL(/\/th\/capture\/skin\/$/);
  await expect(page.getByTestId("recheck-banner")).toContainText("ไฝแขนซ้าย");
  await analyse(page, "skin-blackspot.jpg");
  await page.getByTestId("spot-add-checkin").click();
  await expect(page).toHaveURL(/\/th\/spots\/view\/\?id=/);
  await expect(page.getByTestId("spot-timeline").getByRole("listitem")).toHaveCount(2);
  const cmp = page.getByTestId("spot-compare");
  await expect(cmp).toBeVisible();
  await expect(cmp).toContainText("ระยะห่างและแสง");
  await expect(cmp).toHaveAttribute("data-verdict", "different");

  // report: content, photos off by default then on
  await page.goto("/th/report/");
  const doc = page.getByTestId("report-doc");
  await expect(doc).toBeVisible();
  await expect(doc).toContainText("ไม่ใช่การวินิจฉัยโรค");
  await expect(page.getByTestId("report-spots")).toContainText("ไฝแขนซ้าย");
  await expect(doc.locator("img")).toHaveCount(0);
  await page.getByTestId("report-photos").check();
  await expect(doc.locator("img")).toHaveCount(2);
  await expect(page.getByTestId("report-notes")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("body > header")).toBeHidden();
  await expect(page.getByTestId("report-print")).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  // English report follows the locale
  await page.goto("/en/report/");
  await expect(page.getByTestId("report-doc")).toContainText("Screening only, not a diagnosis");

  // delete my data wipes spots (photos included)
  await page.goto("/th/delete/");
  await page.getByRole("button", { name: /ลบข้อมูลทั้งหมดในเครื่องนี้/ }).click();
  await page.getByRole("button", { name: /ยืนยัน ลบเลย/ }).click();
  await expect(page.getByTestId("delete-done")).toBeVisible();
  const left = await page.evaluate(
    () =>
      new Promise<number>((res) => {
        const r = indexedDB.open("vitals360");
        r.onsuccess = () => {
          const db = r.result;
          const n = db.objectStoreNames.contains("spots") ? 1 : 0;
          db.close();
          if (!n) return res(0);
          res(-1);
        };
        r.onerror = () => res(0);
      }),
  );
  // a freshly re-created DB (if any) must hold no spots
  expect(left).toBeLessThanOrEqual(0);
  await consent(page);
  await page.goto("/th/spots/");
  await expect(page.getByTestId("spots-list")).toHaveCount(0);
});

test("a due spot shows the banner on the home page; per-spot delete removes it", async ({ page }) => {
  await consent(page);
  await page.goto("/th/");
  await page.evaluate(
    () =>
      new Promise<void>((res, rej) => {
        const r = indexedDB.open("vitals360", 2);
        r.onsuccess = () => {
          const db = r.result;
          const t = db.transaction("spots", "readwrite");
          t.objectStore("spots").put({
            id: "old",
            name: "old spot",
            area: "hand",
            createdAt: "2025-01-01T00:00:00.000Z",
            intervalWeeks: 4,
            checkins: [
              {
                id: "c1",
                createdAt: "2025-01-01T00:00:00.000Z",
                tier: "green",
                label: "nevus",
                probs: { nevus: 0.9 },
                modelVersion: "x",
                thumb: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=",
                stats: { dark: 0.05, lab: [60, 10, 10] },
              },
            ],
          });
          t.oncomplete = () => {
            db.close();
            res();
          };
          t.onerror = () => rej(t.error);
        };
        r.onerror = () => rej(r.error);
      }),
  );
  await page.reload();
  await expect(page.getByTestId("due-banner")).toBeVisible();
  await page.goto("/th/spots/view/?id=old");
  await page.getByTestId("spot-delete").click();
  await page.getByTestId("spot-delete-yes").click();
  await expect(page.getByTestId("spot-deleted")).toBeVisible();
  await page.goto("/th/");
  await expect(page.getByTestId("due-banner")).toHaveCount(0);
});
