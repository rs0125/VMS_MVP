import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/[op]/route";
import { GET } from "@/app/api/cron/retention/route";
import { origin } from "@/domain/config";
import { vercelOrigin } from "@/server/wag-config.mjs";
import { rpc } from "@/server/supabase";
import { execute } from "@/server/wag-operations";

const db = vi.hoisted(() => vi.fn());
vi.mock("@/server/wag", () => ({ database: () => db }));
vi.mock("@/server/wag-operations", () => ({ execute: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "staff-token" }) }),
}));
const production = {
  VERCEL_ENV: "production",
  VERCEL_PROJECT_PRODUCTION_URL: "gate.example.org",
  NEXT_PUBLIC_SUPPORT_EMAIL: "ops@example.org",
  SUPABASE_URL: "https://vmsauth.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_test",
  VMS_DATABASE_URL:
    "postgresql://vms_mvp_runtime.wag:test@aws-1-test.pooler.supabase.com:6543/postgres",
  CRON_SECRET: "a".repeat(64),
};
const identity = { id: "00000000-0000-4000-8000-000000000010", email: "owner@example.test" };
const fetcher = vi.fn();
beforeEach(() => {
  for (const [key, value] of Object.entries(production)) vi.stubEnv(key, value);
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("uses only verified staff identity even if the client submits a different one", async () => {
  fetcher.mockResolvedValue(Response.json({ ...identity, email_confirmed_at: "today" }));
  const body = { user_id: crypto.randomUUID(), role: "owner", email: "someone@example.test" };
  await rpc("account", "session", body);
  expect(fetcher).toHaveBeenCalledWith(
    production.SUPABASE_URL + "/auth/v1/user",
    expect.objectContaining({
      method: "GET",
      body: undefined,
      headers: expect.objectContaining({ Authorization: "Bearer staff-token" }),
    }),
  );
  expect(execute).toHaveBeenCalledWith(db, "account", "session", body, identity);
});
it("stops unauthorized and unconfirmed accounts before any database call", async () => {
  fetcher
    .mockResolvedValueOnce(Response.json({}, { status: 401 }))
    .mockResolvedValueOnce(Response.json(identity));
  await expect(rpc("visits", "queue", {})).rejects.toMatchObject({ status: 401 });
  await expect(rpc("visits", "queue", {})).rejects.toMatchObject({ status: 401 });
  expect(execute).not.toHaveBeenCalled();
});
it("uses only the visitor function for gate traffic and maps database errors safely", async () => {
  const call = vi.mocked(execute);
  call
    .mockRejectedValueOnce(Object.assign(new Error("limited"), { code: "P0001" }))
    .mockRejectedValueOnce(new Error("private database details"));
  await expect(rpc("public", "arrive", {})).rejects.toMatchObject({ status: 429 });
  await expect(rpc("public", "status", {})).rejects.toMatchObject({
    status: 503,
    message: "Gate service unavailable. Retry shortly.",
  });
  expect(call).toHaveBeenCalledWith(db, "public", "arrive", {}, undefined);
  expect(fetcher).not.toHaveBeenCalled();
});
it("returns only a polling signal to staff, never a database or Auth credential", async () => {
  fetcher.mockResolvedValue(Response.json({ ...identity, email_confirmed_at: "today" }));
  vi.mocked(execute).mockResolvedValue({ workspace: { channel_id: "example" } });
  const response = await POST(
    new Request(origin + "/api/realtime", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: "{}",
    }),
    { params: Promise.resolve({ op: "realtime" }) },
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toBeNull();
});
it("rejects unauthorized retention calls, including a missing secret", async () => {
  const get = (token: string) =>
    GET(
      new Request(origin + "/api/cron/retention", {
        headers: { Authorization: "Bearer " + token },
      }),
    );
  vi.stubEnv("CRON_SECRET", undefined);
  expect((await get("undefined")).status).toBe(401);
  vi.stubEnv("CRON_SECRET", production.CRON_SECRET);
  expect((await get("incorrect")).status).toBe(401);
  expect(db).not.toHaveBeenCalled();
  expect((await get(production.CRON_SECRET)).status).toBe(204);
  expect(db.mock.calls[0][0][0]).toBe("select vms_mvp.cleanup()");
});
it("resolves HTTPS domains by deployment, keeping the production login out of previews", () => {
  expect(vercelOrigin(production)).toBe("https://gate.example.org");
  expect(vercelOrigin({ VERCEL_ENV: "preview", VERCEL_URL: "test.vercel.app" })).toBe(
    "https://test.vercel.app",
  );
  for (const invalid of [
    { VERCEL_ENV: "preview", VERCEL_URL: "test.vercel.app" },
    { SUPABASE_URL: "https://wag.supabase.co" },
    { VMS_DATABASE_URL: production.VMS_DATABASE_URL.replace("vms_mvp_runtime", "postgres") },
    { NEXT_PUBLIC_SITE_ORIGIN: "http://localhost:3000" },
    { SUPABASE_ANON_KEY: "sb_secret_incorrect" },
    { CRON_SECRET: "" },
  ])
    expect(() => vercelOrigin({ ...production, ...invalid })).toThrow();
});

it("serves the hosted sample without credentials or retention writes", async () => {
  const demo = {
    VERCEL_ENV: "production",
    VERCEL_PROJECT_PRODUCTION_URL: "demo.example.org",
    VMS_DEMO_ONLY: "1",
  };
  expect(vercelOrigin(demo)).toBe("https://demo.example.org");
  expect(() => vercelOrigin({ ...production, ...demo })).toThrow(/credentials/);
  vi.stubEnv("VMS_DEMO_ONLY", "1");
  await expect(rpc("account", "session", {})).rejects.toMatchObject({ status: 503 });
  const response = await GET(new Request(origin + "/api/cron/retention"));
  expect(response.status).toBe(204);
  expect(db).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});
