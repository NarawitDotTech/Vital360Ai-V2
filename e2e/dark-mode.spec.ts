import { expect, test } from "@playwright/test";

test("dark mode is opt-in and stored across locales", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/en/settings/");
  const toggle = page.getByRole("switch", { name: "Dark mode" });
  await expect(toggle).not.toBeChecked();
  const root = page.locator("html");
  await expect(root).toHaveCSS("color-scheme", "light");
  await toggle.click();
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/th/");
  await expect(root).toHaveCSS("color-scheme", "dark");
  await expect(page.getByRole("switch", { name: "โหมดมืด" })).toHaveCount(0);
  await page.goto("/th/settings/");
  await page.getByRole("switch", { name: "โหมดมืด" }).click();
  await expect(root).toHaveCSS("color-scheme", "light");
});
