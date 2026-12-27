import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

export const users = ["owner", "manager", "guard", "other", "pending"].map((name, i) => ({
  id: "00000000-0000-4000-8000-00000000000" + i,
  email: name + "@example.com",
}));
export const depot = {
  name: "Example yard",
  street: "5 Main",
  city: "New York",
  state: "NY",
  zip: "10001",
  timezone: "America/New_York",
  instructions: "Park first.",
};
export const bootstrap = `
 create role anon; create role authenticated; create role service_role;
 create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.actor',true),'')::uuid$$;
 create schema realtime;
 create table realtime.messages(extension text);
 alter table realtime.messages enable row level security;
 grant usage on schema realtime to authenticated;
 grant select on realtime.messages to authenticated;
 insert into realtime.messages values ('broadcast');
 create function realtime.topic() returns text language sql as $$select current_setting('test.topic',true)$$;
 create table realtime.deliveries(payload jsonb, event text, topic text, private boolean);
 create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$insert into realtime.deliveries values($1,$2,$3,$4)$$;`;
export function migrations() {
  return readdirSync("supabase/migrations")
    .sort()
    .filter((file) => !file.endsWith("_cron.sql"))
    .map((file) => readFileSync("supabase/migrations/" + file, "utf8"));
}
export async function database() {
  const db = new PGlite();
  await db.exec(bootstrap);
  for (const [index, user] of users.entries())
    await db.query("insert into auth.users values($1,$2,case when $3 then now() end)", [
      user.id,
      user.email,
      index !== 4,
    ]);
  for (const statement of migrations()) await db.exec(statement);
  async function call(user: number | "public" | "anon", name: string, op: string, d: object = {}) {
    return db.transaction(async (tx) => {
      if (typeof user === "number")
        await tx.query("select set_config('test.actor',$1,true)", [users[user].id]);
      await tx.exec(
        "set local role " +
          (user === "public" ? "service_role" : user === "anon" ? "anon" : "authenticated"),
      );
      const result = await tx.query<{ value: unknown }>(
        `select public.vms_mvp_${name}($1,$2::jsonb) as value`,
        [op, JSON.stringify(d)],
      );
      return result.rows[0].value;
    });
  }
  return { db, call };
}
