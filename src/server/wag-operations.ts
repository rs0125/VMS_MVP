import type postgres from "postgres";

export type Group = "account" | "public" | "visits" | "history" | "passes";
type StaffIdentity = { id: string; email: string };

// Identity always comes from the Auth server, never the operation payload.
// Keep the SQL and schema fixed, even for untrusted op and d values.
export async function execute<T>(
  sql: postgres.Sql,
  group: Group,
  op: string,
  data: object,
  user?: StaffIdentity,
): Promise<T> {
  const d = sql.json(data as postgres.JSONValue);
  if (group === "public") {
    const [row] = await sql`select vms_mvp.visitor(${op},${d}::jsonb) as value`;
    return row.value;
  }
  if (!user) throw Error("Missing staff identity");
  const { id, email } = user;
  const [row] =
    group === "account"
      ? await sql`select vms_mvp.account(${op},${d}::jsonb,${id}::uuid,${email}) as value`
      : await sql`select vms_mvp.${sql(group)}(${op},${d}::jsonb,${id}::uuid) as value`;
  return row.value;
}
