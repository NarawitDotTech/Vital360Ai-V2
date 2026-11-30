import { expect, test } from "@playwright/test";

test("the face scan can be cancelled and releases the selfie camera", async ({
  page,
}) => {
  await page.goto("/en/consent/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Agree/ }).click();
  await page.getByRole("link", { name: /Face pulse/ }).click();
  await page.getByRole("button", { name: "Start face scan" }).click();
  await expect(page.getByText(/Move closer until/)).toBeVisible();
  const track = await page
    .locator("video")
    .evaluateHandle(
      (el) =>
        ((el as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0],
    );
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.getByRole("button", { name: "Start face scan" }),
  ).toBeVisible();
  await expect.poll(() => track.evaluate((t) => t.readyState)).toBe("ended");
  await expect(page.getByText(/Estimated pulse:/)).toHaveCount(0);
});
