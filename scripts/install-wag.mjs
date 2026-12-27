import { readFileSync } from "node:fs";

export async function installWag(sql, password) {
  await sql.begin(async (tx) => {
    await tx`set local lock_timeout='3s'`;
    await tx`set local statement_timeout='30s'`;
    await tx`set local search_path=pg_catalog`;
    await tx
      .unsafe(readFileSync("supabase/migrations/20261227000100_vms_mvp.sql", "utf8"))
      .simple();
    await tx`select set_config('vms_mvp.new_password',${password},true)`;
    await tx.unsafe(readFileSync("supabase/wag-role.sql", "utf8")).simple();
  });
}
