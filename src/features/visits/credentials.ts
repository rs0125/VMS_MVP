type Credentials = { key: string; secret: string };
// A privacy-restricted tab may allow cookies but deny Web Storage.
const pending = new Map<string, Credentials>();
export function credentials(code: string): Credentials {
  const name = "pending-" + code;
  const known = pending.get(name);
  if (known) return known;
  try {
    const prior = JSON.parse(sessionStorage.getItem(name) ?? "null");
    if (
      typeof prior?.key === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(prior.key) &&
      typeof prior.secret === "string" &&
      /^[a-f0-9]{64}$/.test(prior.secret)
    ) {
      const pair = { key: prior.key, secret: prior.secret };
      pending.set(name, pair);
      return pair;
    }
  } catch {
    /* Fall back to the current page. */
  }
  const pair = {
    key: crypto.randomUUID(),
    secret: Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join(""),
  };
  pending.set(name, pair);
  try {
    sessionStorage.setItem(name, JSON.stringify(pair));
  } catch {
    /* Keep retries stable until navigation. */
  }
  return pair;
}
export function forget(code: string) {
  const name = "pending-" + code;
  pending.delete(name);
  try {
    sessionStorage.removeItem(name);
  } catch {
    /* A committed request must still open its receipt. */
  }
}
