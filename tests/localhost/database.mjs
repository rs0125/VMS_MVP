import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { initdb, pg_ctl } from "@embedded-postgres/linux-x64";
import postgres from "postgres";
import { bootstrap, depot, migrations, users } from "../integration/database.ts";

// Every run owns a new cluster. Only clients with access to its private Unix
// socket can connect. No TCP listener, local database URL or stored secrets.
export async function startDatabase({ empty = false } = {}) {
  const home = mkdtempSync("/tmp/gate-pg-");
  const data = home + "/data";
  let sql;
  let started = false;
  async function close() {
    try {
      await sql?.end({ timeout: 2 });
    } finally {
      if (started) execFileSync(pg_ctl, ["-D", data, "-m", "fast", "-w", "stop"]);
      rmSync(home, { recursive: true, force: true });
    }
  }

  async function asUser(index, work) {
    return sql.begin(async (tx) => {
      if (index === "public") await tx`set local role service_role`;
      else {
        await tx`select set_config('test.actor',${users[index].id},true)`;
        await tx`set local role authenticated`;
      }
      return work(tx);
    });
  }
  const groups = new Set(["public", "visits", "account", "history", "passes"]);
  async function rpc(tx, group, op, data) {
    if (!groups.has(group)) throw Error("Unknown RPC");
    const [row] =
      await tx`select public.${tx("vms_mvp_" + group)}(${op},${tx.json(data)}) as value`;
    return row.value;
  }
  const call = (user, group, op, data = {}) => asUser(user, (tx) => rpc(tx, group, op, data));

  try {
    execFileSync(initdb, [
      "-D",
      data,
      "-U",
      "postgres",
      "-A",
      "trust",
      "--no-locale",
      "-E",
      "UTF8",
      "--no-sync",
    ]);
    appendFileSync(
      data + "/postgresql.conf",
      "\nlisten_addresses = ''\nunix_socket_directories = '" + home + "'\ntimezone = 'UTC'\n",
    );
    execFileSync(pg_ctl, ["-D", data, "-l", home + "/postgres.log", "-w", "start"]);
    started = true;
    sql = postgres({
      host: home,
      port: 5432,
      database: "postgres",
      user: "postgres",
      max: 8,
      connect_timeout: 5,
      onnotice: () => {},
    });
    await sql.unsafe(bootstrap);
    if (empty) return { sql, close, home };
    for (const user of users.slice(0, 4))
      await sql`insert into auth.users values(${user.id},${user.email.replace("@example.com", "@example.test")},now())`;
    for (const statement of migrations()) await sql.unsafe(statement);
    const { workspace } = await call(0, "account", "setup", depot);
    for (const [index, role] of [
      [1, "manager"],
      [2, "guard"],
      [3, "guard"],
    ]) {
      const invite = await call(0, "account", "invite", {
        email: users[index].email.replace("@example.com", "@example.test"),
        role,
      });
      await call(index, "account", "accept", invite);
    }
    return { sql, asUser, rpc, call, close, workspace };
  } catch (error) {
    await close();
    throw error;
  }
}
