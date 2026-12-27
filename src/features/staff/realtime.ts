import { api } from "../api";
type Channel = { token: string; url: string; key: string; topic: string };
// Supabase Realtime v1 JSON frames. No row data is consumed from the socket.
export function subscribe(changed: () => void, connected: (value: boolean) => void) {
  let disposed = false,
    socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout>, heartbeat: ReturnType<typeof setInterval>;
  let ref = 1;
  let deadline: ReturnType<typeof setTimeout>;
  function watch(ws: WebSocket) {
    clearTimeout(deadline);
    deadline = setTimeout(() => {
      connected(false);
      ws.close();
    }, 10000);
  }
  const reconnect = () => {
    clearInterval(heartbeat);
    clearTimeout(deadline);
    if (disposed) return;
    connected(false);
    retry = setTimeout(open, 5000);
  };
  async function open() {
    try {
      const channel = await api<Channel | null>("realtime");
      if (disposed) return;
      if (!channel) return connected(false);
      const url = new URL(channel.url + "/realtime/v1/websocket");
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("apikey", channel.key);
      url.searchParams.set("vsn", "1.0.0");
      const ws = (socket = new WebSocket(url));
      watch(ws);
      let ping: string | undefined;
      const topic = "realtime:" + channel.topic;
      const join = String(ref++);
      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            topic,
            event: "phx_join",
            ref: join,
            join_ref: join,
            payload: {
              access_token: channel.token,
              config: {
                private: true,
                broadcast: { ack: false, self: false },
                presence: { enabled: false },
                postgres_changes: [],
              },
            },
          }),
        );
        heartbeat = setInterval(() => {
          if (ws.readyState !== 1) return;
          watch(ws);
          ping = String(ref++);
          ws.send(
            JSON.stringify({
              topic: "phoenix",
              event: "heartbeat",
              payload: {},
              ref: ping,
            }),
          );
        }, 25000);
      };
      ws.onmessage = ({ data }) => {
        if (disposed) return;
        let frame;
        try {
          frame = JSON.parse(data);
        } catch {
          ws.close();
          return;
        }
        if (
          frame?.topic === "phoenix" &&
          frame.event === "phx_reply" &&
          frame.ref === ping &&
          frame.payload?.status === "ok"
        ) {
          clearTimeout(deadline);
          return;
        }
        if (frame?.topic !== topic) return;
        if (frame.event === "phx_reply" && frame.ref === join && frame.payload?.status === "ok") {
          clearTimeout(deadline);
          connected(true);
          changed();
        }
        if (frame.event === "broadcast") changed();
        if (["phx_error", "phx_close"].includes(frame.event) || frame.payload?.status === "error")
          ws.close();
      };
      ws.onclose = reconnect;
      ws.onerror = () => ws.close();
    } catch {
      reconnect();
    }
  }
  void open();
  return () => {
    disposed = true;
    clearTimeout(retry);
    clearInterval(heartbeat);
    clearTimeout(deadline);
    socket?.close();
  };
}
