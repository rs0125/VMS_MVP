import { cookies } from "next/headers";
import { z } from "zod";
import { returnPath, origin } from "@/domain/config";
import { ApiError, accessToken, auth, saveSession } from "./supabase";
import { demoAuth } from "./showcase-auth";
import { showcase } from "./wag-config.mjs";

export async function authenticate(op: string, d: Record<string, unknown>) {
  if (showcase()) {
    const result = await demoAuth(op, d);
    if (!result) throw new ApiError("Use a valid demo staff account.", 401);
    return result;
  }
  const next = returnPath(d.next);
  const suffix = next === "/app" ? "" : "?next=" + encodeURIComponent(next);
  const callback = origin + "/auth/callback?next=" + encodeURIComponent(next);
  const redirect = "?redirect_to=" + encodeURIComponent(callback);
  if (op === "logout") {
    const jar = await cookies();
    try {
      await auth("logout?scope=local", {}, await accessToken());
    } catch {
      /* Always clear this device. */
    }
    jar.delete("gr-access");
    jar.delete("gr-refresh");
    return { next: "/login" + suffix };
  }
  if (op === "verify") {
    if (typeof d.hash !== "string" || !["email", "signup", "recovery"].includes(String(d.type)))
      throw new ApiError("Invalid verification link.");
    await saveSession(await auth("verify", { type: d.type, token_hash: d.hash }));
    return { next: d.type === "recovery" ? "/reset-password" + suffix : next };
  }
  if (op === "reset") {
    await auth(
      "user",
      { password: z.string().min(8).max(128).parse(d.password) },
      await accessToken(),
      "PUT",
    );
    return { next };
  }
  const email = z.email().parse(String(d.email).trim());
  if (op === "forgot" || op === "resend") {
    await auth(op === "forgot" ? "recover" + redirect : "resend" + redirect, {
      email,
      ...(op === "resend" ? { type: "signup" } : {}),
    });
    return { sent: true };
  }
  const password = z
    .string()
    .min(op === "signup" ? 8 : 1)
    .max(128)
    .parse(d.password);
  if (op === "signup") {
    await auth("signup" + redirect, { email, password });
    return { sent: true };
  }
  const session = await auth("token?grant_type=password", { email, password });
  if (!session.user?.email_confirmed_at) throw new ApiError("Please verify your email.");
  await saveSession(session);
  return { next };
}
