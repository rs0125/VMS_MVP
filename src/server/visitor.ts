import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { arrival, type Receipt } from "@/domain/visits";
import { ApiError, cookieOptions, rpc } from "./supabase";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const gateCode = z.string().regex(/^[a-f0-9]{32}$/);
export async function visitorAction(op: string, d: Record<string, unknown>, headers: Headers) {
  const jar = await cookies();
  const current = jar.get("gr-receipt")?.value;
  const previous = current ? hash(current) : undefined;
  if (op === "resume") {
    const code = gateCode.parse(d.code);
    return previous ? rpc("public", "resume", { code, previous }) : { resume: false };
  }
  if (op !== "arrive" && op !== "resubmit") throw new ApiError("Unknown action.", 404);
  if (op === "resubmit" && !current)
    throw new ApiError("This ticket has expired. Scan the gate QR again.", 410);
  const secret = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(d.secret);
  const client = headers.get("x-vercel-forwarded-for") ?? headers.get("x-real-ip") ?? "local";
  const fields =
    op === "resubmit"
      ? {
          reference: z
            .string()
            .regex(/^[A-F0-9]{8}$/)
            .parse(d.reference),
        }
      : { ...arrival.parse(d), key: z.uuid().parse(d.key), code: gateCode.parse(d.code) };
  const result = await rpc<{ resume: true } | { reference: string }>("public", op, {
    ...fields,
    previous,
    receipt: hash(secret),
    client: hash(client),
  });
  // A stale form can resume a different tab's ticket. Never replace its cookie.
  if ("reference" in result) {
    jar.set("gr-receipt", secret, { ...cookieOptions, path: "/visit", maxAge: 60 * 60 * 24 * 365 });
  }
  return result;
}
export async function receipt() {
  const jar = await cookies();
  const secret = jar.get("gr-receipt")?.value;
  if (!secret) return null;
  try {
    const { expires_at, ...value } = await rpc<Receipt & { expires_at?: string }>(
      "public",
      "status",
      { receipt: hash(secret) },
    );
    if (expires_at)
      jar.set("gr-receipt", secret, {
        ...cookieOptions,
        path: "/visit",
        expires: new Date(expires_at),
      });
    return value;
  } catch (error) {
    if (error instanceof ApiError && error.status === 410) {
      jar.set("gr-receipt", "", { ...cookieOptions, path: "/visit", maxAge: 0 });
      return null;
    }
    throw error;
  }
}
