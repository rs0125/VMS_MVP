import { expect, it, vi } from "vitest";
import { subscribe } from "@/features/staff/realtime";
vi.mock("@/features/api", () => ({
  api: async () => ({
    key: "anon",
    token: "user",
    topic: "VMS_MVP:example",
    url: "https://test.example",
  }),
}));
it("joins a private workspace, ignores unrelated broadcasts and reconnects after a disconnect", async () => {
  const sockets: Socket[] = [];
  class Socket {
    constructor(public url: URL) {
      sockets.push(this);
    }
    send = vi.fn();
    onmessage!: (event: { data: string }) => void;
    onopen!: () => void;
    onclose!: () => void;
    close() {
      this.onclose();
    }
    receive(message: object) {
      this.onmessage({ data: JSON.stringify(message) });
    }
  }
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", Socket);
  const refetch = vi.fn(),
    online = vi.fn();
  const stop = subscribe(refetch, online);
  try {
    await vi.advanceTimersByTimeAsync(0);
    const socket = sockets[0];
    expect(socket.url.protocol).toBe("wss:");
    socket.onopen();
    const frame = JSON.parse(socket.send.mock.calls[0][0]);
    expect(frame).toMatchObject({
      topic: "realtime:VMS_MVP:example",
      event: "phx_join",
      payload: { access_token: "user", config: { private: true } },
    });
    socket.receive({ ...frame, event: "phx_reply", payload: { status: "ok" } });
    expect(online).toHaveBeenCalledWith(true);
    socket.receive({ topic: "realtime:VMS_MVP:other", event: "broadcast" });
    expect(refetch).toHaveBeenCalledTimes(1);
    socket.receive({ topic: frame.topic, event: "broadcast", payload: {} });
    expect(refetch).toHaveBeenCalledTimes(2);
    socket.close();
    expect(online).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sockets.length).toBe(2);
    sockets[1].onopen();
    await vi.advanceTimersByTimeAsync(15000);
    expect(sockets.length).toBe(3);
  } finally {
    stop();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
