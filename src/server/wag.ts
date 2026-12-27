import postgres from "postgres";
import { runtimeDatabase } from "./wag-config.mjs";

let pool: postgres.Sql | undefined;
export function database() {
  if (!pool) {
    const url = runtimeDatabase(process.env.VMS_DATABASE_URL);
    const options = {
      ssl: "verify-full",
      prepare: false,
      fetch_types: false,
      max: 1,
      max_pipeline: 0, // Transaction pooler cannot pipeline requests.
      connect_timeout: 5,
      idle_timeout: 10,
      onnotice: () => {},
    } as const;
    pool = postgres(url.href, options);
  }
  return pool;
}
