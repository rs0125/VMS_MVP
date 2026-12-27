import { test, expect } from "@playwright/test";
import { startDatabase } from "./database.mjs";

// Hold the first transaction open until PostgreSQL confirms that a second
// backend is waiting on it. Concurrent JS requests alone cannot prove this.
async function overlap(db, first, second) {
  let pending;
  const winner = await db.asUser(first.user, async (tx) => {
    const [{ pid }] = await tx`select pg_backend_pid() as pid`;
    const result = await db.rpc(tx, first.group, first.op, first.data);
    pending = db.call(second.user, second.group, second.op, second.data).then(
      (value) => ({ value }),
      (error) => ({ error }),
    );
    await expect
      .poll(async () => {
        const rows = await db.sql`select pid from pg_stat_activity
        where datname=current_database() and ${pid}=any(pg_blocking_pids(pid))`;
        return rows.length;
      })
      .toBe(1);
    return result;
  });
  return [winner, await pending];
}

test("two guards serialize on entry and write just one event", async () => {
  const db = await startDatabase();
  try {
    await db.call(2, "visits", "manual", {
      key: crypto.randomUUID(),
      name: "Avery",
      purpose: "meeting",
      company: "",
      vehicle: "",
      reason: "Check in",
    });
    const [waiting] = await db.call(0, "visits", "queue");
    await db.call(1, "visits", "approve", waiting);
    const [approved] = await db.call(0, "visits", "queue");
    const attempt = { group: "visits", op: "enter", data: approved };
    const [first, second] = await overlap(db, { ...attempt, user: 2 }, { ...attempt, user: 3 });
    expect(first).toEqual({ status: "on_site" });
    expect(second.error?.message).toBe("conflict");
    const events = await db.call(0, "history", "events", { id: approved.id });
    expect(events.filter((event) => event.action === "enter")).toHaveLength(1);
  } finally {
    await db.close();
  }
});

test("an overlapping arrival retry creates one visit and charges both limits once", async () => {
  const db = await startDatabase();
  try {
    const request = {
      group: "public",
      op: "arrive",
      user: "public",
      data: {
        code: db.workspace.code,
        key: crypto.randomUUID(),
        client: "local",
        receipt: "e".repeat(64),
        name: "Casey",
        purpose: "delivery",
        company: "Demo",
        vehicle: "TX 1",
        reason: "",
      },
    };
    const [first, second] = await overlap(db, request, request);
    expect(second.value).toEqual(first);
    expect(await db.call(0, "visits", "queue")).toHaveLength(1);
    const counters = await db.sql`select hits from vms_mvp."VMS_MVP_rate_limits"`;
    expect(counters.map((row) => row.hits)).toEqual([1, 1]);
  } finally {
    await db.close();
  }
});

test("simultaneous resubmissions with different secrets create one waiting ticket", async () => {
  const db = await startDatabase();
  try {
    const arrival = {
      code: db.workspace.code,
      key: crypto.randomUUID(),
      client: "test",
      receipt: "1".repeat(64),
      name: "Jo",
      purpose: "delivery",
      company: "Freight",
      vehicle: "TX 1",
      reason: "",
    };
    const { reference } = await db.call("public", "public", "arrive", arrival);
    const queue = () => db.call(0, "visits", "queue");
    await db.call(0, "visits", "approve", (await queue())[0]);
    await db.call(0, "visits", "revoke", (await queue())[0]);
    const resubmit = (secret) => ({
      group: "public",
      op: "resubmit",
      user: "public",
      data: { reference, previous: arrival.receipt, receipt: secret.repeat(64), client: "test" },
    });
    const [first, second] = await overlap(db, resubmit("2"), resubmit("3"));
    expect(second.error?.message).toBe("conflict");
    expect(await queue()).toMatchObject([
      { reference: first.reference, status: "waiting", entered_at: null },
    ]);
    const counters =
      await db.sql`select sum(hits)::int as hits from vms_mvp."VMS_MVP_rate_limits" group by bucket`;
    expect(counters.map((row) => row.hits)).toEqual([2, 2]);
  } finally {
    await db.close();
  }
});
