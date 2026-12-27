import { test, expect } from "@playwright/test";
import postgres from "postgres";
import { installWag } from "../../scripts/install-wag.mjs";
import { execute } from "../../src/server/wag-operations.ts";
import { depot, users } from "../integration/database.ts";
import { startDatabase } from "./database.mjs";

test("the Vercel adapter runs a full visit through the restricted role on PostgreSQL", async () => {
  const db = await startDatabase({ empty: true });
  let sql;
  try {
    await db.sql`create table public.visits (name text)`;
    await db.sql`insert into public.visits values ('existing')`;
    await installWag(db.sql, crypto.randomUUID());
    sql = postgres({
      host: db.home,
      database: "postgres",
      user: "vms_mvp_runtime",
      port: 5432,
      prepare: false,
      fetch_types: false,
      max: 1,
      max_pipeline: 0,
    });
    await expect(sql`select * from public.visits`).rejects.toThrow(/permission denied/);
    await expect(sql`select * from vms_mvp."VMS_MVP_visits"`).rejects.toThrow(/permission denied/);
    const [owner, guard] = users;
    const call = (group, op, data = {}, user = owner) => execute(sql, group, op, data, user);
    const { workspace } = await call("account", "setup", depot);
    const invite = await call("account", "invite", { role: "guard", email: guard.email });
    await call("account", "accept", invite, guard);
    const receipt = "f".repeat(64);
    const visit = await call("public", "arrive", {
      key: crypto.randomUUID(),
      client: "test",
      receipt,
      code: workspace.code,
      purpose: "meeting",
      name: "Test",
      company: "",
      vehicle: "",
      reason: "Meeting",
    });
    const active = async () => (await call("visits", "queue"))[0];
    expect((await active()).reference).toBe(visit.reference);
    await expect(call("visits", "approve", await active(), guard)).rejects.toThrow("forbidden");
    await call("visits", "approve", await active());
    await call("visits", "enter", await active(), guard);
    await call("visits", "checkout", await active(), guard);
    expect(await call("public", "status", { receipt })).toMatchObject({ status: "checked_out" });
    expect(await call("history", "history")).toMatchObject({ total: 1 });
    expect(await call("passes", "passes")).toEqual([]);
    await sql`select vms_mvp.cleanup()`;
    expect(await db.sql`select * from public.visits`).toEqual([{ name: "existing" }]);
  } finally {
    await sql?.end({ timeout: 2 });
    await db.close();
  }
});
