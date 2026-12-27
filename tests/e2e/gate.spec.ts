import { expect, test, type Page } from "@playwright/test";
test("sample visit is responsive, interactive and local", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") writes.push(req.url());
  });
  await page.goto("/");
  await page.getByRole("link", { name: "See a sample visit" }).click();
  const steps = page.getByRole("list", { name: "Sample visit steps" });
  const current = steps.locator("button[aria-current=step]");
  await expect(steps.getByRole("button")).toHaveCount(6);
  await expect(current).toHaveAccessibleName("Gate setup");
  await page.getByRole("button", { name: "Edit sample property" }).click();
  await page.getByLabel("Property name").fill("West Gate");
  await page.getByRole("button", { name: "Continue to check-in" }).click();
  await page.getByLabel("Full name").fill("Alex Taylor");
  await page.getByRole("button", { name: "Request entry" }).click();
  await expect(current).toHaveAccessibleName("Approval");
  await expect(page.getByText("Manager", { exact: true })).toBeVisible();
  await expect(page.getByText("Driver’s phone")).toBeVisible();
  await page.getByLabel("Driver instructions").fill("Bay 42");
  await page.getByRole("button", { name: "Approve delivery" }).click();
  await expect(current).toHaveAccessibleName("Entry");
  await expect(page.getByText("Guard", { exact: true })).toBeVisible();
  await expect(page.getByText("Bay 42")).toBeVisible();
  await page.getByRole("button", { name: "Record entry" }).click();
  await expect(page.getByText(/Entry recorded/)).toBeVisible();
  await page.getByRole("button", { name: "Check out" }).click();
  await expect(page.getByText(/Visit complete/)).toBeVisible();
  await expect(current).toHaveAccessibleName("History");
  await expect(page.getByText(/Completed visit/)).toBeVisible();
  await page.getByRole("link", { name: "View shift log" }).click();
  const log = page.getByRole("region", { name: "Sample shift log" });
  await expect(log.getByText("Alex Taylor")).toBeVisible();
  await expect(log.getByText("8:45 AM")).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export sample CSV" }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe("sample-shift-log.csv");
  const { readFile } = await import("node:fs/promises");
  expect(await readFile(await file.path(), "utf8")).toContain(
    '"Alex Taylor","Delivery","8:02 AM","8:04 AM","8:08 AM","8:45 AM","Checked out"',
  );
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("button", { name: "Continue to check-in" })).toBeVisible();
  await expect(log.getByText("Alex Taylor")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect(writes).toEqual([]);
});
test("the sample QR link starts at check-in and stays separate from a real arrival", async ({
  page,
}) => {
  await page.goto("/#driver-check-in");
  await expect(page.getByRole("heading", { name: "Check in at the gate" })).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Ravi Kumar");
  await expect(page.getByLabel("Plate or truck number")).toHaveValue("KA 03 MN 4821");
  await page.getByRole("button", { name: "Request entry" }).click();
  await page.getByRole("button", { name: "Decline" }).click();
  await expect(page.getByRole("button", { name: "Entry", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Checkout", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Record entry" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check out" })).toHaveCount(0);
  await expect(page.getByText("Request declined")).toBeVisible();
  expect((await page.context().cookies()).some((cookie) => cookie.name === "gr-receipt")).toBe(
    false,
  );
});
test("the sample handles long instructions without hiding the status or losing the stepper", async ({
  page,
}) => {
  await page.goto("/#sample");
  const steps = page.getByRole("list", { name: "Sample visit steps" });
  await steps.getByRole("button", { name: "Check-in" }).click();
  await expect(page.getByRole("heading", { name: "Check in at the gate" })).toBeFocused();
  const name = page.getByLabel("Full name");
  await name.fill("A".repeat(100));
  await expect(name).toHaveValue("A".repeat(100));
  await page.getByRole("button", { name: "Request entry" }).click();
  await expect(page.getByRole("heading", { name: "Review the request" })).toBeFocused();
  const message = "B".repeat(160);
  const instructions = page.getByLabel("Driver instructions");
  await instructions.fill(message);
  await expect(instructions).toHaveValue(message);
  await page.getByRole("button", { name: "Approve delivery" }).click();
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByText("Wait for the guard before entering.")).toBeVisible();
  const fits = await page.evaluate(() => {
    const scene = document.querySelector(".scene")!.getBoundingClientRect();
    const preview = document.querySelector(".preview-status")!.getBoundingClientRect();
    const allSteps = [...document.querySelectorAll(".visit-steps button")];
    return (
      preview.bottom <= scene.bottom &&
      preview.right <= scene.right &&
      document.documentElement.scrollWidth <= innerWidth &&
      allSteps.every((button) => button.getBoundingClientRect().right <= innerWidth)
    );
  });
  expect(fits).toBe(true);
  await page.getByRole("button", { name: "Revoke approval" }).click();
  await expect(steps.getByRole("button", { name: "Entry" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Check out" })).toHaveCount(0);
});
test("shift filters expose the correct visits and their timestamps", async ({ page }) => {
  await page.goto("/#log");
  const log = page.getByRole("region", { name: "Sample shift log" });
  await log.getByRole("button", { name: "On site 1" }).click();
  await expect(log.getByText("Neha Rao")).toHaveCount(0);
  await log.getByText("Arjun Nair").click();
  await expect(log.getByText("8:43 AM")).toBeVisible();
  await log.getByRole("button", { name: "Waiting 1" }).click();
  await expect(log.getByText("Neha Rao")).toBeVisible();
  await expect(log.getByText("Arjun Nair")).toHaveCount(0);
  await log.getByRole("button", { name: "All visits 3" }).click();
  await expect(log.getByText("Priya Shah")).toBeVisible();
});
test("shift filters and timeline keep whole words when the card narrows", async ({ page }) => {
  await page.goto("/#sample");
  await page.getByRole("button", { name: "History", exact: true }).click();
  const log = page.getByRole("region", { name: "Sample shift log" });
  await expect(log.getByRole("button", { name: "All visits 4" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Independently constrain the card in a desktop viewport to catch flex shrinking.
  for (const [width, cardWidth, fontSize] of [
    [320, 0, 16],
    [390, 0, 16],
    [801, 0, 16],
    [1080, 322, 16],
    [1440, 360, 20],
    [1440, 0, 16],
  ]) {
    await page.setViewportSize({ width, height: 840 });
    const broken = await log.evaluate(
      (card, [size, root]) => {
        document.documentElement.style.fontSize = root + "px";
        card.style.width = size ? size + "px" : "";
        const nodes = card.querySelectorAll<HTMLElement>(
          ".log-filters span, .log-name, .log-status, .log-meta span, details[open] dt, details[open] dd",
        );
        const errors: string[] = [];
        for (const node of nodes) {
          const range = document.createRange();
          range.selectNodeContents(node);
          const line = parseFloat(getComputedStyle(node).lineHeight);
          if (
            range.getBoundingClientRect().height > line + 1 ||
            node.scrollWidth > node.clientWidth + 1
          )
            errors.push(node.textContent || node.tagName);
        }
        if (
          card.scrollWidth > card.clientWidth ||
          document.documentElement.scrollWidth > innerWidth
        )
          errors.push("overflow");
        return errors;
      },
      [cardWidth, fontSize],
    );
    expect(broken, "viewport " + width + " card " + cardWidth + " text " + fontSize).toEqual([]);
  }
});

test("homepage navigation reaches the FAQ on small and large screens", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  const trigger = nav.getByRole("button", { name: "Open menu" });
  if (await trigger.isVisible()) await trigger.click();
  await nav.getByRole("link", { name: "FAQs" }).click();
  await expect(page).toHaveURL(/#faq$/);
  await page.getByText("What if a visitor has no phone?").click();
  await expect(page.getByText(/A guard can register the arrival/)).toBeVisible();
});
test("invalid sign and missing receipt fail closed", async ({ page }) => {
  const response = await page.goto("/g/bad");
  expect(response?.headers()["cache-control"]).toContain("no-store");
  await expect(page.getByText("Please speak to gate staff.")).toBeVisible();
  await page.goto("/visit");
  await expect(page.getByText(/No active receipt/)).toBeVisible();
});
test("the offline cache contains only the explanation and icons", async ({ page }) => {
  await page.goto("/");
  const cached = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const cache = await caches.open("gate-public-v2");
    return (await cache.keys()).map((req) => new URL(req.url).pathname).sort();
  });
  expect(cached).toEqual(["/icon-192.png", "/icon-512.png", "/offline.html"]);
});
const post = (client: Page, op: string, data: object = {}) =>
  client.request.post("http://localhost:3000/api/" + op, {
    data,
    headers: { Origin: "http://localhost:3000" },
  });
async function login(page: Page, role: "owner" | "guard" | "manager" | "other") {
  await page.goto("http://localhost:3000/login");
  await page.getByLabel("Work email").fill(role + "@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Local-fixture-123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Gate queue" })).toBeVisible();
}
test("staff can reach arrivals, search and sign-out from the queue", async ({
  page,
  isMobile,
}, info) => {
  test.skip(!info.config.metadata.localPostgres, "Uses the isolated local account");
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await login(page, "guard");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const search = page.getByRole("searchbox", { name: "Search active visits" });
  const tabs = page.getByRole("group", { name: "Filter active visits" });
  await expect(tabs.getByRole("button", { name: /^Waiting \d+/ })).toBeVisible();
  if (isMobile) {
    await expect(search).toBeHidden();
    await expect(button("Sign out")).toBeHidden();
    await expect(tabs).toBeInViewport();
    expect((await tabs.boundingBox())!.y).toBeLessThan(180);
  }
  for (const [action, field] of [
    ["Manual arrival", "Full name"],
    ["Check vendor pass", "Pass code"],
  ]) {
    if (isMobile) await button("Arrival").click();
    await button(action).click();
    await expect(page.getByRole("dialog").getByLabel(field)).toBeVisible();
    await button("Close").click();
    await expect(button(isMobile ? "Arrival" : action)).toBeFocused();
  }
  const approved = tabs.getByRole("button", { name: /^Approved / });
  await approved.click();
  if (isMobile) {
    await button("Search visits").click();
    await expect(search).toBeFocused();
  }
  await search.fill("absent-reference");
  await expect(page.getByText("No matching visits.")).toBeVisible();
  await expect(tabs.getByRole("button")).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (isMobile) {
    await page.evaluate(() => (document.documentElement.style.fontSize = "150%"));
    expect(
      await tabs
        .getByRole("button")
        .evaluateAll((buttons) =>
          buttons.every(
            (button) =>
              button.clientWidth >= 44 &&
              button.clientHeight >= 44 &&
              button.scrollWidth <= button.clientWidth,
          ),
        ),
    ).toBe(true);
    await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    await button("Close search").click();
    await expect(search).toBeHidden();
  } else {
    await search.press("Escape");
    await expect(search).toHaveValue("");
  }
  await expect(approved).toHaveAttribute("aria-pressed", "true");
  await expect(button("Refresh")).toHaveCount(0);
  await Promise.all([page.waitForResponse("**/api/queue"), page.reload()]);
  await expect(tabs.getByRole("button", { name: /^Waiting \d+/ })).toBeVisible();
  await button("Staff account").click();
  await expect(page.getByRole("dialog")).toContainText("guard@example.test");
  await button("Sign out").click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
test("a seeded owner, guard and separate visitor complete a delivery", async ({
  page,
  browser,
}, info) => {
  test.skip(
    process.env.LOCAL_GATE_E2E !== "1" && !info.config.metadata.localPostgres,
    "Needs seeded Supabase or the isolated PostgreSQL fixture",
  );
  test.setTimeout(60000);
  await login(page, "owner");
  await page.getByRole("link", { name: "Settings" }).click();
  if (info.project.name === "mobile")
    await page.getByRole("link", { name: "Gate sign", exact: true }).click();
  const url = await page.getByRole("link", { name: "Preview form" }).getAttribute("href");
  expect(url).toMatch(/^http:\/\/localhost:3000\/g\//);
  await expect(page.locator("canvas")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("gate-sign.png");
  expect(await download.failure()).toBeNull();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sign canvas")).toBeVisible();
  if (info.config.metadata.localPostgres) {
    await download.saveAs(info.outputPath("gate-sign.png"));
    await page.pdf({
      path: info.outputPath("gate-sign.pdf"),
      format: "Letter",
      preferCSSPageSize: true,
    });
  }
  await expect(page.getByRole("heading", { name: "Team" })).toHaveCount(0);
  await page.emulateMedia({ media: "screen" });
  const guard = await browser.newPage();
  await login(guard, "guard");
  await expect(guard.getByRole("link", { name: "History" })).toHaveCount(0);
  await expect(guard.getByRole("heading", { name: "Gate queue" })).toHaveAccessibleDescription(
    /Live updates/,
    { timeout: 15000 },
  );
  const visitor = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await visitor.goto(url!);
  await expect(visitor.getByLabel("Full name")).toHaveAttribute("placeholder", "Ravi Kumar");
  await expect(visitor.getByLabel(/Vehicle/)).toHaveAttribute("placeholder", "KA 03 MN 4821");
  await expect(visitor.getByLabel(/Vehicle/)).toHaveValue("");
  const name = "Test visitor " + Date.now();
  await visitor.getByLabel("Full name").fill(name);
  await visitor.getByLabel("Company").fill("Example Freight");
  await visitor.getByLabel(/Vehicle/).fill("TX 123");
  await visitor.getByRole("button", { name: "Request entry" }).click();
  await expect(visitor.getByText("Wait outside for approval.")).toBeVisible();
  const guardCard = guard.getByRole("article").filter({ hasText: name });
  await expect(guardCard).toBeVisible({ timeout: 5000 });
  await expect(guardCard.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
  await visitor.reload();
  await expect(visitor.getByText("Wait outside for approval.")).toBeVisible();
  await page.getByRole("link", { name: "Queue" }).click();
  const card = page.getByRole("article").filter({ hasText: name });
  await card.getByRole("button", { name: "Approve", exact: true }).click();
  await page.getByLabel(/Visitor instructions/).fill("Proceed to Bay 3");
  await page.getByRole("button", { name: "Approve visit" }).click();
  await expect(visitor.getByText("Proceed to Bay 3")).toBeVisible({ timeout: 12000 });
  await guard.getByRole("button", { name: /^Approved / }).click();
  await guardCard.getByText("Record entry").click();
  await guard.getByRole("button", { name: "Confirm entry" }).click();
  await guard.getByRole("button", { name: /^On site / }).click();
  await guardCard.getByText("Check out").click();
  await guard.getByRole("button", { name: "Confirm checkout" }).click();
  await expect(visitor.getByText(/Visit complete/)).toBeVisible({ timeout: 12000 });
  await visitor.close();
  await guard.close();
  await page.getByRole("link", { name: "History" }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByText(/Instruction.*Proceed to Bay 3/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Activity" })).toBeInViewport();
  expect(
    await page.locator(".history-list").evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});

test("simultaneous staff entry attempts commit once on the local database", async ({
  page,
  browser,
}, info) => {
  test.skip(
    process.env.LOCAL_GATE_E2E !== "1" && !info.config.metadata.localPostgres,
    "Needs seeded Supabase or the isolated PostgreSQL fixture",
  );
  const guard = await browser.newPage();
  await Promise.all([login(page, "manager"), login(guard, "guard")]);
  const manual = await post(guard, "manual", {
    key: crypto.randomUUID(),
    name: "Race fixture",
    company: "",
    vehicle: "",
    purpose: "meeting",
    reason: "Check in",
  });
  expect(manual.ok()).toBe(true);
  const { reference } = await manual.json();
  async function row() {
    const visits = await (await post(guard, "queue")).json();
    const visit = visits.find((v: { reference: string }) => v.reference === reference);
    expect(visit).toBeTruthy();
    return { id: visit.id, status: visit.status, version: visit.version };
  }
  const waiting = await row();
  expect((await post(guard, "approve", waiting)).status()).toBe(403);
  expect((await post(page, "approve", waiting)).ok()).toBe(true);
  const approved = await row();
  const responses = await Promise.all([
    post(guard, "enter", approved),
    post(page, "enter", approved),
  ]);
  expect(responses.map((r) => r.status()).sort()).toEqual([200, 409]);
  expect((await post(guard, "checkout", await row())).ok()).toBe(true);
  const events = await (await post(page, "events", { id: waiting.id })).json();
  expect(events.filter((event: { action: string }) => event.action === "enter")).toHaveLength(1);
  await guard.close();
});

test("lost submission and approval replies recover without duplicate events or admission", async ({
  page,
  browser,
}, info) => {
  test.skip(
    process.env.LOCAL_GATE_E2E !== "1" && !info.config.metadata.localPostgres,
    "Needs seeded Supabase or the isolated PostgreSQL fixture",
  );
  await login(page, "owner");
  const { workspace } = await (await post(page, "session")).json();
  const visitor = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const name = "Retry fixture " + Date.now();
  const gate = "http://localhost:3000/g/" + workspace.code;
  await visitor.goto(gate);
  await visitor.getByLabel("Full name").fill(name);
  await visitor.getByLabel("Company").fill("Example Freight");
  await visitor.getByLabel(/Vehicle/).fill("TX 123");
  const submit = visitor.getByRole("button", { name: "Request entry" });
  let committed = false;
  await visitor.route(
    "**/visit/arrive",
    async (route) => {
      committed = (await route.fetch()).ok();
      await route.abort("connectionreset");
    },
    { times: 1 },
  );
  await submit.click();
  await expect(visitor.getByText(/Connection lost/)).toBeVisible();
  expect(committed).toBe(true);
  await visitor.context().clearCookies();
  await expect(visitor.getByLabel("Full name")).toHaveValue(name);
  await submit.click();
  await expect(visitor.getByText("Wait outside for approval.")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByText("Wait outside for approval.")).toBeVisible();
  const matching = async () =>
    (await (await post(page, "queue")).json()).filter((v: { name: string }) => v.name === name);
  const rows = await matching();
  expect(rows).toHaveLength(1);
  const card = page.getByRole("article").filter({ hasText: name });
  await page.reload();
  await page.route(
    "**/api/approve",
    async (route) => {
      await route.fetch();
      await page.context().setOffline(true);
      await route.abort("connectionreset");
    },
    { times: 1 },
  );
  await card.getByRole("button", { name: "Approve", exact: true }).click();
  await page.getByLabel(/Visitor instructions/).fill("Bay 8");
  await page.getByRole("button", { name: "Approve visit" }).click();
  await expect(page.getByText(/Disconnected\. Data may be stale/)).toBeVisible();
  await expect(page.getByText(/Connection lost/)).toBeVisible();
  await expect(page.getByText(name + " · Approved")).toHaveCount(0);
  await page.context().setOffline(false);
  await expect(page.getByText(/Disconnected\. Data may be stale/)).toHaveCount(0);
  await page.getByRole("button", { name: /^Approved / }).click();
  await expect(card.getByRole("button", { name: "Record entry" })).toBeEnabled();
  await visitor.getByRole("button", { name: "Refresh" }).click();
  await expect(visitor.getByText("Bay 8")).toBeVisible();
  const approved = await matching();
  expect(approved).toHaveLength(1);
  expect(approved[0]).toMatchObject({ status: "approved", entered_at: null });
  const events = await (await post(page, "events", { id: rows[0].id })).json();
  expect(events.map((event: { action: string }) => event.action)).toEqual(["request", "approve"]);
  expect((await post(page, "revoke", approved[0])).ok()).toBe(true);
  await visitor.context().setOffline(true);
  await expect(visitor.getByText("Bay 8")).toHaveCount(0);
  await expect(visitor.getByText(/Status may be outdated/)).toBeVisible();
  await visitor.context().setOffline(false);
  await expect(visitor.getByText("Approval withdrawn")).toBeVisible();
  await visitor.close();
});

test("removing a connected guard clears the queue and denies further requests", async ({
  page,
  browser,
}, info) => {
  test.skip(!info.config.metadata.localPostgres, "Uses a disposable fourth staff identity");
  const guard = await browser.newPage();
  await Promise.all([login(page, "owner"), login(guard, "other")]);
  await expect(guard.getByRole("heading", { name: "Gate queue" })).toHaveAccessibleDescription(
    /Live updates/,
    { timeout: 15000 },
  );
  const name = "Access fixture " + Date.now();
  const data = {
    name,
    company: "",
    vehicle: "",
    purpose: "meeting",
    reason: "Check in",
    key: crypto.randomUUID(),
  };
  expect((await post(page, "manual", data)).ok()).toBe(true);
  await expect(guard.getByText(name, { exact: false })).toBeVisible();
  const { members } = await (await post(page, "team")).json();
  const member = members.find((item: { email: string }) => item.email === "other@example.test");
  expect((await post(page, "remove", { id: member.id })).ok()).toBe(true);
  await expect(guard.getByRole("heading", { name: "Set up your gate" })).toBeVisible();
  await expect(guard.getByText(name, { exact: false })).toHaveCount(0);
  expect((await post(guard, "queue")).status()).toBe(403);
  expect((await post(guard, "manual", { ...data, key: crypto.randomUUID() })).status()).toBe(403);
  const invite = await post(page, "invite", { email: member.email, role: "guard" });
  expect((await post(guard, "accept", await invite.json())).ok()).toBe(true);
  const rows = await (await post(page, "queue")).json();
  const row = rows.find((item: { name: string }) => item.name === name);
  expect((await post(page, "cancel", { ...row, note: "End of test" })).ok()).toBe(true);
  await guard.close();
});

test("account, policy, offline and missing pages fit a small viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const url of [
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/auth/callback",
    "/privacy",
    "/terms",
    "/offline.html",
    "/missing-page",
  ]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url).toBe(
      true,
    );
  }
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("settings keeps edits across mobile sections and handles direct links", async ({
  page,
}, info) => {
  test.skip(!info.config.metadata.localPostgres, "Uses the isolated local owner");
  await page.setViewportSize({ width: 320, height: 690 });
  await login(page, "owner");
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  const back = page.getByRole("button", { name: "Back to settings" });
  const menu = page.getByRole("navigation", { name: "Settings sections" });
  await link("Settings").click();
  await expect(menu.getByRole("link")).toHaveCount(5);
  await expect(link("Account")).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel("Property name")).toBeHidden();
  await link("Property details").click();
  const city = page.getByRole("textbox", { name: "City", exact: true });
  await city.fill("Draft town");
  await page.goBack();
  await expect(link("Property details")).toBeFocused();
  await link("Account").click();
  await expect(link("Change password")).toBeVisible();
  await link("Settings").click();
  await link("Property details").click();
  await expect(city).toHaveValue("Draft town");
  await back.click();
  await expect(menu).toBeVisible();
  await page.goto("/app/settings#gate-sign");
  await expect(page.getByRole("heading", { name: "Gate sign", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator(".sign canvas")).toBeInViewport();
  await back.click();
  await expect(menu).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("settings saves the property, manages an invite and confirms shorter retention", async ({
  page,
  isMobile,
}, info) => {
  test.skip(!info.config.metadata.localPostgres, "Modifies the disposable local property only");
  await login(page, "owner");
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  async function open(name: string) {
    if (isMobile && (await page.getByRole("button", { name: "Back to settings" }).isVisible()))
      await click("Back to settings");
    await page.getByRole("link", { name, exact: true }).click();
  }
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await open("Property details");
  const instructions = page.getByLabel(/Arrival instructions/);
  const original = await instructions.inputValue();
  await instructions.fill("Use the marked lane.");
  await click("Save property");
  await expect(page.getByText("Property saved.")).toBeVisible();
  const property = async () => (await (await post(page, "session")).json()).workspace;
  expect((await property()).instructions).toBe("Use the marked lane.");
  await instructions.fill(original);
  await Promise.all([page.waitForResponse("**/api/property"), click("Save property")]);
  await open("Team");
  const email = "new-" + Date.now() + "@example.test";
  await page.getByLabel("Staff email").fill(email);
  await click("Create invite link");
  const pending = page.locator("summary").filter({ hasText: email });
  await pending.click();
  await click("Revoke invitation");
  await expect(pending).toHaveCount(0);
  await open("Record retention");
  const days = (n: number) => page.getByRole("radio", { name: new RegExp("^" + n + " days") });
  const save = page.getByRole("button", { name: "Save retention period" });
  await expect(days(90)).toBeChecked();
  await days(30).check();
  expect((await property()).retention).toBe(90);
  page.once("dialog", (d) => d.dismiss());
  await save.click();
  expect((await property()).retention).toBe(90);
  page.once("dialog", (d) => d.accept());
  await save.click();
  await expect(save).toBeDisabled();
  await expect(page.getByText("Retention period saved.")).toBeVisible();
  expect((await property()).retention).toBe(30);
  await days(90).check();
  await save.click();
  await expect(page.getByText("Retention period saved.")).toBeVisible();
  expect((await property()).retention).toBe(90);
});

test("settings links and vendor previews reveal the target on mobile", async ({ page }, info) => {
  test.skip(!info.config.metadata.localPostgres, "Uses the disposable local property");
  await page.setViewportSize({ width: 375, height: 740 });
  await login(page, "owner");
  await page.goto("/setup");
  await page.getByRole("link", { name: "Invite staff" }).click();
  await expect(page.getByRole("heading", { name: "Team" })).toBeInViewport();
  await page.getByRole("link", { name: "Vendors", exact: true }).click();
  await page.getByLabel("Vendor name").fill("Sample " + Date.now());
  await page.getByLabel("Company").fill("Sample Logistics");
  await page.getByLabel("Start date").fill("2020-01-01");
  await page.getByLabel("End date").fill("2100-12-31");
  await page.getByRole("button", { name: "Issue pass" }).click();
  await expect(page.locator(".sign canvas")).toBeInViewport({ ratio: 0.95 });
  await page.reload();
  await expect(page.getByRole("button", { name: "Show pass" }).first()).toBeInViewport({
    ratio: 1,
  });
  await page.getByRole("link", { name: "Issue a pass" }).click();
  await expect(page.getByLabel("Vendor name")).toBeInViewport();
  await page.getByRole("link", { name: "View passes" }).click();
  await page.getByRole("button", { name: "Show pass" }).first().click();
  await expect(page.locator(".sign canvas")).toBeInViewport({ ratio: 0.95 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the same account menu and role navigation follow staff across screens", async ({
  page,
}, info) => {
  test.skip(!info.config.metadata.localPostgres, "Uses the isolated local account");
  await login(page, "owner");
  const { workspace } = await (await post(page, "session")).json();
  const header = page.getByRole("banner");
  const account = header.getByRole("button", { name: "Staff account" });
  const nav = header.getByRole("navigation", { name: "Workspace" });
  const invite = "/join/" + "a".repeat(64);
  for (const path of [
    "/app",
    "/app/history",
    "/app/vendors",
    "/app/settings",
    "/setup",
    "/reset-password",
    invite,
  ]) {
    await page.goto(path);
    await expect(header.getByRole("link", { name: workspace.name, exact: true })).toBeVisible();
    await expect(nav.getByRole("link")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Refresh" })).toHaveCount(0);
    await account.click();
    const dialog = page.getByRole("dialog", { name: "Staff account" });
    await expect(dialog).toContainText("owner@example.test");
    await expect(dialog.getByRole("button", { name: "Sign out" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(account).toBeFocused();
  }
  await account.click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login?next=" + encodeURIComponent(invite));
});

test("an account without a property can still sign out without workspace links", async ({
  page,
}) => {
  await page.route("**/api/session", (route) =>
    route.fulfill({ json: { email: "new@example.test", role: null, workspace: null } }),
  );
  for (const url of ["/setup", "/join/" + "a".repeat(64)]) {
    await page.goto(url);
    await page.getByRole("button", { name: "Staff account" }).click();
    await expect(page.getByRole("dialog")).toContainText("new@example.test");
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("navigation", { name: "Workspace" })).toHaveCount(0);
  }
});

test("signing out from settings keeps the intended redirect and clears another tab", async ({
  page,
}, info) => {
  test.skip(!info.config.metadata.localPostgres, "Uses the isolated local account");
  await login(page, "owner");
  const queue = await page.context().newPage();
  await queue.goto("/app");
  await expect(queue.getByRole("heading", { name: "Gate queue" })).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  // Keep the old document alive while its logout broadcast is delivered.
  await page.route("**/login", async (route) => {
    const result = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 350));
    await route.fulfill({ response: result });
  });
  await page.getByRole("button", { name: "Staff account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(queue).toHaveURL(/\/login\?next=%2Fapp$/);
  await expect(queue.getByRole("heading", { name: "Gate queue" })).toHaveCount(0);
  await queue.close();
});

test("history supports one-handed filtering and opening a visit from anywhere on its card", async ({
  page,
}, info) => {
  test.skip(!info.config.metadata.localPostgres, "Uses the disposable local property");
  const phone = info.project.name === "mobile";
  if (phone) await page.setViewportSize({ width: 390, height: 740 });
  await login(page, "owner");
  const name = "Park Lane";
  const manual = await post(page, "manual", {
    key: crypto.randomUUID(),
    name,
    company: "Market",
    vehicle: "",
    purpose: "meeting",
    reason: "Visit",
  });
  expect(manual.ok()).toBe(true);
  const { reference } = await manual.json();
  const queue = await (await post(page, "queue")).json();
  const visit = queue.find((item: { reference: string }) => item.reference === reference);
  expect((await post(page, "cancel", { ...visit, note: "Rescheduled" })).ok()).toBe(true);
  await page.getByRole("link", { name: "History" }).click();
  const first = page.locator(".history-list tbody tr").first();
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Previous" })).toHaveCount(0);
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  await page.getByRole("searchbox").fill(reference);
  await expect(page.getByRole("button", { name: "Export 1 to CSV" })).toBeEnabled();
  await filters.click();
  await page.getByLabel("Outcome").selectOption("declined");
  await page.keyboard.press("Escape");
  await expect(filters).toBeFocused();
  await page.getByRole("button", { name: "Last 7 days" }).click();
  await filters.click();
  await expect(page.getByLabel("Outcome")).toHaveValue("");
  await page.getByLabel("Purpose").selectOption("meeting");
  await page.getByLabel("Outcome").selectOption("cancelled");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("button", { name: "Remove Meeting" })).toBeVisible();
  const card = page.getByRole("button", { name, exact: true });
  await expect(card).toBeVisible();
  if (phone) {
    await expect(first.locator(".visit-arrow")).toBeVisible();
    const bounds = await first.boundingBox();
    const nav = await page.getByRole("navigation", { name: "Workspace" }).boundingBox();
    expect(bounds!.y + bounds!.height).toBeLessThan(nav!.y);
    await page.touchscreen.tap(bounds!.x + bounds!.width - 22, bounds!.y + bounds!.height - 22);
  } else await card.click();
  await expect(page.getByRole("dialog", { name: "Visit details" })).toBeVisible();
  await expect(page.getByText("Staff note — Rescheduled")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(card).toBeFocused();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export 1 to CSV" }).click();
  expect(await (await download).failure()).toBeNull();
  await page.getByRole("button", { name: "Yesterday" }).click();
  await expect(page.getByRole("heading", { name: "No matching visits" })).toBeVisible();
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "true");
  await expect(first).toBeVisible();
});

test("a gate rescan or stale form reopens the active ticket and a revoked visit can request review once", async ({
  page,
  context,
  browser,
}, info) => {
  test.skip(
    !info.config.metadata.localPostgres,
    "Uses a disposable property for repeated arrivals",
  );
  test.setTimeout(45000);
  const owner = await browser.newPage();
  await login(owner, "owner");
  const { workspace } = await (await post(owner, "session")).json();
  const gate = "/g/" + workspace.code;
  const name = "Rescan " + Date.now();
  const second = await context.newPage();
  const stale = await context.newPage();
  const queue = async () =>
    (await (await post(owner, "queue")).json()).filter(
      (item: { name: string }) => item.name === name,
    );
  const change = async (op: string, data: object = {}) => {
    const rows = await queue();
    expect(rows).toHaveLength(1);
    expect((await post(owner, op, { ...rows[0], ...data })).ok()).toBe(true);
  };
  for (const tab of [page, stale]) {
    await tab.goto(gate);
    await tab.getByLabel("Full name").fill(name);
    await tab.getByLabel("Company").fill("Oak Freight");
    await tab.getByLabel(/Vehicle/).fill("TX 144");
  }
  await page.getByRole("button", { name: "Request entry" }).click();
  await expect(page.getByRole("heading", { name: "Waiting" })).toBeVisible();
  const original = (await queue())[0];
  async function scan(status: string, reference: string) {
    await second.goto(gate);
    await expect(second).toHaveURL(/\/visit$/);
    await expect(second.getByRole("heading", { name: status, exact: true })).toBeVisible();
    await expect(second.locator(".reference")).toHaveText("Ref. " + reference);
  }
  await scan("Waiting", original.reference);
  await change("approve", { instruction: "Bay 12" });
  await scan("Approved", original.reference);
  await change("revoke", { note: "Staff-only reason" });
  await scan("Approval withdrawn", original.reference);
  await page.reload();
  const again = (tab: Page) => tab.getByRole("button", { name: "Request entry again" });
  await expect(again(page)).toBeVisible();
  await expect(page.getByText("Bay 12")).toHaveCount(0);
  await expect(page.getByText("Staff-only reason")).toHaveCount(0);
  await Promise.all([again(page).click(), again(second).click()]);
  for (const tab of [page, second]) {
    await expect(tab.getByRole("heading", { name: "Waiting" })).toBeVisible({ timeout: 10000 });
    await expect(again(tab)).toHaveCount(0);
  }
  const rows = await queue();
  expect(rows).toHaveLength(1);
  const next = rows[0];
  expect(next).toMatchObject({
    name,
    company: "Oak Freight",
    vehicle: "TX 144",
    status: "waiting",
    instruction: null,
    approved_at: null,
    entered_at: null,
  });
  expect(next.reference).not.toEqual(original.reference);
  await change("approve", { instruction: "Bay 13" });
  await change("enter");
  await scan("On site", next.reference);
  await stale.getByRole("button", { name: "Request entry" }).click();
  await expect(stale.getByRole("heading", { name: "On site" })).toBeVisible();
  await page.reload();
  for (const tab of [page, second, stale])
    await expect(tab.locator(".reference")).toHaveText("Ref. " + next.reference);
  expect(await queue()).toHaveLength(1);
  await change("checkout");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Checked out" })).toBeVisible();
  await expect(again(page)).toHaveCount(0);
  await second.goto(gate);
  await expect(second.getByLabel("Full name")).toHaveValue("");
  await owner.close();
});
