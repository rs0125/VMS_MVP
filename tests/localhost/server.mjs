// A loopback-only adapter for the small subset of Auth, RPC and channel frames
// used by the browser tests. All authorization and state changes run in PostgreSQL.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";
import { startDatabase } from "./database.mjs";

const { SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service } = process.env;
if (!anon || !service || process.env.SUPABASE_URL !== "http://127.0.0.1:54329")
  throw Error("Start the isolated test server through its Playwright configuration.");
const sessions = new Map();
const db = await startDatabase();
const server = createServer(async (req, res) => {
  const send = (status, value) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(value));
  };
  if (req.url === "/ready") return send(200, { ready: true });
  const apiKey = req.headers.apikey;
  if (req.method !== "POST" || ![service, anon].includes(apiKey)) return send(403, {});
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (req.url === "/auth/v1/token?grant_type=password") {
      const user = ["owner", "manager", "guard", "other"].findIndex(
        (role) => body.email === role + "@example.test",
      );
      if (user < 0 || body.password !== "Local-fixture-123!") return send(400, {});
      const token = randomUUID();
      sessions.set(token, user);
      return send(200, {
        user: { email_confirmed_at: new Date() },
        access_token: token,
        refresh_token: randomUUID(),
        expires_in: 3600,
      });
    }
    const token = req.headers.authorization?.split(" ")[1];
    const user = apiKey === service && token === service ? "public" : sessions.get(token);
    if (user === undefined) return send(401, {});
    if (req.url === "/auth/v1/logout?scope=local") {
      sessions.delete(token);
      return send(200, {});
    }
    const group = req.url.match(/^\/rest\/v1\/rpc\/vms_mvp_(\w+)$/)?.[1];
    return send(200, await db.call(user, group, body.op, body.d));
  } catch (error) {
    if (error.code === "P0001") return send(400, { message: error.message });
    console.error("Local fixture RPC error", error.code);
    return send(500, {});
  }
});
const sockets = new WebSocketServer({ server, path: "/realtime/v1/websocket" });
sockets.on("connection", (socket) => {
  socket.on("message", async (data) => {
    try {
      const { event, ref, topic, payload } = JSON.parse(data);
      if (event === "phx_join") {
        const user = sessions.get(payload.access_token);
        if (user === undefined || !payload.config.private || !topic.startsWith("realtime:VMS_MVP:"))
          return socket.close();
        const granted = await db.asUser(user, async (tx) => {
          await tx`select set_config('test.topic',${topic.slice("realtime:".length)},true)`;
          return (await tx`select 1 from realtime.messages`).length;
        });
        if (!granted) return socket.close();
        socket.topic = topic;
      } else if (event !== "heartbeat") return socket.close();
      socket.send(JSON.stringify({ ref, topic, event: "phx_reply", payload: { status: "ok" } }));
    } catch {
      socket.close();
    }
  });
});
async function shutdown() {
  for (const client of sockets.clients) client.terminate();
  sockets.close();
  server.close();
  await db.close();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
try {
  // PostgreSQL emits the notification only after the mutation commits.
  await db.sql.unsafe(`
    create or replace function realtime.send(jsonb,text,text,boolean) returns void language sql
    as $$ select pg_notify('gate_changed',$3) where $4 and $2='changed' and $1='{}'::jsonb $$;
  `);
  await db.sql.listen("gate_changed", (channel) => {
    const topic = "realtime:" + channel;
    for (const client of sockets.clients)
      if (client.topic === topic)
        client.send(
          JSON.stringify({ topic, event: "broadcast", payload: { event: "changed", payload: {} } }),
        );
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(54329, "127.0.0.1", resolve),
  );
} catch (error) {
  await shutdown();
  throw error;
}
