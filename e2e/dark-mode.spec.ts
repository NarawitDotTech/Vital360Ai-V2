import { expect, test } from "@playwright/test";

test("dark mode is opt-in and stored across locales", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/en/settings/");
  const toggle = page.getByRole("switch", { name: "Dark mode" });
  await expect(toggle).not.toBeChecked();
  const root = page.locator("html");
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.evaluate(() => document.fonts.ready);
  await toggle.scrollIntoViewIfNeeded();
  const position = await toggle.boundingBox();
  await toggle.click();
  await expect(root).toHaveCSS("color-scheme", "dark");
  expect(await toggle.boundingBox()).toEqual(position);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/th/");
  await expect(root).toHaveCSS("color-scheme", "dark");
  await expect(page.getByRole("switch", { name: "โหมดมืด" })).toHaveCount(0);
  await page.goto("/th/settings/");
  await page.getByRole("switch", { name: "โหมดมืด" }).click();
  await expect(root).toHaveCSS("color-scheme", "light");
});

test("preferences restore before the body and survive client language changes without React errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem("v360.preferences", JSON.stringify({
    dark: true, large: true, motion: false, banner: false, install: false,
  })));
  const response = await page.goto("/en/settings/");
  const html = await response!.text();
  const head = html.slice(0, html.indexOf("</head>"));
  expect(head.match(/<script id="prism-preferences"/g)).toHaveLength(1);
  for (const locale of ["th", "en"]) {
    await page.locator(`header a[hreflang="${locale}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/settings/$`));
    await expect(page.locator("html.dark.large-text.motion-off.banner-off")).toHaveCount(1);
    await expect(page.getByRole("switch", { name: locale === "th" ? "โหมดมืด" : "Dark mode" })).toBeChecked();
  }
  expect(errors).toEqual([]);
});
