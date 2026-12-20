import { expect, test } from "@playwright/test";

test("logo shines once on hover or tap, and tapping still goes home", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => localStorage.setItem("v360.preferences", JSON.stringify({ install: false })));
  await page.goto("/en/settings/");
  const link = page.getByRole("link", { name: "Prism Health home" });
  const glint = link.locator(".logo-shine svg");
  await page.evaluate(() => document.fonts.ready);
  await link.hover();
  await expect(glint).toHaveCSS("animation-duration", "1s");
  await expect.poll(() => glint.evaluate(el => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0);
  await expect(glint).toHaveCSS("opacity", "0");
  await link.tap();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect.poll(() => glint.evaluate(el => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0);
  await expect(glint).toHaveCSS("opacity", "0");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await link.tap();
  await expect(glint).toHaveCSS("animation-name", "none");
});
