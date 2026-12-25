// Cookies are shared by tabs. Signal a new access check without sharing any
// user data. Restricted browsers can still use the focus and polling checks.
function openChannel() {
  try {
    return new BroadcastChannel("gate-session");
  } catch {
    return null;
  }
}

export function notifySessionChange() {
  const channel = openChannel();
  if (!channel) return;
  try {
    channel.postMessage("refresh");
  } finally {
    channel.close();
  }
}

export function watchSessionChange(recheck: () => void) {
  const channel = openChannel();
  if (channel) channel.onmessage = recheck;
  return () => channel?.close();
}
