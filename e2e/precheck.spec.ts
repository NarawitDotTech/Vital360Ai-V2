import { expect, test } from "@playwright/test";

const SHOT = "/tmp/claude-0/-home-user-Vital360Ai-V2/8c64c4d0-7cfd-5965-89a0-1522b0ac8b05/scratchpad/precheck.png";

test("skin camera pre-check: checklist appears and the photo button unlocks when ready", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // a still, textured, well-lit picture instead of Chromium's moving test pattern, so Ready is reached honestly
  await page.addInitScript(() => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 480;
    const g = c.getContext("2d")!;
    for (let y = 0; y < 480; y += 6)
      for (let x = 0; x < 640; x += 6) {
        const v = 110 + ((x * 37 + y * 91 + ((x * y) % 13)) % 70);
        g.fillStyle = `rgb(${v + 20},${v},${v - 20})`;
        g.fillRect(x, y, 6, 6);
      }
    const stream = c.captureStream(15);
    navigator.mediaDevices.getUserMedia = async () => stream;
    setInterval(() => g.fillRect(0, 0, 1, 1), 100); // keep the stream producing frames
  });
  await page.goto("/th/consent/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "ยินยอมและเริ่มใช้งาน" }).click();
  await page.goto("/th/capture/skin/");
  await page.getByRole("button", { name: "เปิดกล้อง" }).click();

  const panel = page.getByTestId("precheck");
  await expect(panel).toBeVisible();
  // right after opening: the button is locked
  await expect(page.getByRole("button", { name: "ถ่ายรูป" })).toBeDisabled();
  // four items, each with a word (not colour alone)
  await expect(panel.locator("li[data-testid^=precheck-]")).toHaveCount(4);
  await expect(panel).toHaveAttribute("data-ready", "true", { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "ถ่ายรูป" })).toBeEnabled();
  await panel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: SHOT, fullPage: true });
});
