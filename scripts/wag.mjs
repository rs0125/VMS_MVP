import { installWag } from "./install-wag.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import postgres from "postgres";
import { runtimeDatabase } from "../src/server/wag-config.mjs";

const file = ".env.vercel.local";
const secret = () => randomBytes(32).toString("hex");
const source = parseEnv(readFileSync("../WAG_Dashboard/Backend_Repository/.env", "utf8"));
const admin = URL.parse(source.DATABASE_URL);
if (!admin?.password || !/^postgres\.[a-z0-9]+$/.test(admin.username))
  throw Error("Expected WAG's Supabase database URL.");
admin.search = ""; // Discard dashboard-specific Prisma options.
const target = new URL(admin);
target.username = admin.username.replace(/^postgres\./, "vms_mvp_runtime.");
target.password = secret();
runtimeDatabase(target.href);

if (process.argv[2] === "prepare") {
  const template = readFileSync(".env.vercel.example", "utf8");
  const contents = template
    .replace(/^VMS_DATABASE_URL=$/m, "VMS_DATABASE_URL=" + target.href)
    .replace(/^CRON_SECRET=$/m, "CRON_SECRET=" + secret());
  writeFileSync(file, contents, { mode: 0o600, flag: "wx" });
  console.log("Prepared " + file + " offline. No database changes.");
} else if (process.argv[2] === "install" && process.argv[3] === "--apply") {
  const saved = runtimeDatabase(parseEnv(readFileSync(file, "utf8")).VMS_DATABASE_URL);
  if (
    saved.host !== target.host ||
    saved.username !== target.username ||
    !/^[a-f0-9]{64}$/.test(saved.password) ||
    saved.password === admin.password
  )
    throw Error("The prepared VMS credentials do not match the intended project and role.");

  // Session pooler for the one-time schema transaction. No Supabase migration
  // history, Auth, Realtime, public API, fixture or extension changes here.
  admin.port = "5432";
  const sql = postgres(admin.href, {
    ssl: "verify-full",
    max: 1,
    prepare: false,
    fetch_types: false,
    connect_timeout: 10,
    onnotice: () => {},
  });
  try {
    await installWag(sql, saved.password);
    console.log("Created the private VMS schema and login.");
  } catch (error) {
    // Avoid logging queries, parameters or connection URLs.
    console.error("VMS install failed. Check the database before retrying. Code", error.code);
    process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 2 });
  }
} else {
  throw Error("Use wag:prepare for offline setup. Installation requires an explicit --apply.");
}
