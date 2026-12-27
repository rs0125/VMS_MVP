// Keep the signing secret out of the staff handout and CLI arguments.
import { randomBytes, createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
const path = ".env.showcase.local";
if (process.argv[2] === "prepare") {
  writeFileSync(path, "VMS_SHOWCASE_SECRET=" + randomBytes(32).toString("hex") + "\n", {
    mode: 0o600,
    flag: "wx",
  });
}
const { VMS_SHOWCASE_SECRET: key } = parseEnv(readFileSync(path, "utf8"));
if (!key || !/^[a-f0-9]{64}$/.test(key)) throw Error("Invalid demo secret");
const logins = ["owner", "manager", "guard"].map((role) => {
  const email = role + "@example.test";
  const password = createHmac("sha256", key)
    .update("password:" + email)
    .digest("base64url")
    .slice(0, 20);
  return email + "    " + password;
});
writeFileSync(
  ".vercel/demo-logins.txt",
  [
    "VMS staff demo",
    "https://vms-mvp-omega.vercel.app/login",
    "",
    "Email                 Password",
    ...logins,
    "",
    "Use fictional details only. Sign in as owner for Settings.",
    "",
  ].join("\n"),
  { mode: 0o600 },
);
