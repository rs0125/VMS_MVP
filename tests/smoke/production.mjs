// Exercise the production bundle without a listening socket or a Supabase project.
// Only the external HTTP transport and auth identities are substituted.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Socket } from "node:net";
import { setTimeout as pause } from "node:timers/promises";
import { JSDOM, ResourceLoader, VirtualConsole } from "jsdom";
import nextMocks from "next/dist/server/lib/mock-request.js";
import { database, depot, users } from "../integration/database.ts";

const site = "http://localhost:3000";
const endpoint = "https://offline.invalid";
Object.assign(process.env, {
  NODE_ENV: "production",
  NEXT_PUBLIC_SITE_ORIGIN: site,
  SUPABASE_URL: endpoint,
  SUPABASE_ANON_KEY: "sb_publishable_test",
  SUPABASE_SERVICE_ROLE_KEY: "test_service",
});
const backend = await database();
const { db, call } = backend;
const errors = [];
const windows = [];
const identities = new Map([
  ["Bearer test_service", "public"],
  ["Bearer owner", 0],
  ["Bearer manager", 1],
  ["Bearer guard", 2],
]);

// Only simulate the external mail and token provider. Exercise the built
// callback, HTTP-only cookies, redirects and account RPCs end to end in Next.
let confirmation;
async function authRequest(req, url) {
  const data = await req.json();
  assert.equal(req.headers.get("apikey"), "sb_publishable_test");
  assert.equal(req.method, "POST");
  function tokens(index) {
    const access_token = users[index].email.split("@")[0];
    return Response.json({
      access_token,
      refresh_token: "refresh-" + access_token,
      expires_in: 3600,
      user: { email_confirmed_at: "2026-01-02T00:00:00Z" },
    });
  }
  if (url.pathname === "/auth/v1/signup") {
    assert.equal(data.email, users[0].email);
    confirmation = new URL(url.searchParams.get("redirect_to"));
    assert.equal(confirmation.origin, site);
    assert.equal(confirmation.pathname, "/auth/callback");
    assert.equal(confirmation.searchParams.get("next"), "/setup");
    confirmation.searchParams.set("type", "email");
    confirmation.searchParams.set("token_hash", "fixture-hash");
    return Response.json({});
  }
  if (url.pathname === "/auth/v1/verify") {
    assert.deepEqual(data, { type: "email", token_hash: "fixture-hash" });
    await db.query("update auth.users set email_confirmed_at=now() where id=$1", [users[0].id]);
    return tokens(0);
  }
  assert.equal(url.pathname, "/auth/v1/token");
  if (url.searchParams.get("grant_type") === "refresh_token") {
    assert.equal(data.refresh_token, "refresh-owner");
    return tokens(0);
  }
  assert.equal(url.searchParams.get("grant_type"), "password");
  const index = users.findIndex((user) => user.email === data.email);
  assert.ok(index === 1 || index === 2);
  return tokens(index);
}

globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  const url = new URL(req.url);
  assert.equal(url.origin, endpoint);
  if (url.pathname.startsWith("/auth/v1/")) return authRequest(req, url);
  const { op, d } = await req.json();
  const identity = identities.get(req.headers.get("authorization"));
  assert.notEqual(identity, undefined);
  const group = url.pathname.split("vms_mvp_")[1];
  assert.ok(["account", "visits", "public", "history", "passes"].includes(group));
  return Response.json(await call(identity, group, op, d));
};
const { default: next } = await import("next");
const server = next({ dev: false, hostname: "localhost", port: 3000 });
async function dispatch(url, cookie = "", method = "GET", body = "") {
  const chunks = [];
  const headers = { host: "localhost:3000", cookie };
  const post = method === "POST";
  if (post)
    Object.assign(headers, {
      origin: site,
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body)),
    });
  const { req, res } = nextMocks.createRequestResponseMocks({
    url,
    method,
    headers,
    socket: new Socket(),
    resWriter(chunk) {
      chunks.push(Buffer.from(chunk));
      return true;
    },
  });
  Object.defineProperty(res, "req", { value: req, writable: true });
  if (post) {
    req.push(Buffer.from(body));
    req.push(null);
  }
  await server.getRequestHandler()(req, res);
  assert.equal(res.statusCode, 200, "Failed " + url.split("/")[1]);
  if (!["/", "/privacy", "/terms", "/manifest.webmanifest", "/robots.txt"].includes(url)) {
    assert.match(res.getHeader("cache-control"), /no-store/);
    assert.match(res.getHeader("x-robots-tag"), /noindex/);
  }
  return { headers: res.getHeaders(), body: Buffer.concat(chunks).toString() };
}

