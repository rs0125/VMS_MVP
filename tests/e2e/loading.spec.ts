import { expect, test, type Page } from "@playwright/test";

const timezone = "America/New_York";
const session = {
  email: "owner@example.test",
  role: "owner",
  workspace: { id: "fixture", name: "Example yard", timezone },
};

// Hold each stage independently so an unexpectedly fast response cannot skip a check.
async function hold(page: Page, path: string, json: unknown) {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/" + path, async (route) => {
    await promise;
    await route.fulfill({ json });
  });
  return resolve;
}

async function bounds(page: Page, selector: string) {
  await page.evaluate(() => document.fonts.ready);
  return page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x, y, width, height];
    });
}

function expectAligned(before: number[], after: number[]) {
  // Allow subpixel differences between text line boxes and CSS dimensions.
  expect(Math.max(...after.map((value, i) => Math.abs(value - before[i])))).toBeLessThan(2);
}

test("history preserves row geometry through access and data checks", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const grant = await hold(page, "api/session", session);
  await page.route("**/api/realtime", (route) => route.abort());
  const finish = await hold(page, "api/history", {
    total: 1,
    timezone,
    rows: [
      {
        id: "one",
        name: "Ravi Kumar",
        company: "Kaveri Logistics",
        purpose: "delivery",
        reference: "A7BC1234",
        requested_at: new Date().toISOString(),
        status: "checked_out",
      },
    ],
  });
  await page.goto("/app/history");
  await expect(page.getByRole("status")).toHaveText("Loading workspace…");
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("link")).toHaveCount(0);
  const row = ".history-list tbody tr";
  const initial = await bounds(page, row);
  await expect(page.locator(".skeleton").first()).toHaveCSS("animation-name", "none");
  grant();
  await expect(page.getByRole("status")).toHaveText("Loading history…");
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Export/ })).toHaveCount(0);
  await expect(page.locator(".visit-ref .skeleton").first()).toBeVisible();
  const loading = await bounds(page, row);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  finish();
  await expect(page.getByRole("button", { name: "Ravi Kumar" })).toBeVisible();
  await expect(page.locator(".skeleton")).toHaveCount(0);
  const ready = await bounds(page, row);
  expectAligned(initial, ready);
  expectAligned(loading, ready);
});

test("a delayed pass leaves the issue form in place and preserves edits", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/session", (route) => route.fulfill({ json: session }));
  await page.route("**/api/realtime", (route) => route.abort());
  const finish = await hold(page, "api/passes", [
    {
      id: "one",
      name: "Neha Rao",
      company: "Harbor Logistics",
      issuer: session.email,
      starts: "2026-01-01",
      ends: "2026-12-31",
    },
  ]);
  await page.goto("/app/vendors");
  await expect(page.getByRole("status")).toHaveText("Loading passes…");
  const form = await bounds(page, "#issue-pass");
  await expect(page.getByLabel("Vendor name")).toHaveAttribute("placeholder", "Neha Rao");
  await expect(page.getByLabel(/Vehicle/)).toHaveAttribute("placeholder", "MH 12 KL 7356");
  await page.getByLabel("Vendor name").fill("Next person");
  finish();
  await expect(page.getByRole("button", { name: "Show pass" })).toBeVisible();
  await expect(page.locator(".skeleton")).toHaveCount(0);
  await expect(page.getByLabel("Vendor name")).toHaveValue("Next person");
  expectAligned(form, await bounds(page, "#issue-pass"));
});

test("a first receipt check reserves space without implying approval", async ({ page }) => {
  const finish = await hold(page, "visit/status", {
    status: "waiting",
    reference: "A7BC1234",
    property: "Example yard",
  });
  await page.goto("/visit");
  await expect(page.getByRole("status")).toHaveText("Checking visit…");
  await expect(page.getByRole("heading")).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveCount(0);
  const loading = await bounds(page, ".receipt");
  finish();
  await expect(page.getByRole("heading", { name: "Waiting" })).toBeVisible();
  await expect(page.locator(".skeleton")).toHaveCount(0);
  expectAligned(loading, await bounds(page, ".receipt"));
});
