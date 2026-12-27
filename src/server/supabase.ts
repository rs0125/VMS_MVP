import { z } from "zod";
import { cookies } from "next/headers";
import { origin } from "@/domain/config";
import { checkAuthProject, runtimeDatabase, showcase } from "./wag-config.mjs";
import { demoIdentity } from "./showcase-auth";
import { database } from "./wag";
import { execute, type Group } from "./wag-operations";

const messages: Record<string, string> = {
  forbidden: "You no longer have permission to do that.",
  unverified: "Verify your email before signing in.",
  already_member: "You already belong to a property.",
  already_on_team: "That email already has access. Change the staff member’s role in Team.",
  history_changed: "The record count changed. Review the refreshed results and export again.",
  request_changed:
    "This request was already submitted with different details. Check with gate staff before starting another visit.",
  bad_invite: "Invitation expired, revoked or for a different email.",
  invalid: "Check your details and try again.",
  conflict: "This visit changed on another device. Check its current status before continuing.",
  invalid_gate: "Please speak to gate staff.",
  invalid_pass: "Pass unavailable. Check the code, dates and active visits.",
  missing_receipt: "No active receipt. Please speak to gate staff.",
  limited: "Too many requests. Wait one minute and retry.",
};
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};
export function failure(error: unknown) {
  const e =
    error instanceof ApiError
      ? error
      : new ApiError("Could not reach the service. Check your connection and retry.", 503);
  return Response.json(
    { error: e.message },
    {
      status: e.status,
      headers: { ...privateHeaders, ...(e.status === 429 ? { "Retry-After": "60" } : {}) },
    },
  );
}
function isOrigin(value: string) {
  const parsed = URL.parse(value);
  return (
    parsed?.origin === value &&
    (parsed.protocol === "https:" ||
      (parsed.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)))
  );
}

// This only checks server configuration before exposing an API key to Realtime.
// Supabase authenticates the user and verifies tokens.
function isPublicKey(key: string) {
  if (key === process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")).role === "anon";
  } catch {
    return false;
  }
}
export function connection() {
  if (process.env.VMS_DEMO_ONLY === "1")
    throw new ApiError("Staff access is unavailable in the sample.", 503);
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_ANON_KEY;
  if (
    !url ||
    !isOrigin(url) ||
    !isOrigin(origin) ||
    !key ||
    !isPublicKey(key) ||
    (!process.env.NEXT_PUBLIC_SITE_ORIGIN && process.env.NODE_ENV === "production")
  )
    throw new ApiError("Supabase is not configured. See the project README.", 503);
  if (process.env.VMS_DATABASE_URL) {
    checkAuthProject(runtimeDatabase(process.env.VMS_DATABASE_URL), url);
  }
  return { url, key };
}
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: origin.startsWith("https://"),
  path: "/",
} as const;
export function requireJson(request: Request) {
  if (
    request.headers.get("origin") !== origin ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    throw new ApiError("Request origin or format is invalid.", 403);
}
export async function auth(path: string, body: object, access?: string, method = "POST") {
  const { url, key } = connection();
  const result = await fetch(url + "/auth/v1/" + path, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      apikey: key,
      "Content-Type": "application/json",
      ...(access ? { Authorization: "Bearer " + access } : {}),
    },
    body: method === "GET" ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (!result.ok) {
    const data = await result.json().catch(() => ({}));
    if (result.status >= 500)
      throw new ApiError("Account service unavailable. Retry shortly.", 503);
    if (result.status === 429) throw new ApiError(messages.limited, 429);
    if (data.error_code === "email_not_confirmed") throw new ApiError(messages.unverified);
    if (path === "verify")
      throw new ApiError("This link has expired or was already used. Request a new one.");
    if (method === "GET" || path.includes("refresh_token"))
      throw new ApiError("Sign in to continue.", 401);
    throw new ApiError(
      path.startsWith("token")
        ? "Check your email and password."
        : "Request failed. Check your details or request a new link.",
    );
  }
  const bodyText = await result.text();
  if (!bodyText) return {};
  try {
    return JSON.parse(bodyText);
  } catch {
    throw new ApiError("Account service unavailable. Retry shortly.", 503);
  }
}
const sessionTokens = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().int().positive(),
});
export async function saveSession(response: unknown) {
  const result = sessionTokens.safeParse(response);
  if (!result.success) throw new ApiError("Account service unavailable. Retry shortly.", 503);
  const data = result.data;
  const jar = await cookies();
  jar.set("gr-access", data.access_token, {
    ...cookieOptions,
    maxAge: Math.max(1, data.expires_in - 60),
  });
  jar.set("gr-refresh", data.refresh_token, { ...cookieOptions, maxAge: 60 * 60 * 24 * 30 });
}
export async function accessToken() {
  const jar = await cookies();
  const token = jar.get("gr-access")?.value;
  if (token) return token;
  const refresh_token = jar.get("gr-refresh")?.value;
  if (!refresh_token) throw new ApiError("Sign in to continue.", 401);
  const data = await auth("token?grant_type=refresh_token", { refresh_token });
  await saveSession(data);
  return data.access_token as string;
}
function operationError(message: string) {
  const status =
    message === "missing_receipt"
      ? 410
      : message === "forbidden"
        ? 403
        : message === "conflict" || message === "request_changed" || message === "history_changed"
          ? 409
          : message === "limited"
            ? 429
            : 400;
  return new ApiError(
    Object.hasOwn(messages, message)
      ? messages[message]
      : "The request could not be completed. Check your details.",
    status,
  );
}

