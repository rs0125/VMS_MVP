// Tabs share a receipt cookie. A status read can shorten its lifetime, so let
// in-flight reads finish before any tab replaces it with a fresh receipt.
export async function withReceiptLock<T>(mode: LockMode, work: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return work();
  return await navigator.locks.request("gate-register-receipt", { mode }, work);
}
