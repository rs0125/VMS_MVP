import { afterAll, beforeEach, beforeAll, expect, it, vi } from "vitest";
import { database, depot } from "./database";
import { POST } from "@/app/api/[op]/route";
import { POST as visitorPost } from "@/app/visit/[op]/route";
import { GET } from "@/app/visit/status/route";
import { origin } from "@/domain/config";
import type { Visit } from "@/domain/visits";

type Cookie = { value: string; options: Record<string, unknown> };
let jar = new Map<string, Cookie>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => jar.get(name),
    set: (name: string, value: string, options: Cookie["options"]) =>
      jar.set(name, { value, options }),
    delete: (name: string) => jar.delete(name),
  }),
}));
let backend: Awaited<ReturnType<typeof database>>;
beforeAll(async () => {
  backend = await database();
  vi.stubEnv("SUPABASE_URL", "https://supabase.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
  vi.stubEnv(
    "SUPABASE_ANON_KEY",
    "fixture." + Buffer.from('{"role":"anon"}').toString("base64url") + ".fixture",
  );
  // Substitute only the HTTP transport and JWT lookup. Execute real RPCs with their grants.
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const { op, d } = JSON.parse(String(init.body));
    const headers = new Headers(init.headers);
    const group = url.split("/rpc/vms_mvp_")[1];
    const service = headers.get("apikey") === "service";
    if (service !== (group === "public")) throw Error("Wrong database role");
    const token = headers.get("authorization");
    const user = service ? "public" : token === "Bearer owner" ? 0 : "anon";
    try {
      return Response.json(await backend.call(user, group, op, d));
    } catch (e) {
      return Response.json({ message: (e as Error).message }, { status: 400 });
    }
  });
});
beforeEach(async () => {
  await backend.db.exec('truncate vms_mvp."VMS_MVP_workspaces" cascade');
});
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await backend.db.close();
});
const post = (op: string, d: object = {}) => {
  const visitor = ["resume", "arrive", "resubmit"].includes(op);
  const handler = visitor ? visitorPost : POST;
  return handler(
    new Request(origin + (visitor ? "/visit/" : "/api/") + op, {
      method: "POST",
      headers: { origin, "Content-Type": "application/json", "x-real-ip": "127.0.0.1" },
      body: JSON.stringify(d),
    }),
    { params: Promise.resolve({ op }) },
  );
};
const owner = () => new Map([["gr-access", { value: "owner", options: {} }]]);
it("carries a delivery through the server handlers and restores only its own receipt", async () => {
  jar = owner();
  const { workspace } = await (await post("setup", depot)).json();
  const data = {
    name: "  Ash  ",
    company: "Example",
    reason: "",
    vehicle: "TX 12",
    purpose: "delivery",
    code: workspace.code,
    key: crypto.randomUUID(),
    secret: "f".repeat(64),
    role: "owner",
    status: "on_site",
  };
  jar = new Map();
  expect((await post("queue")).status).toBe(401);
  expect((await post("arrive", { ...data, company: " " })).status).toBe(400);
  const response = await post("arrive", data);
  expect(response.status).toBe(200);
  const first = await response.json();
  expect(jar.get("gr-receipt")).toMatchObject({
    value: data.secret,
    options: { httpOnly: true, sameSite: "lax", path: "/visit" },
  });
  const visitor = jar;
  jar = new Map();
  expect(await (await GET()).json()).toBeNull();
  expect((await post("arrive", { ...data, secret: "0".repeat(64) })).status).toBe(400);
  expect(jar.has("gr-receipt")).toBe(false);
  expect(await (await post("arrive", data)).json()).toEqual(first);
  jar = owner();
  const rows = (await (await post("queue")).json()) as Visit[];
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ status: "waiting", name: "Ash", reference: first.reference });
  expect((await post("approve", { ...rows[0], instruction: "Bay 7", note: "internal" })).ok).toBe(
    true,
  );
  expect((await post("decline", rows[0])).status).toBe(409);
  jar = visitor;
  const status = await GET();
  expect(status.headers.get("cache-control")).toContain("no-store");
  expect(await status.json()).toEqual({
    reference: first.reference,
    instruction: "Bay 7",
    property: depot.name,
    status: "approved",
    withdrawn: false,
  });
  jar = owner();
  for (const op of ["enter", "checkout"]) {
    const [v] = await (await post("queue")).json();
    expect((await post(op, v)).ok).toBe(true);
  }
  expect((await post("export", { expectedTotal: 0 })).status).toBe(409);
  const csv = await post("export", { expectedTotal: 1 });
  expect(csv.headers.get("Content-Type")).toContain("text/csv");
  expect(await csv.text()).toContain(first.reference);
  jar = visitor;
  const closed = await (await GET()).json();
  expect(closed).toMatchObject({ status: "checked_out" });
  expect(closed).not.toHaveProperty("expires_at");
  const expiry = jar.get("gr-receipt")!.options.expires as Date;
  expect(expiry.getTime() - Date.now()).toBeGreaterThan(890000);
  expect(expiry.getTime() - Date.now()).toBeLessThanOrEqual(900000);
  await backend.db.exec(
    "update vms_mvp.\"VMS_MVP_visits\" set closed_at=now()-interval '16 minutes'",
  );
  expect(await (await GET()).json()).toBeNull();
  expect(jar.get("gr-receipt")?.options.maxAge).toBe(0);
});
it("returns retry guidance from the shared client limit", async () => {
  jar = owner();
  const { workspace } = await (await post("setup", depot)).json();
  const d = {
    name: "Kim",
    company: "",
    vehicle: "",
    purpose: "meeting",
    reason: "Meet Jo",
    key: crypto.randomUUID(),
    secret: "2".repeat(64),
    code: workspace.code,
  };
  // Keep this limit test independent of the clock minute and other fixtures.
  await backend.db.query(
    "insert into vms_mvp.\"VMS_MVP_rate_limits\"(workspace_id,bucket,minute,hits) select $1,'client:'||vms_mvp.digest('127.0.0.1'),date_trunc('minute',now()) + n*interval '1 minute',10 from generate_series(0,1) n on conflict(workspace_id,bucket,minute) do update set hits=10",
    [workspace.id],
  );
  const result = await post("arrive", d);
  expect(result.status).toBe(429);
  expect(result.headers.get("Retry-After")).toBe("60");
});
it("rejects non-text notes and invalid pass dates before a staff write", async () => {
  jar = owner();
  await post("setup", depot);
  await post("manual", {
    name: "Casey",
    purpose: "meeting",
    company: "",
    reason: "Review",
    vehicle: "",
    key: crypto.randomUUID(),
  });
  const [v] = await (await post("queue")).json();
  for (const note of [false, {}, ["cancel"], " \n "]) {
    expect((await post("correct", { id: v.id, note })).status).toBe(400);
    expect((await post("cancel", { ...v, note })).status).toBe(400);
  }
  const fields = {
    name: "  Casey   ",
    company: "Freight",
    starts: "2026-07-01",
    ends: "2026-07-15",
  };
  for (const ends of ["tomorrow", "infinity", "2026-06-01", "2026-02-30"])
    expect((await post("issue_pass", { ...fields, vehicle: "", ends })).status).toBe(400);
  const valid = await post("issue_pass", fields);
  expect(await valid.json()).toMatchObject({
    name: "Casey",
    vehicle: "",
    issuer: "owner@example.com",
  });
  expect(await (await post("events", v)).json()).toHaveLength(1);
});

