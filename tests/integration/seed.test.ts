import { it, expect, vi } from "vitest";
import { database, users } from "./database";

it("provisions local staff and synthetic visits with the real setup and visit functions", async () => {
  const { db, call } = await database();
  const url = "http://127.0.0.1:54321";
  vi.stubEnv("SUPABASE_URL", url);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "local-admin");
  vi.stubEnv("SUPABASE_ANON_KEY", "local-anon");
  const identities = new Set<string>();
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    await db.exec("update auth.users set email=replace(email,'example.com','example.test')");
    vi.stubGlobal("fetch", async (path: string, options: RequestInit) => {
      expect(path.startsWith(url + "/")).toBe(true);
      const { email, op, d } = JSON.parse(String(options.body));
      const headers = new Headers(options.headers);
      if (path.endsWith("/auth/v1/admin/users")) {
        expect(headers.get("apikey")).toBe("local-admin");
        identities.add(email);
        return Response.json({});
      }
      if (path.includes("/auth/v1/token?")) {
        if (!identities.has(email)) return Response.json({}, { status: 400 });
        const index = users.findIndex(
          (u) => u.email.replace("example.com", "example.test") === email,
        );
        return Response.json({ access_token: String(index) });
      }
      const index = Number(headers.get("authorization")?.slice(7));
      return Response.json(await call(index, path.split("/rpc/vms_mvp_")[1], op, d));
    });
    await import("../../supabase/seed.mjs");
    expect(identities.size).toBe(3);
    expect(await call(2, "visits", "queue")).toMatchObject([
      { status: "waiting" },
      { status: "approved" },
      { status: "on_site" },
    ]);
    expect(await call(1, "history", "history")).toMatchObject({
      total: 1,
      rows: [{ status: "checked_out" }],
    });
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    log.mockRestore();
    await db.close();
  }
}, 20000);
