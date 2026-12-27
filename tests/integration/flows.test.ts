import { beforeAll, beforeEach, describe, afterAll, it, expect } from "vitest";
import { database, depot, users } from "./database";
import type { Staff, Member } from "@/domain/property";
let db: Awaited<ReturnType<typeof database>>["db"];
let call: Awaited<ReturnType<typeof database>>["call"];
let owner: Staff;
const account = (user: number, op: string, data: object = {}) => call(user, "account", op, data);
const invite = async (index: number, role: string) =>
  ((await account(0, "invite", { email: users[index].email, role })) as { token: string }).token;
beforeAll(async () => {
  ({ db, call } = await database());
});
beforeEach(async () => {
  await db.exec('truncate vms_mvp."VMS_MVP_workspaces" cascade');
  owner = (await account(0, "setup", depot)) as Staff;
});
afterAll(async () => {
  await db?.close();
});
it("creates a workspace atomically and reuses it on retry", async () => {
  expect(owner.workspace.code).toMatch(/^[a-f0-9]{32}$/);
  expect(await account(0, "setup", { ...depot, name: "Retry" })).toEqual(owner);
  await expect(account(4, "setup", depot)).rejects.toThrow("unverified");
  await expect(call("anon", "account", "session")).rejects.toThrow("permission denied");
  await expect(
    db.transaction(async (tx) => {
      await tx.exec('set local role authenticated; select * from vms_mvp."VMS_MVP_memberships"');
    }),
  ).rejects.toThrow("permission denied");
});
it("binds one-use invitations to a verified email, expiry and role", async () => {
  const expired = await invite(1, "manager");
  await db.exec('update vms_mvp."VMS_MVP_invites" set expires_at=now()');
  await expect(account(1, "accept", { token: expired })).rejects.toThrow("bad_invite");
  const old = await invite(1, "manager");
  const token = await invite(1, "manager");
  await expect(account(1, "accept", { token: old })).rejects.toThrow("bad_invite");
  await expect(account(2, "accept", { token })).rejects.toThrow("bad_invite");
  expect(await account(1, "accept", { token })).toMatchObject({
    role: "manager",
    workspace: { code: null },
  });
  await expect(account(1, "accept", { token })).rejects.toThrow("already_member");
  expect(await account(2, "accept", { token: await invite(2, "guard") })).toMatchObject({
    role: "guard",
  });
  await expect(account(2, "team")).rejects.toThrow("forbidden");
  await expect(account(1, "rotate")).rejects.toThrow("forbidden");
  const { members } = (await account(0, "team")) as { members: Member[] };
  await expect(
    account(0, "remove", { id: members.find((m) => m.role === "owner")!.id }),
  ).rejects.toThrow("forbidden");
  expect(((await account(3, "setup", depot)) as Staff).workspace.id).not.toEqual(
    owner.workspace.id,
  );
});
const staff = (u: number, op: string, data: object = {}) => call(u, "visits", op, data);
const visitor = (op: string, data: object = {}) => call("public", "public", op, data);
const arrival = {
  name: "Avery",
  purpose: "pickup",
  company: "Example",
  vehicle: "123",
  reason: "",
  client: "local",
  receipt: "a".repeat(64),
  key: crypto.randomUUID(),
};
const queue = async (u = 0) => (await staff(u, "queue")) as import("@/domain/visits").Visit[];
describe("staffed property", () => {
  beforeEach(async () => {
    await account(1, "accept", { token: await invite(1, "manager") });
    await account(2, "accept", { token: await invite(2, "guard") });
    await account(3, "setup", depot);
  });
  it("keeps a receipt private, matches both retry credentials and checks tenant and role", async () => {
    const d = { ...arrival, code: owner.workspace.code };
    expect(await visitor("gate", d)).toEqual({
      name: depot.name,
      city: depot.city,
      instructions: depot.instructions,
    });
    await expect(call(2, "public", "arrive", d)).rejects.toThrow("permission denied");
    const first = await visitor("arrive", d);
    expect(await visitor("arrive", d)).toEqual(first);
    await expect(visitor("arrive", { ...d, receipt: "b".repeat(64) })).rejects.toThrow("invalid");
    await expect(visitor("status", { receipt: "b".repeat(64) })).rejects.toThrow("missing_receipt");
    const rows = await queue(2);
    expect(rows).toHaveLength(1);
    const v = rows[0];
    expect(v).not.toHaveProperty("receipt_digest");
    expect(await queue(3)).toEqual([]);
    await expect(staff(3, "approve", v)).rejects.toThrow("forbidden");
    await expect(staff(2, "approve", { ...v, role: "owner" })).rejects.toThrow("forbidden");
    await expect(staff(2, "enter", v)).rejects.toThrow("invalid");
    await staff(1, "approve", { ...v, instruction: "Bay 3" });
    expect(await visitor("status", d)).toEqual({
      property: depot.name,
      reference: v.reference,
      status: "approved",
      instruction: "Bay 3",
      withdrawn: false,
    });
    const [approved] = await queue(2);
    expect(approved.entered_at).toBeNull();
    const result = await Promise.allSettled([
      staff(2, "enter", approved),
      staff(0, "enter", approved),
    ]);
    expect(result.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(
      (await db.query("select id from vms_mvp.\"VMS_MVP_visit_events\" where action='enter'")).rows,
    ).toHaveLength(1);
    const [inside] = await queue();
    await staff(2, "checkout", inside);
    await staff(1, "correct", { id: inside.id, note: "Internal note" });
    expect(await queue()).toEqual([]);
    expect(await visitor("status", d)).toMatchObject({ status: "checked_out", instruction: null });
    await db.exec("update vms_mvp.\"VMS_MVP_visits\" set closed_at=now()-interval '16 minutes'");
    await expect(visitor("status", d)).rejects.toThrow("missing_receipt");
  });
  it("handles phone-free arrivals, cancellation and withdrawn or declined visits", async () => {
    for (const op of ["cancel", "decline", "revoke"]) {
      await staff(2, "manual", { ...arrival, key: crypto.randomUUID() });
      let [v] = await queue();
      expect(v.source).toBe("staff");
      if (op === "revoke") {
        await staff(0, "approve", v);
        [v] = await queue();
      }
      if (op === "cancel") await expect(staff(2, "cancel", v)).rejects.toThrow("invalid");
      await staff(0, op, { ...v, note: "Duplicate" });
      expect(await queue()).toEqual([]);
      await expect(
        staff(0, "enter", { ...v, status: "declined", version: v.version + 1 }),
      ).rejects.toThrow();
    }
  });
  const passes = (op: string, d: object = {}, u = 1) => call(u, "passes", op, d);
  const vendor = {
    name: "Jo",
    company: "West",
    vehicle: "42",
    starts: "2020-01-01",
    ends: "2100-12-31",
  };
  it("permits repeat pass use only after closure and preserves occupied visits on revocation", async () => {
    await expect(passes("issue_pass", vendor, 2)).rejects.toThrow("forbidden");
    const p = (await passes("issue_pass", vendor)) as { id: string; code: string };
    await expect(passes("check_pass", p, 3)).rejects.toThrow("invalid_pass");
    const use = () => passes("use_pass", { code: p.code, key: crypto.randomUUID() }, 2);
    await use();
    await expect(use()).rejects.toThrow("invalid_pass");
    const [v] = await queue();
    expect(v).toMatchObject({
      source: "pass",
      name: vendor.name,
      status: "approved",
      pass_id: p.id,
      entered_at: null,
    });
    await staff(2, "enter", v);
    await staff(2, "checkout", (await queue())[0]);
    await use();
    await staff(2, "enter", (await queue())[0]);
    await passes("revoke_pass", p);
    expect((await queue())[0].status).toBe("on_site");
    await staff(2, "checkout", (await queue())[0]);
    await expect(use()).rejects.toThrow("invalid_pass");
    const next = (await passes("issue_pass", vendor)) as { code: string };
    await passes("use_pass", { code: next.code, key: crypto.randomUUID() }, 2);
    await passes("revoke_pass", next);
    expect(await queue()).toHaveLength(0);
    const expired = (await passes("issue_pass", { ...vendor, ends: "2021-02-01" })) as {
      code: string;
    };
    await expect(passes("check_pass", expired, 2)).rejects.toThrow("invalid_pass");
  });
  it("limits history by local arrival date, exports all pages and logs it", async () => {
    await db.exec(`insert into vms_mvp."VMS_MVP_visits"(workspace_id,request_key,name,purpose,vehicle,company,reason,source,status,requested_at,closed_at)
 select '${owner.workspace.id}',gen_random_uuid(),'Page Test','delivery','TX','Acme','','staff','cancelled',
 '2026-03-08T05:00:00Z'::timestamptz+i*interval '1 hour',now() from generate_series(-1,23)i`);
    const d = {
      from: "2026-03-08",
      to: "2026-03-08",
      purpose: "delivery",
      outcome: "cancelled",
      search: "page test",
    };
    const history = (u: number, op: string, page = 1) => call(u, "history", op, { ...d, page });
    await expect(history(2, "export")).rejects.toThrow("forbidden");
    expect(await history(3, "export")).toMatchObject({ total: 0 });
    expect(await history(1, "history")).toMatchObject({ total: 23, rows: { length: 20 } });
    expect(await history(1, "history", 2)).toMatchObject({ total: 23, rows: { length: 3 } });
    const result = (await history(1, "export", 2)) as { rows: object[] };
    expect(result.rows).toHaveLength(23);
    expect(result.rows[0]).not.toHaveProperty("request_key");
    expect(
      (
        await db.query(
          "select * from vms_mvp.\"VMS_MVP_audit_events\" where action='export' and detail='23'",
        )
      ).rows,
    ).toHaveLength(1);
  });
  it("rotates the sign without invalidating receipts or expiring overnight active visits", async () => {
    const d = {
      ...arrival,
      key: crypto.randomUUID(),
      code: owner.workspace.code,
      receipt: "b".repeat(64),
    };
    await visitor("arrive", d);
    await account(0, "rotate");
    await expect(visitor("gate", d)).rejects.toThrow("invalid_gate");
    expect(await visitor("status", d)).toMatchObject({ status: "waiting" });
    await staff(0, "approve", (await queue())[0]);
    await staff(2, "enter", (await queue())[0]);
    await staff(2, "manual", arrival);
    await staff(1, "decline", (await queue()).find((v) => v.status === "waiting")!);
    await account(0, "retention", { days: 30 });
    await db.exec(`update vms_mvp."VMS_MVP_visits" set requested_at=now()-interval '40 days',entered_at=now()-interval '2 days' where status='on_site';
 update vms_mvp.\"VMS_MVP_visits\" set closed_at=now()-interval '31 days' where closed_at is not null;
 select vms_mvp.cleanup()`);
    expect(await queue()).toHaveLength(1);
    expect(
      (await db.query('select * from vms_mvp."VMS_MVP_visits" where closed_at is not null')).rows,
    ).toHaveLength(0);
    expect((await db.query('select * from vms_mvp."VMS_MVP_visit_events"')).rows).toHaveLength(3);
  });
  it("rejects reads, writes and private subscriptions after staff removal", async () => {
    const { members } = (await account(0, "team")) as { members: Member[] };
    await staff(2, "manual", arrival);
    const listen = (user = 2, channel = owner.workspace.channel_id) =>
      db.transaction(async (tx) => {
        await tx.query("select set_config('test.actor',$1,true)", [users[user].id]);
        await tx.query("select set_config('test.topic',$1,true)", ["VMS_MVP:" + channel]);
        await tx.exec("set local role authenticated");
        return (await tx.query("select * from realtime.messages")).rows.length > 0;
      });
    expect(await listen()).toBe(true);
    expect(await listen(3)).toBe(false);
    await account(0, "remove", { id: members.find((m) => m.role === "guard")!.id });
    expect(await listen()).toBe(false);
    const next = ((await account(1, "session")) as Staff).workspace.channel_id;
    expect(next).not.toBe(owner.workspace.channel_id);
    expect(await listen(1)).toBe(false);
    expect(await listen(1, next)).toBe(true);
    expect(await listen(2, next)).toBe(false);
    await db.exec("truncate realtime.deliveries");
    await staff(0, "approve", (await queue())[0]);
    expect((await db.query("select * from realtime.deliveries")).rows).toEqual([
      { topic: "VMS_MVP:" + next, event: "changed", payload: {}, private: true },
    ]);

    await expect(queue(2)).rejects.toThrow("forbidden");
    await expect(staff(2, "checkout", (await queue())[0])).rejects.toThrow("forbidden");
  });

  it("keeps a decline reason out of visitor status and preserves the event after a correction", async () => {
    const d = { ...arrival, code: owner.workspace.code };
    await visitor("arrive", d);
    const [v] = await queue();
    await staff(1, "decline", { ...v, note: "Staff only" });
    expect(JSON.stringify(await visitor("status", d))).not.toContain("Staff only");
    const events = () =>
      call(0, "history", "events", { id: v.id }) as Promise<{ action: string; note: string }[]>;
    const original = await events();
    expect(original[1].note).toBe("Staff only");
    await staff(1, "correct", { id: v.id, note: "Followed up" });
    expect(await events()).toEqual([
      ...original,
      expect.objectContaining({ action: "correct", note: "Followed up" }),
    ]);
    await expect(staff(2, "correct", { id: v.id, note: "Oops" })).rejects.toThrow("forbidden");
  });
});

it("blocks additional active invitations to an existing staff member", async () => {
  await account(2, "accept", { token: await invite(2, "guard") });
  await expect(invite(2, "manager")).rejects.toThrow("already_on_team");
});
it("does not attach an edited retry to somebody else's arrival", async () => {
  const data = { ...arrival, code: owner.workspace.code };
  await visitor("arrive", data);
  await expect(visitor("arrive", { ...data, name: "Different person" })).rejects.toThrow(
    "request_changed",
  );
  expect(await queue()).toHaveLength(1);
});
it("does not reissue a closed receipt outside the grace period", async () => {
  const data = { ...arrival, code: owner.workspace.code };
  await visitor("arrive", data);
  await staff(0, "decline", (await queue())[0]);
  await db.exec("update vms_mvp.\"VMS_MVP_visits\" set closed_at=now()-interval '16 minutes'");
  await expect(visitor("arrive", data)).rejects.toThrow("missing_receipt");
});
it("requires the user to review a changed result count before export", async () => {
  const d = { from: "2026-01-01", to: "2026-01-01", expectedTotal: 1 };
  await expect(call(0, "history", "export", d)).rejects.toThrow("history_changed");
  expect(
    (await db.query("select * from vms_mvp.\"VMS_MVP_audit_events\" where action='export'")).rows,
  ).toEqual([]);
});

it("enforces role changes immediately and invalidates revoked invitations", async () => {
  const token = await invite(1, "manager");
  const pending = (await account(0, "team")) as { invites: { id: string }[] };
  expect(JSON.stringify(pending)).not.toContain(token);
  await account(0, "uninvite", { id: pending.invites[0].id });
  await expect(account(1, "accept", { token })).rejects.toThrow("bad_invite");
  await account(1, "accept", { token: await invite(1, "manager") });
  const { members } = (await account(0, "team")) as { members: Member[] };
  const id = members.find((m) => m.role === "manager")!.id;
  await account(0, "role", { id, role: "guard" });
  await staff(1, "manual", {
    ...arrival,
    role: "owner",
    source: "pass",
    status: "approved",
    creator: users[0].id,
    requested_at: "2000-01-01",
  });
  const [visit] = await queue(1);
  expect(visit).toMatchObject({
    source: "staff",
    status: "waiting",
    creator: users[1].id,
    approved_at: null,
  });
  expect(visit.requested_at).not.toContain("2000");
  await expect(staff(1, "approve", visit)).rejects.toThrow("forbidden");
  await expect(call(1, "history", "events", { id: visit.id })).rejects.toThrow("forbidden");
  await expect(account(0, "role", { id, role: "owner" })).rejects.toThrow("invalid");
  await account(0, "role", { id, role: "manager" });
  await staff(1, "approve", visit);
  expect((await queue())[0].status).toBe("approved");
});
it("isolates matching names, request keys, events and history across workspaces", async () => {
  await account(3, "setup", depot);
  await staff(0, "manual", arrival);
  await staff(3, "manual", arrival);
  const [a] = await queue(0),
    [b] = await queue(3);
  expect(a.id).not.toBe(b.id);
  expect(a.name).toBe(b.name);
  await staff(0, "decline", { ...a, note: "First site" });
  await staff(3, "cancel", { ...b, note: "Second site" });
  expect(await call(3, "history", "events", { id: a.id })).toEqual([]);
  expect(await call(0, "history", "events", { id: b.id })).toEqual([]);
  await expect(staff(3, "correct", { id: a.id, note: "Oops" })).rejects.toThrow("forbidden");
  expect(await call(0, "history", "export", { search: arrival.name })).toMatchObject({
    total: 1,
    rows: [{ id: a.id }],
  });
  expect(await call(3, "history", "history", { search: arrival.name })).toMatchObject({
    total: 1,
    rows: [{ id: b.id }],
  });
});
it("rolls back the state transition if appending its event fails", async () => {
  await staff(0, "manual", arrival);
  const [v] = await queue();
  await expect(staff(0, "approve", { ...v, note: "x".repeat(501) })).rejects.toThrow();
  expect(await queue()).toEqual([v]);
  expect(await call(0, "history", "events", { id: v.id })).toHaveLength(1);
});
it("keeps the tenant schema private and checks every callable entry point", async () => {
  const rows = await db.query<{ tablename: string; rowsecurity: boolean }>(
    "select tablename,rowsecurity from pg_tables where schemaname='vms_mvp'",
  );
  expect(rows.rows.length).toBeGreaterThanOrEqual(9);
  expect(rows.rows.filter((t) => !t.rowsecurity)).toEqual([]);
  for (const group of ["account", "public", "visits", "passes", "history"]) {
    await expect(call("anon", group, "session")).rejects.toThrow("permission denied");
  }
  await expect(
    db.transaction(async (tx) => {
      await tx.exec("set local role authenticated;select vms_mvp.cleanup()");
    }),
  ).rejects.toThrow("permission denied");
});

it("restores a committed request when the shared client budget is exhausted", async () => {
  const data = { ...arrival, code: owner.workspace.code };
  const first = await visitor("arrive", data);
  await db.query(
    "insert into vms_mvp.\"VMS_MVP_rate_limits\"(workspace_id,bucket,minute,hits) select $1,'client:local',date_trunc('minute',now())+ n*interval '1 minute',10 from generate_series(0,1) n on conflict(workspace_id,bucket,minute) do update set hits=10",
    [owner.workspace.id],
  );
  expect(await visitor("arrive", data)).toEqual(first);
  await expect(
    visitor("arrive", { ...data, key: crypto.randomUUID(), receipt: "f".repeat(64) }),
  ).rejects.toThrow("limited");
  expect(await queue()).toHaveLength(1);
});
it("rejects blank cancellation and correction notes even through a direct staff request", async () => {
  await staff(0, "manual", arrival);
  const [v] = await queue();
  for (const op of ["correct", "cancel"])
    await expect(staff(0, op, { ...v, note: " \t\n " })).rejects.toThrow();
  expect((await queue())[0].status).toBe("waiting");
  expect((await db.query('select action from vms_mvp."VMS_MVP_visit_events"')).rows).toEqual([
    { action: "request" },
  ]);
});
it("requires visible arrival details and finite pass dates at the database boundary", async () => {
  for (const field of ["name", "company", "vehicle"])
    await expect(staff(0, "manual", { ...arrival, [field]: "\t" })).rejects.toThrow();
  await expect(
    staff(0, "manual", { ...arrival, purpose: "meeting", reason: "\n" }),
  ).rejects.toThrow();
  const vendor = {
    name: "Jo",
    company: "West",
    vehicle: "",
    starts: "2026-01-01",
    ends: "2027-10-03",
  };
  for (const changes of [
    { company: "\n" },
    { name: "\t" },
    { ends: "infinity" },
    { starts: "-infinity" },
  ])
    await expect(call(0, "passes", "issue_pass", { ...vendor, ...changes })).rejects.toThrow();
});

it("resumes only the receipt's own gate until physical checkout, even on a stale form", async () => {
  const code = owner.workspace.code;
  const { workspace: other } = (await account(3, "setup", depot)) as Staff;
  await visitor("arrive", { ...arrival, code });
  const previous = arrival.receipt;
  expect(await visitor("resume", { code })).toEqual({ resume: false });
  expect(await visitor("resume", { code: other.code, previous })).toEqual({ resume: false });
  const stale = { ...arrival, code, previous, key: crypto.randomUUID(), receipt: "b".repeat(64) };
  for (const op of ["approve", "enter", "checkout"]) {
    expect(await visitor("resume", { code, previous })).toEqual({ resume: true });
    expect(await visitor("arrive", stale)).toEqual({ resume: true });
    expect(await queue()).toHaveLength(1);
    await staff(0, op, (await queue())[0]);
  }
  expect(await visitor("resume", { code, previous })).toEqual({ resume: false });
  await visitor("arrive", stale);
  expect((await queue())[0].status).toBe("waiting");
});

it("resubmits a withdrawn approval once, with fresh review and no old directions or staff notes", async () => {
  const code = owner.workspace.code;
  const { reference } = (await visitor("arrive", { ...arrival, code })) as { reference: string };
  const [original] = await queue();
  const retry = {
    previous: arrival.receipt,
    reference,
    receipt: "b".repeat(64),
    client: "local",
    name: "Changed",
    company: "Another",
    status: "approved",
    instruction: "Forged",
    key: crypto.randomUUID(),
  };
  await expect(visitor("resubmit", retry)).rejects.toThrow("conflict");
  await staff(0, "approve", { ...original, instruction: "Bay 4" });
  await expect(visitor("resubmit", retry)).rejects.toThrow("conflict");
  await staff(0, "revoke", { ...(await queue())[0], note: "Staff only" });
  expect(await visitor("resume", { code, previous: arrival.receipt })).toEqual({ resume: true });
  await expect(visitor("resubmit", { ...retry, previous: "0".repeat(64) })).rejects.toThrow(
    "conflict",
  );
  await expect(visitor("resubmit", { ...retry, reference: "other" })).rejects.toThrow("conflict");
  const next = await visitor("resubmit", retry);
  expect(next).not.toEqual({ reference });
  expect(await visitor("resubmit", retry)).toEqual(next);
  await expect(visitor("resubmit", { ...retry, receipt: "c".repeat(64) })).rejects.toThrow(
    "conflict",
  );
  const rows = await queue();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    status: "waiting",
    name: arrival.name,
    company: arrival.company,
    purpose: arrival.purpose,
    vehicle: arrival.vehicle,
    reason: arrival.reason,
    approved_at: null,
    entered_at: null,
    approver: null,
    instruction: null,
    source: "gate",
    withdrawn: false,
  });
  expect(await visitor("status", retry)).toEqual({
    ...(next as object),
    property: depot.name,
    status: "waiting",
    instruction: null,
    withdrawn: false,
  });
  expect(await call(0, "history", "events", { id: original.id })).toMatchObject([
    { action: "request" },
    { action: "approve" },
    { action: "revoke", note: "Staff only" },
  ]);
  expect(await call(0, "history", "events", { id: rows[0].id })).toMatchObject([
    { action: "request", instruction: null, note: null },
  ]);
  await db.exec(
    "update vms_mvp.\"VMS_MVP_visits\" set closed_at=now()-interval '16 minutes' where withdrawn",
  );
  await expect(visitor("resubmit", retry)).rejects.toThrow("conflict");
  expect(await visitor("resume", { code, previous: arrival.receipt })).toEqual({ resume: false });
});

it.each(["decline", "cancel", "checkout"])(
  "does not accept a resubmission after %s",
  async (op) => {
    const { reference } = (await visitor("arrive", { ...arrival, code: owner.workspace.code })) as {
      reference: string;
    };
    if (op === "checkout") {
      await staff(0, "approve", (await queue())[0]);
      await staff(0, "enter", (await queue())[0]);
    }
    await staff(0, op, { ...(await queue())[0], note: "Closed" });
    await expect(
      visitor("resubmit", {
        reference,
        previous: arrival.receipt,
        receipt: "b".repeat(64),
        client: "local",
      }),
    ).rejects.toThrow("conflict");
    expect(await queue()).toHaveLength(0);
  },
);
