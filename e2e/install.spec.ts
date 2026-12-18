import { expect, test, type Page } from "@playwright/test";

async function offerInstall(page: Page) {
  return page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => { document.body.dataset.promptCalled = "yes"; },
    });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
}

test("a native offer arriving during manual guidance is usable only after tapping Install", async ({ page }) => {
  await page.goto("/en/");
  const reminder = page.getByRole("dialog", { name: "Add Prism Health" });
  await reminder.getByText("Show me how").click();
  expect(await offerInstall(page)).toBe(true);
  const install = reminder.getByRole("button", { name: "Install", exact: true });
  await expect(install).toBeVisible();
  await expect(page.locator("body")).not.toHaveAttribute("data-prompt-called");
  await install.click();
  await expect(page.locator("body")).toHaveAttribute("data-prompt-called", "yes");
  await expect(reminder).toBeHidden();
});

test("dismissing the reminder leaves later native offers to Chrome", async ({ page }) => {
  await page.goto("/en/");
  const reminder = page.getByRole("dialog", { name: "Add Prism Health" });
  await reminder.getByText("Not now").click();
  expect(await offerInstall(page)).toBe(false);
  await expect(reminder).toBeHidden();
});