async function post(op, fields, cookie = "") {
  const response = await dispatch("/api/" + op, cookie, "POST", JSON.stringify(fields));
  return {
    data: JSON.parse(response.body),
    cookies: [response.headers["set-cookie"]].flat().filter(Boolean),
  };
}
function sessionCookies({ cookies }) {
  assert.equal(cookies.length, 2);
  for (const cookie of cookies) {
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=lax/i);
    assert.match(cookie, /Path=\//i);
  }
  return cookies
    .map((cookie) => cookie.split(";")[0])
    .sort()
    .join("; ");
}

class Assets extends ResourceLoader {
  fetch(url) {
    const target = new URL(url);
    if (target.origin !== site || !target.pathname.startsWith("/_next/static/")) return null;
    return readFile(".next" + target.pathname.slice("/_next".length));
  }
}
async function until(check, label) {
  const deadline = Date.now() + 8000;
  while (!check()) {
    if (errors.length) throw errors[0];
    assert.ok(Date.now() < deadline, "Timed out waiting for " + label);
    await pause(25);
  }
}
async function screen(path, cookie = "") {
  const { body } = await dispatch(path, cookie);
  const consoleCapture = new VirtualConsole();
  for (const event of ["jsdomError", "error"])
    consoleCapture.on(event, (error) => errors.push(error));
  const dom = new JSDOM(body, {
    url: site + path,
    virtualConsole: consoleCapture,
    runScripts: "dangerously",
    resources: new Assets(),
    pretendToBeVisual: true,
    beforeParse(window) {
      class Observer {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
      Object.assign(window.HTMLDialogElement.prototype, {
        showModal() {
          this.open = true;
        },
        close() {
          this.open = false;
        },
      });
      Object.assign(window, {
        TextEncoder,
        TextDecoder,
        ReadableStream,
        WritableStream,
        TransformStream,
        Response,
        Request,
        Headers,
        structuredClone,
        ResizeObserver: Observer,
        IntersectionObserver: Observer,
        scrollTo() {},
        matchMedia: () => ({ matches: false, addListener() {}, removeListener() {} }),
        confirm: () => true,
        async fetch(input, init = {}) {
          const target = new URL(input, site);
          assert.equal(target.origin, site);
          // Exercise polling and updates on window focus. Socket behavior has a separate test.
          if (target.pathname === "/api/realtime")
            return Response.json({ error: "offline" }, { status: 503 });
          const result = await dispatch(
            target.pathname + target.search,
            cookie,
            init.method,
            init.body,
          );
          return new Response(result.body, { status: 200, headers: result.headers });
        },
      });
      Object.assign(window.performance, {
        mark() {},
        measure() {},
        clearMarks() {},
        getEntriesByType: () => [],
      });
    },
  });
  windows.push(dom.window);
  const doc = dom.window.document;
  function find(label) {
    return [...doc.querySelectorAll("main button")].find((b) => b.textContent.trim() === label);
  }
  return {
    find,
    focus: () => dom.window.dispatchEvent(new dom.window.Event("focus")),
    see: (label) => until(() => doc.querySelector("main")?.textContent.includes(label), label),
    fill(label, value) {
      const input = [...doc.querySelectorAll("label")]
        .find((element) => element.textContent.startsWith(label))
        ?.querySelector("input");
      assert.ok(input, "Expected an input for " + label);
      // Use the native setter so React observes the change on the input event.
      const setter = Object.getOwnPropertyDescriptor(
        dom.window.HTMLInputElement.prototype,
        "value",
      ).set;
      setter.call(input, value);
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    },
    async click(label) {
      await until(() => find(label) && !find(label).disabled, label);
      find(label).click();
    },
  };
}
async function run() {
  await server.prepare();
  await db.query("update auth.users set email_confirmed_at=null where id=$1", [users[0].id]);
  const signup = await post("signup", {
    email: users[0].email,
    password: "fixture-password",
    next: "/setup",
  });
  assert.deepEqual(signup.data, { sent: true });
  assert.deepEqual(signup.cookies, []);
  const callback = await dispatch(confirmation.pathname + confirmation.search);
  assert.match(callback.body, /Continue verification/);
  const verified = await post("verify", {
    type: confirmation.searchParams.get("type"),
    hash: confirmation.searchParams.get("token_hash"),
    next: confirmation.searchParams.get("next"),
  });
  assert.equal(verified.data.next, "/setup");
  const owner = sessionCookies(verified);
  const { workspace } = (await post("setup", depot, owner)).data;
  const renewed = await post(
    "session",
    {},
    owner.split("; ").find((value) => value.startsWith("gr-refresh=")),
  );
  assert.equal(renewed.data.workspace.id, workspace.id);
  assert.equal(sessionCookies(renewed), owner);
  const staff = {};
  for (const [role, index] of [
    ["manager", 1],
    ["guard", 2],
  ]) {
    const email = users[index].email;
    const { data: invite } = await post("invite", { email, role }, owner);
    const next = "/join/" + invite.token;
    const login = await post("login", { email, password: "fixture-password", next });
    assert.equal(login.data.next, next);
    staff[role] = sessionCookies(login);
    assert.equal((await post("session", {}, staff[role])).data.workspace, null);
    assert.equal((await post("accept", invite, staff[role])).data.role, role);
  }
  const paths = [
    "/",
    "/signup",
    "/login",
    "/forgot-password",
    "/reset-password",
    "/app",
    "/app/history",
    "/app/vendors",
    "/app/settings",
    "/setup",
    "/join/" + "a".repeat(64),
    "/g/invalid",
    "/visit",
    "/visit/status",
    "/auth/callback",
    "/manifest.webmanifest",
    "/privacy",
    "/terms",
    "/robots.txt",
  ];
  for (const path of paths) await dispatch(path);
  const preview = await dispatch("/g/" + workspace.code);
  assert.match(preview.body, /Example yard/);
  assert.deepEqual(await call(2, "visits", "queue"), []);
  const arrival = JSON.stringify({
    company: "Demo",
    vehicle: "42",
    name: "Casey",
    purpose: "delivery",
    reason: "",
    code: workspace.code,
    key: crypto.randomUUID(),
    secret: "d".repeat(64),
  });
  // Discard the first response, including its cookie, like a lost connection.
  await dispatch("/visit/arrive", "", "POST", arrival);
  const result = await dispatch("/visit/arrive", "", "POST", arrival);
  const receipt = [result.headers["set-cookie"]].flat()[0].split(";")[0];
  const visitor = await screen("/visit", receipt);
  const manager = await screen("/app", staff.manager);
  const guard = await screen("/app", staff.guard);
  await visitor.see("Wait outside");
  await guard.see("Casey");
  await guard.see("Waiting 1");
  assert.ok(!guard.find("Approve"));
  await manager.click("Approve");
  await manager.see("Visitor instructions");
  manager.fill("Visitor instructions", "Proceed to Bay 3");
  await manager.click("Approve visit");
  await manager.see("Approved 1");
  await visitor.click("Refresh");
  await visitor.see("Proceed to Bay 3");
  guard.focus();
  await guard.click("Approved 1");
  await guard.click("Record entry");
  await guard.click("Confirm entry");
  await guard.click("On site 1");
  await guard.click("Check out");
  await guard.click("Confirm checkout");
  await guard.see("On site 0");
  await visitor.click("Refresh");
  await visitor.see("Visit complete");
  const history = await screen("/app/history", staff.manager);
  await history.click("Casey");
  await history.see("Proceed to Bay 3");
  await history.see("checkout");
  const { data: pass } = await post(
    "issue_pass",
    {
      name: "Devon",
      company: "Demo Service",
      starts: "2020-01-01",
      ends: "2100-12-31",
    },
    staff.manager,
  );
  for (let i = 0; i < 2; i++) {
    await guard.click("Check vendor pass");
    await guard.click("Scan QR with camera");
    await guard.see("Camera scanning unavailable");
    guard.fill("Pass code", pass.code);
    await guard.click("Find pass");
    await guard.see("Devon · Demo Service");
    await guard.click("Confirm match and create approved visit");
    await guard.see("Approved 1");
    await guard.see("On site 0");
    if (i === 0) {
      await guard.click("Record entry");
      await guard.click("Confirm entry");
      await guard.click("On site 1");
      await guard.click("Check out");
      await guard.click("Confirm checkout");
      await guard.see("On site 0");
    } else {
      await post("revoke_pass", { id: pass.id }, staff.manager);
      guard.focus();
      await guard.see("Approved 0");
    }
  }
  assert.deepEqual((await post("queue", {}, staff.guard)).data, []);
  await guard.click("Manual arrival");
  await guard.see("Full name");
  guard.fill("Full name", "Riley");
  guard.fill("Company", "Demo");
  guard.fill("Vehicle plate", "TX 9");
  await guard.click("Register arrival");
  await guard.see("Riley");
  await guard.see("Waiting 1");
  await guard.click("Cancel visit");
  await guard.see("Staff-only reason");
  guard.fill("Staff-only reason", "Duplicate request");
  await guard.click("Confirm cancellation");
  await guard.see("Waiting 0");
  const completed = (await post("history", {}, staff.manager)).data.rows;
  assert.equal(completed.filter((row) => row.pass_id === pass.id).length, 2);
  assert.ok(
    completed.some(
      (row) => row.name === "Riley" && row.source === "staff" && row.status === "cancelled",
    ),
  );
  assert.equal(errors.length, 0, String(errors[0]));
  console.log(
    "Production routes, private headers, verification, session renewal, setup, invites, gate preview, retry, approval, entry, checkout, history, vendor passes and manual arrivals passed.",
  );
}
// Next registers an uncaught-exception handler. Explicitly fail the CI step
// even when that handler would otherwise consume an assertion failure.
await run()
  .finally(async () => {
    windows.forEach((w) => w.close());
    await db.close();
    await server.close();
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
