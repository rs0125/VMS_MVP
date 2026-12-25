import { it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
it("preloads only public assets and never saves a navigation, private URL or API response", async () => {
  const handlers: Record<string, (event: object) => void> = {};
  const addAll = vi.fn(),
    put = vi.fn(),
    match = vi.fn().mockResolvedValue("offline");
  const fetch = vi.fn().mockRejectedValue(new Error("offline"));
  const origin = "https://example.com";
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL,
    fetch,
    self: {
      location: { origin },
      addEventListener: (name: string, handler: (typeof handlers)[string]) =>
        (handlers[name] = handler),
    },
    caches: { match, open: async () => ({ addAll, put }) },
  });
  const waitUntil = vi.fn();
  handlers.install({ waitUntil });
  await waitUntil.mock.calls[0][0];
  expect(addAll).toHaveBeenCalledWith(["/offline.html", "/icon-192.png", "/icon-512.png"]);
  const respondWith = vi.fn();
  for (const path of ["/visit/status", "/api/queue", "/icon-192.png?receipt=secret"]) {
    handlers.fetch({ request: { url: origin + path, method: "GET" }, respondWith });
  }
  expect(respondWith).not.toHaveBeenCalled();
  handlers.fetch({
    request: { url: origin + "/join/secret", method: "GET", mode: "navigate" },
    respondWith,
  });
  expect(await respondWith.mock.calls[0][0]).toBe("offline");
  expect(match).toHaveBeenCalledWith("/offline.html");
  expect(put).not.toHaveBeenCalled();
});
