// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { request } from "@/features/api";
afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});
it("does not recurse on a failed membership refresh", async () => {
  history.replaceState(null, "", "/app");
  const changed = vi.fn();
  window.addEventListener("access-changed", changed);
  const fetcher = vi
    .fn()
    .mockImplementation(async () => Response.json({ error: "Denied" }, { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  try {
    await expect(request("queue")).rejects.toThrow("Denied");
    await expect(request("session")).rejects.toThrow("Denied");
    expect(changed).toHaveBeenCalledTimes(1);
  } finally {
    window.removeEventListener("access-changed", changed);
  }
});
it("keeps manual forms mounted on network loss but clears access when membership is denied", async () => {
  const { renderHook, waitFor, act } = await import("@testing-library/react/pure");
  const { useSession } = await import("@/features/auth/session");
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ role: "guard", workspace: { id: "local" } }))
    .mockRejectedValueOnce(new Error("disconnected"))
    .mockResolvedValueOnce(Response.json({ error: "denied" }, { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  const { result, unmount } = renderHook(() => useSession({ keepDrafts: true }));
  try {
    await waitFor(() => expect(result.current.session?.role).toBe("guard"));
    await act(() => result.current.refresh());
    expect(result.current.error).toMatch(/Connection lost/);
    expect(result.current.session?.role).toBe("guard");
    await act(() => result.current.refresh());
    expect(result.current.session).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(3);
  } finally {
    unmount();
  }
});

it("clears restricted views in other tabs on sign-out even with an older read in flight", async () => {
  const { renderHook, waitFor, act } = await import("@testing-library/react/pure");
  const { useSession } = await import("@/features/auth/session");
  const channels = new Set<TestChannel>();
  class TestChannel {
    onmessage?: () => void;
    constructor(readonly name: string) {
      channels.add(this);
    }
    postMessage() {
      for (const entry of channels)
        if (entry !== this && entry.name === this.name) entry.onmessage?.();
    }
    close() {
      channels.delete(this);
    }
  }
  vi.stubGlobal("BroadcastChannel", TestChannel);
  const owner = () => Response.json({ role: "owner", workspace: { id: "old" } });
  let finish!: (response: Response) => void;
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(owner())
    .mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(Response.json({ next: "/login" }))
    .mockResolvedValueOnce(Response.json({ error: "Access removed." }, { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  const { result, unmount } = renderHook(() => useSession({ keepDrafts: true }));
  try {
    await waitFor(() => expect(result.current.session?.role).toBe("owner"));
    const pending = result.current.refresh();
    await act(async () => {
      await request("logout");
    });
    await act(async () => {
      finish(owner());
      await pending;
    });
    expect(result.current.session).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(4);
  } finally {
    unmount();
  }
  expect(channels.size).toBe(0);
});

it("ignores focus and access checks after local sign-out while navigation is pending", async () => {
  const { renderHook, waitFor, act } = await import("@testing-library/react/pure");
  const { useSession } = await import("@/features/auth/session");
  const fetcher = vi
    .fn()
    .mockImplementation(async () => Response.json({ role: "owner", workspace: { id: "test" } }));
  vi.stubGlobal("fetch", fetcher);
  const { result, unmount } = renderHook(() => useSession({ keepDrafts: true }));
  try {
    await waitFor(() => expect(result.current.session?.role).toBe("owner"));
    await act(async () => {
      window.dispatchEvent(new Event("gate-signed-out"));
      window.dispatchEvent(new Event("access-changed"));
      window.dispatchEvent(new Event("focus"));
    });
    expect(result.current.session).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  } finally {
    unmount();
  }
});
