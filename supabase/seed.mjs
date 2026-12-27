// Local-only fixtures. Use Supabase Auth to create identities, never write to auth tables.
import assert from "node:assert/strict";
const url = process.env.SUPABASE_URL;
const admin = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.SUPABASE_ANON_KEY;
assert(
  ["http://localhost:54321", "http://127.0.0.1:54321"].includes(url),
  "Refusing to seed a non-local project",
);
assert(admin && anon, "Set the local Supabase keys in .env.local");
async function post(path, data, token, key = anon) {
  const response = await fetch(url + path, {
    method: "POST",
    redirect: "error",
    headers: { apikey: key, Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok)
    throw Error("Local fixture operation failed for " + path + " (HTTP " + response.status + ")");
  return response.json();
}
const email = (role) => role + "@example.test";
async function staff(role) {
  const credentials = { email: email(role), password: "Local-fixture-123!" };
  const login = () => post("/auth/v1/token?grant_type=password", credentials, anon);
  const session = await login().catch(async () => {
    await post("/auth/v1/admin/users", { ...credentials, email_confirm: true }, admin, admin);
    return login();
  });
  return (group, op, d = {}) => post("/rest/v1/rpc/vms_mvp_" + group, { op, d }, session.access_token);
}
const owner = await staff("owner");
const { workspace } = await owner("account", "setup", {
  name: "Riverbend Distribution",
  street: "1 Example Way",
  city: "Austin",
  state: "TX",
  zip: "78701",
  timezone: "America/Chicago",
  instructions: "Park in the waiting area before checking in.",
});
for (const role of ["manager", "guard"]) {
  const member = await staff(role);
  if (!(await member("account", "session")).role) {
    const link = await owner("account", "invite", { email: email(role), role });
    await member("account", "accept", link);
  }
}
const states = ["waiting", "approved", "on_site", "checked_out"];
for (const [i, name] of ["Jordan Lee", "Quinn Flores", "Sam Bell", "Taylor Kim"].entries()) {
  const { reference } = await owner("visits", "manual", {
    name,
    purpose: "delivery",
    company: "Example Freight",
    vehicle: "TX 482" + i,
    reason: "",
    key: "f15ec9a2-76d7-4104-af75-98e44481206" + i,
  });
  for (const op of ["approve", "enter", "checkout"]) {
    const visit = (await owner("visits", "queue")).find((v) => v.reference === reference);
    if (!visit || states.indexOf(visit.status) >= i) break;
    if (["approve", "enter", "checkout"][states.indexOf(visit.status)] === op)
      await owner("visits", op, {
        id: visit.id,
        status: visit.status,
        version: visit.version,
        instruction: "Proceed to Bay 3",
      });
  }
}
assert(workspace.id);
console.log(
  "Local fixtures ready. Sign in as owner@example.test and open Settings for the gate sign.",
);