it("uses the browser receipt for rescans and replacements and never accepts a supplied identity", async () => {
  jar = owner();
  const { workspace } = await (await post("setup", depot)).json();
  const code = workspace.code;
  const browser = new Map<string, Cookie>();
  jar = browser;
  const data = {
    name: "Kim",
    company: "",
    vehicle: "",
    purpose: "meeting",
    reason: "Meet Jo",
    key: crypto.randomUUID(),
    secret: "7".repeat(64),
    code,
  };
  const { reference } = await (await post("arrive", data)).json();
  const secret = "8".repeat(64);
  const retry = { reference, secret, previous: "forged", name: "Changed", status: "approved" };
  expect(await (await post("resume", { code })).json()).toEqual({ resume: true });
  expect(
    await (await post("arrive", { ...data, secret, key: crypto.randomUUID() })).json(),
  ).toEqual({ resume: true });
  expect(jar.get("gr-receipt")?.value).toBe(data.secret);
  expect((await post("resubmit", retry)).status).toBe(409);
  jar = owner();
  const current = async () => (await (await post("queue")).json())[0];
  await post("approve", { ...(await current()), instruction: "Bay 6" });
  await post("revoke", { ...(await current()), note: "Private note" });
  jar = new Map();
  expect(await (await post("resume", { code, previous: data.secret })).json()).toEqual({
    resume: false,
  });
  expect((await post("resubmit", retry)).status).toBe(410);
  jar = browser;
  const result = await post("resubmit", retry);
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toContain("no-store");
  const replacement = await result.json();
  expect(replacement.reference).not.toBe(reference);
  expect(jar.get("gr-receipt")).toMatchObject({
    value: secret,
    options: { httpOnly: true, path: "/visit" },
  });
  expect(await (await GET()).json()).toEqual({
    ...replacement,
    property: depot.name,
    status: "waiting",
    withdrawn: false,
    instruction: null,
  });
  expect((await post("resubmit", retry)).status).toBe(409);
  jar = owner();
  expect(await current()).toMatchObject({ name: "Kim", status: "waiting" });
});
