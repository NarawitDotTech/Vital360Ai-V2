import { expect, test } from "@playwright/test";

test("logo is stationary and controls fit at large text", async ({ page }) => {
  await page.setViewportSize({width:320,height:720});
  await page.addInitScript(() => localStorage.setItem("v360.preferences", JSON.stringify({large:true,install:false,motion:false})));
  for (const lang of ["th","en"]) {
    let origin;
    for(const route of ["","settings/","history/"]) {
      await page.goto(`/${lang}/${route}`);
      await page.evaluate(() => document.fonts.ready);
      const logo = await page.locator("header img").first().boundingBox();
      expect(logo).not.toBeNull();
      if (!origin) origin = logo;
      expect(logo).toEqual(origin);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    }
  }
});

test("camera motion yields an experimental rate with no risk classification", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas=document.createElement("canvas");
      canvas.width=640;
      canvas.height=480;
      const ctx=canvas.getContext("2d")!;
      const paint = () => {
        const dy=5*Math.sin(performance.now()*Math.PI/2000);
        for(let y=-12;y<500;y+=5) {
          const gray=Math.round(135+65*Math.sin(y/14)+21*Math.sin(y*1.02));
          ctx.fillStyle=`rgb(${gray},${gray},${gray})`;
          ctx.fillRect(0,y+dy,640,6);
        }
      };
      paint();
      setInterval(paint,33);
      return canvas.captureStream(30);
    };
  });
  await page.goto("/en/consent/");
  await page.getByRole("checkbox").check();
  await page.getByText("Agree and continue").click();
  await page.getByRole("link",{name:/Breathing changes/}).click();
  await page.getByRole("button",{name:"Open camera"}).click();
  await page.getByRole("button",{name:/Start 20-second/}).click({timeout:12000});
  await expect(page.getByTestId("resp-value")).toContainText("15 breaths",{timeout:30000});
  await expect(page.getByTestId("result-resp")).toContainText("Experimental");
  await expect(page.getByTestId("ai-summary-headline")).toContainText("Measurement summary");
  await page.getByRole("button",{name:"Save to history"}).click();
  await expect(page.getByRole("button",{name:"Saved",exact:true})).toBeVisible();
  await page.goto("/en/report/");
  await expect(page.getByTestId("report-checks")).toContainText("15 breaths");
});
