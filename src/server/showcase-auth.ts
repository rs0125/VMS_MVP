import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { origin, returnPath } from "@/domain/config";
import { showcase } from "./wag-config.mjs";

export const accounts = ["owner", "manager", "guard"].map((role, index) => ({
  id: "00000000-0000-4000-8000-00000000000" + index,
  email: role + "@example.test",
  role,
}));

const lifetime = 8 * 60 * 60;
function sign(value: string) {
  const key = process.env.VMS_SHOWCASE_SECRET;
  if (!showcase() || !key || !/^[a-f0-9]{64}$/.test(key)) throw Error("Missing demo secret");
  return createHmac("sha256", key).update(value).digest("base64url");
}
function same(expected: string, actual: unknown) {
  if (typeof actual !== "string") return false;
  const input = Buffer.from(actual);
  return input.length === expected.length && timingSafeEqual(input, Buffer.from(expected));
}

export async function demoAuth(op: string, d: Record<string, unknown>) {
  const jar = await cookies();
  if (op === "logout") {
    jar.delete("gr-demo");
    return { next: "/login" };
  }
  const user = accounts.find((account) => account.email === String(d.email).trim().toLowerCase());
  if (op !== "login" || !user || !same(sign("password:" + user.email).slice(0, 20), d.password))
    return null;
  const payload = user.role + "." + (Date.now() + lifetime * 1000);
  jar.set("gr-demo", payload + "." + sign("session:" + payload), {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    path: "/",
    maxAge: lifetime,
  });
  return { next: returnPath(d.next) };
}

export async function demoIdentity() {
  const value = (await cookies()).get("gr-demo")?.value;
  if (!value) return;
  const fields = value.split(".");
  const [role, expiry, signature] = fields;
  if (
    fields.length !== 3 ||
    !(Number(expiry) > Date.now()) ||
    !same(sign("session:" + role + "." + expiry), signature)
  )
    return;
  return accounts.find((account) => account.role === role);
}