async function verifiedStaff() {
  const user = await auth("user", {}, await accessToken(), "GET");
  if (
    !user?.email_confirmed_at ||
    !z.uuid().safeParse(user.id).success ||
    !z.email().safeParse(user.email).success
  )
    throw new ApiError(messages.unverified, 401);
  return { id: user.id as string, email: user.email as string };
}

export async function rpc<T>(group: Group, op: string, d: object): Promise<T> {
  const privileged = group === "public";
  const demo = showcase();
  const server = demo ? null : connection();
  if (!server || process.env.VMS_DATABASE_URL) {
    const identity = privileged ? undefined : demo ? await demoIdentity() : await verifiedStaff();
    if (!privileged && !identity) throw new ApiError("Sign in to continue.", 401);
    try {
      if (demo) {
        if (group === "account" && ["accept", "setup", "remove"].includes(op))
          throw new ApiError("The demo uses fixed staff accounts.", 400);
        const { demoRpc } = await import("./showcase");
        return await demoRpc<T>(group, op, d, identity);
      }
      return await execute<T>(database(), group, op, d, identity);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof Error && "code" in error && typeof error.code === "string") {
        if (error.code === "P0001") throw operationError(error.message);
        if (/^(22|23)/.test(error.code)) throw operationError("invalid");
      }
      if (demo)
        console.error(
          "Demo operation failed",
          group,
          op,
          error instanceof Error ? error.name : "Unknown",
        );
      throw new ApiError("Gate service unavailable. Retry shortly.", 503);
    }
  }
  const { url, key } = server;
  const apiKey = privileged ? process.env.SUPABASE_SERVICE_ROLE_KEY : key;
  if (!apiKey) throw new ApiError("Gate service is not configured.", 503);
  const token = privileged ? apiKey : await accessToken();
  const response = await fetch(url + "/rest/v1/rpc/vms_mvp_" + group, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    method: "POST",
    cache: "no-store",
    headers: {
      apikey: apiKey,
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, d }),
  });
  if (!response.ok) {
    const { message } = await response.json().catch(() => ({}));
    if (response.status >= 500 || (privileged && [401, 403].includes(response.status)))
      throw new ApiError("Gate service unavailable. Retry shortly.", 503);
    if (response.status === 429) throw new ApiError(messages.limited, 429);
    if (!privileged && response.status === 401) throw new ApiError("Sign in to continue.", 401);
    throw operationError(message);
  }
  return response.json();
}
