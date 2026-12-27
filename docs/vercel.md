# Vercel pilot on the WAG database

Use this path for the shared WAG PostgreSQL project. The local Supabase instructions in the README target a separate, disposable database. **Do not run Supabase CLI migrations, reset, seed, or Auth configuration against WAG.**

## Hosted sample

The initial Vercel project uses `VMS_DEMO_ONLY=1` for Production and Preview. The homepage runs a fictional visit and shift log entirely in the browser. Operational pages redirect to the sample. API access is disabled and retention calls perform no work. Keep database and Auth credentials out of sample environments.

To activate the live pilot, complete the steps below, remove `VMS_DEMO_ONLY` from Production, set the production variables and redeploy. Keep previews in sample mode.

## Prepare the environment offline

From the VMS checkout, use Node 22.13 or later in the 22.x series and install the dependencies with `npm ci`. If `.env.vercel.local` already exists, keep that file. Otherwise run `npm run wag:prepare`. It reads only the database URL setting from the neighboring WAG Dashboard backend configuration and writes a private, Git-ignored file. It never connects to PostgreSQL. It refuses to overwrite existing credentials.

The [example](../.env.vercel.example) shows the production settings. The real file stays outside the standard Next.js env filenames, so development, builds and tests on localhost do not pick up the WAG connection. Keep it private. Never upload the dashboard's environment file.

| Production variable | Value |
| --- | --- |
| `VMS_DATABASE_URL` | Generated from WAG's Supabase pooler address with a new password and the dedicated `vms_mvp_runtime` login. The login becomes usable after installation. |
| `CRON_SECRET` | Generated bearer secret for daily retention. |
| `SUPABASE_URL` | URL of a separate Supabase project for VMS Auth, in the form `https://<ref>.supabase.co`. |
| `SUPABASE_ANON_KEY` | The VMS Auth project's publishable key, starting with `sb_publishable_`. Production needs no service role key. |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | A monitored support address. Verify it with the operator before launch. |
| `NEXT_PUBLIC_PRODUCT_NAME` | Defaults to Gate Register. |
| `NEXT_PUBLIC_SITE_ORIGIN` | Optional HTTPS origin without a trailing slash. Leave unset to use [Vercel's production domain](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_project_production_url). |

## Set up staff sign-in

Configure **only the separate VMS Auth project**. Enable password sign-in with email confirmation, recovery and a mail provider. Set its Site URL to the canonical production origin. Allow only the corresponding callback, for example `https://gate.example.org/auth/callback**`. Install the [confirmation](../supabase/templates/confirmation.html) and [recovery](../supabase/templates/recovery.html) templates. No SQL installation is needed on the Auth project.

The server verifies the staff access token with Supabase Auth before sending the verified identity to the private database functions. Changing Auth projects after launch changes account IDs and requires a migration plan. Signups and password resets stay outside WAG.

## Install the private schema once

After reviewing the target and when ready to make the first **live** change, run `npm run wag:install -- --apply` locally with the same environment file. No build or deployment runs this command. It uses the dashboard database credential in memory for one transaction over the session pooler. It applies just the [schema](../supabase/migrations/20261227000100_vms_mvp.sql) and [role grants](../supabase/wag-role.sql). The installer creates no seed rows, public functions, Realtime policies, Auth hooks, extensions or Supabase migration history entries.

The private schema is `vms_mvp`. Its nine case-sensitive table names all start with `VMS_MVP_`. For example, a SQL reference is `vms_mvp."VMS_MVP_visits"`. Row-level security is enabled on every table. The runtime login gets schema usage and execute access to six functions. The installer stops on an existing schema or role, or if the role inherits direct table access to application data. Investigate failures without dropping or changing existing objects. This is a fresh installation, with no automatic conversion of older Gate Register data.

## Deploy

1. Import the repository root on Vercel with the Next.js preset, Node 22, `npm ci` and `npm run build`. Add the completed environment values to **Production only**. Keep [system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) enabled. Rebuild after any domain or environment change.
2. Leave previews without database credentials for the in-browser sample. Each preview uses its deployment URL. The production configuration checks the login name, Auth project separation, HTTPS origin, support address and cleanup secret at build time. A preview build rejects the WAG database URL.
3. Verify signup, confirmation, reset, invitation, dashboard and the QR target on the real domain. Use a separate visitor browser and test approval, entry, checkout and history. The hosted queue polls every four seconds to avoid changes to WAG Realtime. The visitor polls every five seconds.
4. Check the [Vercel Cron](https://vercel.com/docs/cron-jobs/manage-cron-jobs) log for a successful daily call to `/api/cron/retention` scheduled at 04:15 UTC. The route checks the bearer secret and calls only `vms_mvp.cleanup()`. The cleanup preserves active visits and applies each property's retention period to closed visits.
5. For an app rollback, restore the last working deployment. Keep the schema, database login and credentials intact. Never reset the shared project to roll back VMS.
