import { expect, test } from "@playwright/test";

test("install reminder returns on reload, not during check-in", async ({page}) => {
  await page.goto("/en/");
  const prompt = page.getByRole("dialog", {name: "Add Prism Health"});
  await expect(prompt).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(prompt).toBeHidden();
  await page.reload();
  await prompt.getByText("Not now").click();
  await page.getByRole("link", {name: "Start screening"}).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", {name: "Agree and continue"}).click();
  await expect(page.locator('a[href^="/en/capture/"]')).toHaveCount(4);
  await expect(prompt).toBeHidden();
  const guide = page.getByTestId("urgent-guide");
  await expect(guide).toBeHidden();
  await page.getByText("When to seek urgent help").click();
  await expect(guide).toBeVisible();
  await page.getByText("When to seek urgent help").click();
  await page.getByRole("link", {name: /A cough/}).click();
  await expect(page).toHaveURL(/\/en\/capture\/audio\/$/);
});

test("installed window skips the reminder", async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", {value: true}));
  await page.goto("/th/");
  await expect(page.getByText("เริ่มคัดกรอง", {exact: true})).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("banner pause persists, and device reduced motion takes priority", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/en/");
  const art = page.locator(".prism-lines");
  const contour = art.locator(".prism-contour").first();
  await expect(art).toHaveCSS("animation-name", "prism-flow");
  await expect(contour).toHaveCSS("animation-name", "prism-unfold");
  await expect.poll(async () => contour.evaluate(el => getComputedStyle(el).transform))
    .not.toBe(await contour.evaluate(el => getComputedStyle(el).transform));
  await page.getByRole("button", { name: "Pause banner" }).click();
  await expect(art).toHaveCSS("animation-play-state", "paused");
  await expect(contour).toHaveCSS("animation-play-state", "paused");
  await page.reload();
  await expect(art).toHaveCSS("animation-play-state", "paused");
  await expect(contour).toHaveCSS("animation-play-state", "paused");
  await page.getByRole("button", { name: "Play banner" }).click();
  await expect(art).toHaveCSS("animation-play-state", "running");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(art).toHaveCSS("animation-name", "none");
  await expect(contour).toHaveCSS("animation-name", "none");
  await expect(page.locator(".banner-control")).toBeHidden();
});

test("settings persist across routes and reloads", async ({ page }) => {
  await page.goto("/en/settings/");
  await page.getByRole("switch", { name: "App animations" }).click();
  await page.getByRole("switch", { name: /install reminder/ }).click();
  await page.getByLabel("Default report period").selectOption("30");
  await page.goto("/en/report/");
  await expect(page.getByTestId("report-range")).toHaveValue("30");
  await page.goto("/en/");
  await expect(page.locator(".prism-lines")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".banner-control")).toBeHidden();
  await page.waitForTimeout(800);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("banner follows the mouse, resets on exit and respects motion controls", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/en/");
  const hero = page.locator(".prism-hero");
  const art = hero.locator(".prism-lines");
  const title = hero.getByRole("heading");
  const pause = hero.getByRole("button", { name: "Pause banner" });
  await pause.hover();
  await expect(hero).toHaveAttribute("data-tracking", "true");
  const initial = await title.boundingBox();
  const offset = () => art.evaluate(el => parseFloat(getComputedStyle(el).translate));
  const glow = () => hero.evaluate(el => getComputedStyle(el, "::after").opacity);
  await expect.poll(offset).toBeGreaterThan(0);
  await hero.hover({ position: { x: 40, y: 100 } });
  await expect.poll(offset).toBeLessThan(0);
  await expect.poll(glow).toBe("1");
  expect(await title.boundingBox()).toEqual(initial);
  await page.mouse.move(0, 0);
  await expect.poll(offset).toBe(0);
  await expect.poll(glow).toBe("0");
  await hero.dispatchEvent("pointermove", { pointerType: "touch" });
  await expect(hero).not.toHaveAttribute("data-tracking");
  await pause.click();
  await hero.hover({ position: { x: 40, y: 100 } });
  await expect(hero).not.toHaveAttribute("data-tracking");
  await hero.getByRole("button", { name: "Play banner" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await hero.hover({ position: { x: 50, y: 80 } });
  await expect(hero).not.toHaveAttribute("data-tracking");
  await expect(art).toHaveCSS("translate", "none");
});
