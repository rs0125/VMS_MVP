import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { authenticate } from "@/server/auth";
import { rpc } from "@/server/supabase";
import { vercelOrigin } from "@/server/wag-config.mjs";
import type { Staff } from "@/domain/property";
import type { Visit } from "@/domain/visits";

const storage = vi.hoisted(() => ({ body: "", version: 0, cookie: "", conflict: false }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => ({ value: storage.cookie }),
    set: (_: string, value: string) => {
      storage.cookie = value;
    },
    delete: () => {
      storage.cookie = "";
    },
  }),
}));
vi.mock("@vercel/blob", () => {
  class BlobPreconditionFailedError extends Error {}
  return {
    BlobPreconditionFailedError,
    head: async () => ({ etag: String(storage.version) }),
    get: async (_path: string, options: { headers: Record<string, string> }) => {
      expect(options.headers["Accept-Encoding"]).toBe("identity");
      return storage.body
        ? {
            stream: new Response(storage.body).body,
            statusCode: 200,
            blob: {
              etag: (storage.conflict ? "W/" : "") + storage.version,
              size: storage.body.length,
            },
          }
        : null;
    },
    put: async (file: string, body: string, options: { ifMatch?: string; access: string }) => {
      expect(file).toMatch(/^VMS_MVP\//);
      expect(options.access).toBe("private");
      expect(options.ifMatch).toBe(storage.version ? String(storage.version) : undefined);
      if (storage.conflict) {
        storage.conflict = false;
        storage.version++;
        throw new BlobPreconditionFailedError();
      }
      storage.body = body;
      storage.version++;
    },
  };
});
const key = "a".repeat(64);
async function login(role: string) {
  const email = role + "@example.test";
  const password = createHmac("sha256", key)
    .update("password:" + email)
    .digest("base64url")
    .slice(0, 20);
  await authenticate("login", { email, password });
  return rpc<Staff>("account", "session", {});
}
beforeEach(() => {
  vi.stubEnv("VMS_DEMO_ONLY", "1");
  vi.stubEnv("VMS_SHOWCASE_SECRET", key);
  vi.stubEnv("VMS_DATABASE_URL", undefined);
  vi.stubEnv("SUPABASE_URL", undefined);
  storage.body = "";
  storage.version = 0;
  storage.cookie = "";
});
afterEach(() => vi.unstubAllEnvs());
it("keeps demo secrets out of preview and refuses live credentials", () => {
  const base = {
    VMS_DEMO_ONLY: "1",
    VMS_SHOWCASE_SECRET: key,
    BLOB_STORE_ID: "store",
    NEXT_PUBLIC_SITE_ORIGIN: "https://demo.example.com",
    VERCEL_ENV: "production",
  };
  expect(vercelOrigin(base)).toBe(base.NEXT_PUBLIC_SITE_ORIGIN);
  expect(() => vercelOrigin({ ...base, VERCEL_ENV: "preview" })).toThrow();
  expect(() => vercelOrigin({ ...base, VMS_DATABASE_URL: "private" })).toThrow();
  expect(() => vercelOrigin({ ...base, VMS_DEMO_ONLY: "" })).toThrow();
});
it("uses signed demo sessions and the private shift for a complete visit across roles", async () => {
  await expect(
    authenticate("login", { email: "owner@example.test", password: "Local-fixture-123!" }),
  ).rejects.toMatchObject({ status: 401 });
  await expect(rpc("account", "session", {})).rejects.toMatchObject({ status: 401 });
  const owner = await login("owner");
  expect(owner.role).toBe("owner");
  const code = owner.workspace.code;
  const queue = await rpc<Visit[]>("visits", "queue", {});
  expect(queue).toHaveLength(3);
  expect(queue).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: "Ravi Kumar", vehicle: "KA 03 MN 4821" }),
      expect.objectContaining({ name: "Neha Rao", vehicle: "MH 12 KL 7356" }),
      expect.objectContaining({ name: "Arjun Nair", vehicle: "TN 09 BX 6147" }),
    ]),
  );
  expect(storage.version).toBe(1);
  storage.cookie = storage.cookie.replace("owner", "manager");
  await expect(rpc("account", "session", {})).rejects.toMatchObject({ status: 401 });
  const receipt = "3".repeat(64);
  storage.conflict = true;
  const { reference } = await rpc<{ reference: string }>("public", "arrive", {
    receipt,
    code,
    key: crypto.randomUUID(),
    name: "Example guest",
    company: "",
    vehicle: "",
    client: "test",
    purpose: "meeting",
    reason: "Meeting",
  });
  const active = async () =>
    (await rpc<Visit[]>("visits", "queue", {})).find((v) => v.reference === reference)!;
  const guard = await login("guard");
  expect(guard.role).toBe("guard");
  expect(guard.workspace.code).toBeNull();
  const first = await active();
  await expect(rpc("visits", "approve", first)).rejects.toMatchObject({ status: 403 });
  await login("manager");
  await rpc("visits", "approve", first);
  await expect(rpc("visits", "approve", first)).rejects.toMatchObject({ status: 409 });
  await login("guard");
  await rpc("visits", "enter", await active());
  await rpc("visits", "checkout", await active());
  await authenticate("logout", {});
  await expect(rpc("visits", "queue", {})).rejects.toMatchObject({ status: 401 });
  expect(await rpc("public", "status", { receipt })).toMatchObject({ status: "checked_out" });
  await login("owner");
  expect(await rpc("account", "team", {})).toMatchObject({
    members: expect.arrayContaining([expect.objectContaining({ role: "guard" })]),
  });
  expect(await rpc("history", "history", {})).toMatchObject({ total: 2 });
}, 30000);
