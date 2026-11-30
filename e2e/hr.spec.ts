import { expect, test, type Page } from "@playwright/test";

async function consent(page: Page, lang: "th" | "en" = "th") {
  await page.goto(`/${lang}/consent/`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: lang === "th" ? "ยินยอมและเริ่มใช้งาน" : /Agree/ }).click();
  await expect(page).toHaveURL(new RegExp(`/${lang}/capture/$`));
}

test("fingertip pulse: fake red video at 72 bpm gives 72 +-5 and a safe result screen", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/th/");
  await page.getByRole("button", { name: "เริ่มคัดกรอง" }).click();
  await page.getByRole("button", { name: /ตรวจทีละรายการ/ }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "ยินยอมและเริ่มใช้งาน" }).click();
  await page.getByRole("link", { name: /วัดชีพจรด้วยปลายนิ้ว/ }).click();
  await expect(page).toHaveURL(/\/th\/capture\/hr\/$/);

  await page.getByRole("button", { name: "เปิดกล้อง" }).click();
  // no torch on a fake camera: the user is told to sit near bright light
  await expect(page.getByTestId("torch-status")).toContainText("ที่สว่าง");
  await page.getByRole("button", { name: /เริ่มวัด 25 วินาที/ }).click();
  await expect(page.getByTestId("pulse-wave")).toBeVisible();
  await expect(page.getByTestId("finger-status")).toHaveAttribute("data-finger", "true");

  await expect(page).toHaveURL(/\/th\/results\/$/, { timeout: 60_000 });
  await expect(page.getByTestId("missing-checks")).toHaveCount(0);
  const card = page.getByTestId("result-hr");
  await expect(card).toBeVisible();
  const bpm = Number((await card.getByTestId("hr-bpm").locator("p").first().innerText()).match(/\d+/)![0]);
  expect(Math.abs(bpm - 72)).toBeLessThanOrEqual(5);
  await expect(card).toHaveAttribute("data-tier", "green");
  await card.getByRole("button").first().click();
  await expect(card).toContainText("60-100");
  // never a demo, always the safety boxes
  await expect(page.getByText("โมเดลสาธิต")).toHaveCount(0);
  await expect(page.getByTestId("disclaimer")).toBeVisible();
  await expect(page.getByTestId("urgent-guide")).toBeVisible();
});

test("English hr page loads with its steps", async ({ page }) => {
  await consent(page, "en");
  await page.goto("/en/capture/hr/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pulse");
  await expect(page.getByRole("button", { name: "Open camera" })).toBeVisible();
});
