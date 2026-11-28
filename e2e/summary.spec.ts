import { expect, test } from "@playwright/test";

const SHOTS =
  "/tmp/claude-0/-home-user-Vital360Ai-V2/8c64c4d0-7cfd-5965-89a0-1522b0ac8b05/scratchpad";
const mk = (
  modality: string,
  tier: string,
  label: string,
  extras?: object,
) => ({
  modality,
  tier,
  label,
  confidence: 0.8,
  probs: { [label]: 0.8 },
  modelVersion: "real-1",
  latencyMs: 1,
  ...(extras ? { extras } : {}),
});

for (const [name, size] of [
  ["mobile", { width: 390, height: 844 }],
  ["desktop", { width: 1280, height: 900 }],
] as const) {
  test(`summary cards (${name}) after skin + resp + hr`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/th/consent/");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "ยินยอมและเริ่มใช้งาน" }).click();
    await expect(page).toHaveURL(/\/th\/capture\/$/);
    await page.evaluate(
      (r) => sessionStorage.setItem("v360.session", JSON.stringify(r)),
      [
        mk("skin", "amber", "melanoma"),
        mk("resp", "green", "normal", { breathsPerMin: 16 }),
        mk("hr", "green", "normal", { heartBpm: 72 }),
      ],
    );
    await page.goto("/th/results/");
    await expect(page.getByTestId("ai-summary-headline")).toContainText(
      "ควรให้แพทย์ช่วยดู",
    );
    await expect(page.getByTestId("actions")).toContainText("สิ่งที่ควรทำ");
    await expect(page.getByTestId("findings")).toContainText("ผลการตรวจ");
    await expect(
      page.getByTestId("findings").getByTestId("result-resp"),
    ).toContainText("16");
    await expect(page.getByTestId("urgent-guide")).toContainText(
      "เมื่อไรต้องรีบไปโรงพยาบาล",
    );
    await expect(page.getByTestId("call-1669")).toHaveAttribute(
      "href",
      "tel:1669",
    );
    await expect(page.getByTestId("missing-checks")).toContainText(
      "ยังไม่ได้คัดกรอง",
    );
    await expect(page.getByTestId("disclaimer")).toBeVisible();
    // a row expands to the existing details
    await page.getByTestId("result-resp").getByRole("button").first().click();
    await expect(page.getByTestId("result-resp")).toContainText("12-20");
    // no horizontal overflow
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.waitForTimeout(800);
    await page.screenshot({
      path: `${SHOTS}/summary-v2-${name}.png`,
      fullPage: true,
    });
  });
}
