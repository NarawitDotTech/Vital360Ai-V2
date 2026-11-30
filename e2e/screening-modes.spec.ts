import { expect, test } from "@playwright/test";

test("guided results unlock at three and History reopens the saved checks in a fresh individual session", async ({
  page,
}) => {
  await page.goto("/en/");
  const start = page.getByRole("button", { name: "Start screening" });
  await start.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(start).toBeFocused();
  await start.click();
  await page.getByRole("button", { name: /Step by step/ }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Agree/ }).click();
  await expect(page.getByRole("status")).toContainText("0 of 3");
  const parts = ["audio", "resp", "hr"].map((modality) => ({
    modality,
    label: "normal",
    modelVersion: "real-1",
    tier: "green",
    confidence: 0.8,
    probs: { normal: 0.8 },
    latencyMs: 1,
    extras: modality === "hr" ? { heartBpm: 72 } : {},
  }));
  await page.evaluate(
    (data) => sessionStorage.setItem("v360.session", JSON.stringify(data)),
    parts.slice(0, 2),
  );
  await page.goto("/en/results/");
  await expect(page).toHaveURL(/\/en\/capture\/$/);
  await expect(page.getByRole("status")).toContainText("2 of 3");
  await expect(page.getByTestId("see-summary")).toHaveCount(0);
  await page.evaluate(
    (data) => sessionStorage.setItem("v360.session", JSON.stringify(data)),
    parts,
  );
  await page.reload();
  await page.getByTestId("see-summary").click();
  await page.getByRole("button", { name: "Save to history" }).click();
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toBeVisible();

  await page.goto("/en/");
  await start.click();
  await page.getByRole("button", { name: /One check/ }).click();
  await expect(page).toHaveURL(/\/en\/capture\/$/);
  expect(
    await page.evaluate(() => sessionStorage.getItem("v360.session")),
  ).toBeNull();
  await page.goto("/en/history/");
  await page.getByRole("link", { name: "View summary", exact: true }).click();
  await expect(
    page.getByTestId("findings").getByTestId("result-hr"),
  ).toContainText("72");
  await expect(
    page.getByTestId("findings").getByTestId("result-audio"),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("result-resp")).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("v360.session")),
  ).toBeNull();
});
