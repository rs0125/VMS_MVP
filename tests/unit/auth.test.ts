import { afterEach, expect, it, vi } from "vitest";
import { authenticate } from "@/server/auth";
import { requireJson } from "@/server/supabase";
import { origin } from "@/domain/config";
const set = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({ set, get: () => ({ value: "token" }), delete: vi.fn() }),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
function mockAuth(data: object) {
  vi.stubEnv("SUPABASE_URL", "https://project.example.com");
  vi.stubEnv("SUPABASE_ANON_KEY", "sb_publishable_example");
  const fetcher = vi.fn().mockResolvedValue(Response.json(data));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
it("sets a server-managed verified session and ignores external return URLs", async () => {
  mockAuth({
    access_token: "access",
    refresh_token: "refresh",
    expires_in: 3600,
    user: { email_confirmed_at: "today" },
  });
  expect(
    await authenticate("login", { email: "me@example.com", password: "test", next: "//evil.com" }),
  ).toEqual({ next: "/app" });
  expect(set).toHaveBeenCalledWith(
    "gr-access",
    "access",
    expect.objectContaining({ httpOnly: true, maxAge: 3540 }),
  );
});
it("preserves an invitation through signup", async () => {
  const fetcher = mockAuth({});
  const next = "/join/" + "a".repeat(64);
  await authenticate("signup", { email: "me@example.com", password: "example pass", next });
  const redirect = new URL(fetcher.mock.calls[0][0]).searchParams.get("redirect_to")!;
  expect(new URL(redirect).searchParams.get("next")).toBe(next);
});
it("rejects cross-origin writes", () => {
  expect(() =>
    requireJson(
      new Request(origin, {
        headers: { origin: "https://bad.example", "content-type": "application/json" },
      }),
    ),
  ).toThrow();
});

it("preserves the invitation through recovery, reset and sign-out", async () => {
  const next = "/join/" + "b".repeat(64);
  const fetcher = mockAuth({ access_token: "a", refresh_token: "r", expires_in: 3600 });
  expect(await authenticate("verify", { type: "recovery", hash: "valid", next })).toEqual({
    next: "/reset-password?next=" + encodeURIComponent(next),
  });
  fetcher.mockResolvedValueOnce(Response.json({}));
  expect(await authenticate("reset", { password: "password123", next })).toEqual({ next });
  expect(await authenticate("logout", { next })).toEqual({
    next: "/login?next=" + encodeURIComponent(next),
  });
});
it("keeps a temporary authentication outage distinct from an expired link", async () => {
  const fetcher = mockAuth({});
  fetcher.mockResolvedValueOnce(Response.json({}, { status: 503 }));
  await expect(authenticate("verify", { hash: "hash", type: "recovery" })).rejects.toMatchObject({
    status: 503,
  });
  expect(set).not.toHaveBeenCalled();
});
it("rejects unverified sign-ins before setting cookies", async () => {
  mockAuth({ user: { email_confirmed_at: null } });
  await expect(
    authenticate("login", { email: "owner@example.test", password: "fixture" }),
  ).rejects.toThrow(/verify/i);
  expect(set).not.toHaveBeenCalled();
});
it("requires a complete session before accepting a verification response", async () => {
  mockAuth({ access_token: "incomplete" });
  await expect(authenticate("verify", { type: "email", hash: "test" })).rejects.toMatchObject({
    status: 503,
  });
  expect(set).not.toHaveBeenCalled();
});
it("refuses a privileged key in browser-facing Realtime configuration", async () => {
  const { connection } = await import("@/server/supabase");
  mockAuth({});
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_publishable_same");
  for (const key of [
    "sb_publishable_same",
    "sb_secret_example",
    "test." + Buffer.from('{"role":"service_role"}').toString("base64url") + ".test",
  ]) {
    vi.stubEnv("SUPABASE_ANON_KEY", key);
    expect(() => connection()).toThrow(/configur/i);
  }
});
it("accepts local origins and refuses insecure remote project URLs and path prefixes", async () => {
  const { connection } = await import("@/server/supabase");
  mockAuth({});
  vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321/");
  expect(connection().url).toBe("http://127.0.0.1:54321");
  for (const url of [
    "http://remote.example",
    "https://remote.example/private",
    "https://remote.example?key=test",
  ]) {
    vi.stubEnv("SUPABASE_URL", url);
    expect(() => connection()).toThrow(/configur/i);
  }
});
