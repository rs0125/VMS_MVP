import { PGlite, type Transaction } from "@electric-sql/pglite";
import { get, head, put, BlobPreconditionFailedError } from "@vercel/blob";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { Group } from "./wag-operations";
import { accounts } from "./showcase-auth";
import { showcase } from "./wag-config.mjs";
import type { Visit } from "@/domain/visits";

// A small, shared fictional shift. Only the private versioned snapshot survives
// a request. Run the same SQL as the app, without a connection to any cluster.
const file = "VMS_MVP/shift-v1.json";
const tables = [
  "workspaces",
  "memberships",
  "invites",
  "gate_codes",
  "audit_events",
  "vendor_passes",
  "visits",
  "visit_events",
  "rate_limits",
];
const reads = new Set([
  "session",
  "team",
  "passes",
  "check_pass",
  "queue",
  "gate",
  "status",
  "resume",
  "history",
  "events",
]);
type Account = Pick<(typeof accounts)[number], "id" | "email">;
let engine: Promise<PGlite> | undefined;

async function start() {
  const schema = await readFile(
    process.cwd() + "/supabase/migrations/20261227000100_vms_mvp.sql",
    "utf8",
  );
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role;" + schema);
  return db;
}

async function invoke<T>(tx: Transaction, group: Group, op: string, data: object, user?: Account) {
  // All identifiers are fixed server-side. Only values come from the form.
  const functions = {
    public: "visitor($1,$2::jsonb)",
    account: "account($1,$2::jsonb,$3::uuid,$4)",
    visits: "visits($1,$2::jsonb,$3::uuid)",
    passes: "passes($1,$2::jsonb,$3::uuid)",
    history: "history($1,$2::jsonb,$3::uuid)",
  };
  const args = [op, JSON.stringify(data)];
  if (group !== "public") {
    if (!user) throw Error("No demo identity");
    args.push(user.id);
    if (group === "account") args.push(user.email);
  }
  const result = await tx.query<{ value: T }>(
    "select vms_mvp." + functions[group] + " as value",
    args,
  );
  return result.rows[0].value;
}

async function seed(tx: Transaction) {
  const owner = accounts[0];
  await invoke(
    tx,
    "account",
    "setup",
    {
      name: "Example yard",
      street: "5 Main",
      city: "New York",
      state: "NY",
      zip: "10001",
      timezone: "America/New_York",
      instructions: "Park first.",
    },
    owner,
  );
  for (const member of accounts.slice(1)) {
    const invite = await invoke<{ token: string }>(
      tx,
      "account",
      "invite",
      { role: member.role, email: member.email },
      owner,
    );
    await invoke(tx, "account", "accept", invite, member);
  }
  for (const [index, name] of ["Jordan Lee", "Quinn Flores", "Sam Bell", "Taylor Kim"].entries()) {
    const { reference } = await invoke<{ reference: string }>(
      tx,
      "visits",
      "manual",
      {
        name,
        purpose: "delivery",
        company: "Example Freight",
        vehicle: "TX 482" + index,
        reason: "",
        key: randomUUID(),
      },
      owner,
    );
    for (const op of ["approve", "enter", "checkout"].slice(0, index)) {
      const queue = await invoke<Visit[]>(tx, "visits", "queue", {}, owner);
      const visit = queue.find((v) => v.reference === reference);
      if (!visit) throw Error("Missing fixture");
      await invoke(tx, "visits", op, { ...visit, instruction: "Proceed to Bay 3" }, owner);
    }
  }
}

async function restore(tx: Transaction, snapshot: Record<string, unknown>) {
  // Parent rows precede their dependants. Never execute SQL from storage.
  for (const table of tables) {
    const rows = snapshot[table];
    if (!Array.isArray(rows)) throw Error("Invalid demo snapshot");
    const name = 'vms_mvp."VMS_MVP_' + table + '"';
    if (rows.length)
      await tx.query(
        "insert into " +
          name +
          " select * from jsonb_populate_recordset(null::" +
          name +
          ",$1::jsonb)",
        [JSON.stringify(rows)],
      );
  }
}

async function snapshot(tx: Transaction) {
  await tx.query("select vms_mvp.cleanup()");
  const result: Record<string, unknown> = {};
  for (const table of tables) {
    const rows = await tx.query<{ data: unknown }>(
      'select to_jsonb(t) as data from vms_mvp."VMS_MVP_' + table + '" t',
    );
    result[table] = rows.rows.map((row) => row.data);
  }
  const body = JSON.stringify(result);
  if (Buffer.byteLength(body) > 2_000_000) throw Error("Demo capacity reached");
  return body;
}

export async function demoRpc<T>(
  group: Group,
  op: string,
  data: object,
  user?: Account,
): Promise<T> {
  if (!showcase() || process.env.VMS_DATABASE_URL || process.env.SUPABASE_URL)
    throw Error("Invalid demo config");
  if (group !== "public" && !user) throw Error("Missing demo user");
  const db = await (engine ??= start().catch((error) => {
    engine = undefined;
    throw error;
  }));
  for (let attempt = 0; ; attempt++) {
    // Compressed responses can carry a weak ETag that Blob rejects on write.
    const source = await get(file, {
      access: "private",
      useCache: false,
      headers: { "Accept-Encoding": "identity" },
    });
    if (!source && !(user && group === "account" && op === "session"))
      throw Error("Uninitialized demo");
    if (source && (source.statusCode !== 200 || !source.blob.etag || source.blob.size > 2_000_000))
      throw Error("Invalid snapshot");
    const state = source ? await new Response(source.stream).json() : null;
    const result = await db.transaction(async (tx) => {
      if (source) await restore(tx, state);
      else await seed(tx);
      const value = await invoke<T>(tx, group, op, data, user);
      const body = source && reads.has(op) ? null : await snapshot(tx);
      // Leave the warm Postgres instance empty even when another writer wins.
      await tx.rollback();
      return { value, body };
    });
    if (!result.body) return result.value;
    let version = source?.blob.etag;
    if (version?.startsWith("W/")) {
      const { etag } = await head(file);
      if (version !== "W/" + etag) {
        if (attempt >= 2) throw Error("Demo changed during update");
        continue;
      }
      version = etag;
    }
    try {
      await put(file, result.body, {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        ...(version ? { allowOverwrite: true, ifMatch: version } : { allowOverwrite: false }),
      });
      return result.value;
    } catch (error) {
      // Replay on the latest snapshot so SQL can check visit versions again.
      if (attempt >= 2 || (source && !(error instanceof BlobPreconditionFailedError))) throw error;
    }
  }
}
