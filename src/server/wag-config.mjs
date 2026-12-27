// Shared by the offline environment generator, the Vercel build and the server.
// Accept only the dedicated login, never the source dashboard's postgres account.
export function runtimeDatabase(value) {
  const url = URL.parse(value);
  if (
    url?.protocol !== "postgresql:" ||
    !/^vms_mvp_runtime\.[a-z0-9]+$/.test(url.username) ||
    !/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) ||
    url.port !== "6543" ||
    url.pathname !== "/postgres" ||
    !url.password ||
    url.search ||
    url.hash
  ) {
    throw Error("VMS_DATABASE_URL must use only the VMS runtime role and transaction pooler.");
  }
  return url;
}

export function checkAuthProject(database, authOrigin) {
  const ref = database.username.split(".")[1];
  if (
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(authOrigin) ||
    authOrigin === "https://" + ref + ".supabase.co"
  ) {
    throw Error("Configure SUPABASE_URL for the separate VMS Auth project.");
  }
}

export function showcase(env = process.env) {
  return env.VMS_DEMO_ONLY === "1" && Boolean(env.VMS_SHOWCASE_SECRET);
}

// Set a stable, build-time origin for QR, invitation and callback links.
// Never use a request Host header to construct these URLs.
export function vercelOrigin(env) {
  const production = env.VERCEL_ENV === "production";
  const domain = production ? env.VERCEL_PROJECT_PRODUCTION_URL : env.VERCEL_URL;
  const origin = env.NEXT_PUBLIC_SITE_ORIGIN || (domain && "https://" + domain);
  const url = URL.parse(origin);
  if (!url || url.origin !== origin || url.protocol !== "https:")
    throw Error("Vercel requires an HTTPS site origin with no trailing slash.");
  if (
    env.VMS_SHOWCASE_SECRET &&
    (!production ||
      !showcase(env) ||
      !/^[a-f0-9]{64}$/.test(env.VMS_SHOWCASE_SECRET) ||
      !(env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID))
  )
    throw Error("The staff demo needs an isolated production sample and private storage.");
  if (env.VMS_DEMO_ONLY === "1") {
    if (
      env.VMS_DATABASE_URL ||
      env.SUPABASE_URL ||
      env.SUPABASE_ANON_KEY ||
      env.SUPABASE_SERVICE_ROLE_KEY
    )
      throw Error("Remove database and Auth credentials from the sample deployment.");
    return origin;
  }
  if (production) {
    const database = runtimeDatabase(env.VMS_DATABASE_URL);
    checkAuthProject(database, env.SUPABASE_URL);
    if (!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(env.SUPABASE_ANON_KEY))
      throw Error("Set SUPABASE_ANON_KEY to the VMS Auth publishable key.");
    if (!env.CRON_SECRET || env.CRON_SECRET.length < 32)
      throw Error("Set a private CRON_SECRET for daily retention.");
    if (!env.NEXT_PUBLIC_SUPPORT_EMAIL || env.NEXT_PUBLIC_SUPPORT_EMAIL.endsWith("@example.com"))
      throw Error("Set NEXT_PUBLIC_SUPPORT_EMAIL to the pilot support address.");
  } else if (env.VMS_DATABASE_URL) {
    throw Error("Keep WAG credentials scoped to Vercel Production.");
  }
  return origin;
}
