import { notifySessionChange } from "./auth/session-change";
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export function explanation(e: unknown) {
  return e instanceof RequestError
    ? e.message
    : "Connection lost. Check the current status before retrying.";
}
export async function request(op: string, data: object = {}) {
  if (!navigator.onLine) throw new RequestError("Offline. Reconnect before making changes.", 0);
  const prefix = ["arrive", "resume", "resubmit"].includes(op) ? "/visit/" : "/api/";
  const response = await fetch(prefix + op, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const { error } = await response.json();
    if (op !== "session" && response.status === 401 && location.pathname.startsWith("/app"))
      location.replace("/login?next=" + encodeURIComponent(location.pathname));
    if (op !== "session" && response.status === 403 && location.pathname.startsWith("/app"))
      window.dispatchEvent(new Event("access-changed"));
    throw new RequestError(error, response.status);
  }
  if (["login", "verify", "logout"].includes(op)) notifySessionChange();
  return response;
}
export async function api<T = unknown>(op: string, data: object = {}): Promise<T> {
  return (await request(op, data)).json();
}
