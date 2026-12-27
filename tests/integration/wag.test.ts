import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, it } from "vitest";
import { bootstrap, depot, users } from "./database";

const core = readFileSync("supabase/migrations/20261227000100_vms_mvp.sql", "utf8");
const grants = readFileSync("supabase/wag-role.sql", "utf8");
let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(bootstrap);
  await db.exec(`
    create schema gate;
    create table gate.visits (value text);
    create table public."VMS_MVP_visits" (value text);
    create table public.visits (value text);
    insert into gate.visits values ('legacy');
    insert into public."VMS_MVP_visits" values ('unrelated');
    insert into public.visits values ('dashboard');
    create function public.gate_account() returns text language sql as $$select 'unchanged'$$;
  `);
});
afterEach(async () => db.close());

function install() {
  return db.transaction(async (tx) => {
    await tx.exec("set local search_path=pg_catalog");
    await tx.exec(core);
    await tx.query("select set_config('vms_mvp.new_password',$1,true)", [crypto.randomUUID()]);
    await tx.exec(grants);
  });
}
it("isolates all nine tables, grants only VMS operations and leaves unrelated data alone", async () => {
  await install();
  const { rows } = await db.query<{ tablename: string; rowsecurity: boolean }>(
    "select tablename,rowsecurity from pg_tables where schemaname='vms_mvp'",
  );
  expect(rows).toHaveLength(9);
  expect(rows.every((t) => t.tablename.startsWith("VMS_MVP_") && t.rowsecurity)).toBe(true);
  expect((await db.query("select * from pg_policies where schemaname='realtime'")).rows).toEqual(
    [],
  );
  expect(
    (
      await db.query(
        "select * from pg_proc where pronamespace='public'::regnamespace and proname like 'vms_mvp%'",
      )
    ).rows,
  ).toEqual([]);

  await db.transaction(async (tx) => {
    await tx.exec("set local role vms_mvp_runtime");
    await tx.query("select vms_mvp.account('setup',$1::jsonb,$2,$3)", [
      JSON.stringify(depot),
      users[0].id,
      users[0].email,
    ]);
    await tx.exec("select vms_mvp.cleanup()");
  });
  for (const table of [
    "public.visits",
    "gate.visits",
    'vms_mvp."VMS_MVP_memberships"',
    "auth.users",
  ]) {
    await expect(
      db.transaction(async (tx) => {
        await tx.exec("set local role vms_mvp_runtime; select * from " + table);
      }),
    ).rejects.toThrow(/permission denied/);
  }
  await expect(install()).rejects.toThrow(/already exists/);
  const snapshot = await db.query(`
    select (select value from gate.visits) as legacy,
      (select value from public.visits) as dashboard,
      (select value from public."VMS_MVP_visits") as unrelated,
      (select count(*)::int from auth.users) as identities,
      (select count(*)::int from vms_mvp."VMS_MVP_workspaces") as workspaces,
      public.gate_account() as old_function`);
  expect(snapshot.rows[0]).toEqual({
    legacy: "legacy",
    dashboard: "dashboard",
    unrelated: "unrelated",
    identities: 0,
    workspaces: 1,
    old_function: "unchanged",
  });
});
it("rolls back the schema if an unrelated table grants access to everyone", async () => {
  await db.exec("grant select on public.visits to public");
  await expect(install()).rejects.toThrow(/unexpected table access/);
  expect(
    (
      await db.query(
        "select to_regnamespace('vms_mvp') as schema, to_regrole('vms_mvp_runtime') as role",
      )
    ).rows,
  ).toEqual([{ schema: null, role: null }]);
  expect((await db.query("select * from public.visits")).rows).toEqual([{ value: "dashboard" }]);
});
it("never reuses an existing database role", async () => {
  await db.exec("create role vms_mvp_runtime nologin");
  await expect(install()).rejects.toThrow(/already exists/);
  expect(
    (await db.query("select rolcanlogin from pg_roles where rolname='vms_mvp_runtime'")).rows,
  ).toEqual([{ rolcanlogin: false }]);
  expect((await db.query("select to_regnamespace('vms_mvp') as schema")).rows).toEqual([
    { schema: null },
  ]);
});
