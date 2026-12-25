// Capture the real sample previews for the homepage with a local preview running.
import { chromium } from "@playwright/test";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  await page.goto("http://localhost:" + (process.argv[2] || "3000"), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const capture = async (step, target) => {
    await page.getByRole("button", { name: step, exact: true }).click();
    await page.locator(".scene img").evaluate((image) => image.decode());
    await page
      .locator("#sample")
      .screenshot({ path: "docs/screens/" + target + ".png", animations: "disabled" });
  };
  await capture("Approval", "review");
  await capture("Entry", "approved");
  await capture("History", "completed");
  await page.setViewportSize({ width: 390, height: 844 });
  await capture("Approval", "review-mobile");
  for (const size of [192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.evaluate(() => {
      const mark =
        document.querySelector(".home-bar .brand svg") || document.body.firstElementChild;
      document.body.replaceChildren(mark);
      mark.style.cssText = "width:66%;height:66%;color:white";
      document.body.style.cssText =
        "background:#000710;display:grid;place-items:center;height:100vh";
    });
    await page.screenshot({ path: "public/icon-" + size + ".png", scale: "css" });
  }
} finally {
  await browser.close();
}
