import { expect, it, describe } from "vitest";
import { arrival, actionsFor, overdue, minutes, completed, purposes } from "@/domain/visits";
import { returnPath, gateUrl } from "@/domain/config";
import { property } from "@/domain/property";
const base = {
  name: " Pat ",
  vehicle: " 61A ",
  company: " ACME ",
  reason: " Drew ",
  purpose: "delivery",
};
describe("arrival validation", () => {
  it("normalizes and strips untrusted fields", () => {
    expect(arrival.parse({ ...base, role: "owner" })).toEqual({
      name: "Pat",
      vehicle: "61A",
      company: "ACME",
      reason: "Drew",
      purpose: "delivery",
    });
  });
  it.each(purposes)("enforces required fields for %s", (purpose) => {
    for (const field of ["vehicle", "company", "reason"]) {
      const optional =
        field === "reason"
          ? ["delivery", "pickup", "contractor"]
          : field === "company"
            ? ["other", "meeting"]
            : ["other", "meeting", "contractor"];
      expect(arrival.safeParse({ ...base, purpose, [field]: "   " }).success).toBe(
        optional.includes(purpose),
      );
    }
  });
  it.each([
    ["name", 100],
    ["vehicle", 30],
    ["company", 100],
    ["reason", 120],
  ] as const)("limits %s", (field, max) => {
    expect(arrival.safeParse({ ...base, [field]: "x".repeat(max) }).success).toBe(true);
    expect(arrival.safeParse({ ...base, [field]: "x".repeat(max + 1) }).success).toBe(false);
  });
});
it("keeps approval separate from entry and enforces the guard UI", () => {
  expect(actionsFor("waiting", "guard")).toEqual(["cancel"]);
  expect(actionsFor("waiting", "manager")).toEqual(["approve", "decline", "cancel"]);
  expect(actionsFor("approved", "guard")).toEqual(["enter", "cancel"]);
  expect(actionsFor("approved", "manager")).toEqual(["enter", "revoke", "cancel"]);
  for (const status of completed) expect(actionsFor(status, "owner")).toEqual([]);
});
it("counts real elapsed minutes and flags overnight visits only at 24 hours", () => {
  const entered_at = "2026-11-01T01:05:00-04:00";
  expect(minutes(entered_at, "2026-11-01T01:05:00-05:00")).toEqual(60);
  expect(minutes(entered_at, null)).toBe("");
  const visit = { status: "on_site", entered_at } as const;
  expect(overdue(visit, Date.parse(entered_at) + 86399999)).toBe(false);
  expect(overdue(visit, Date.parse(entered_at) + 86400000)).toBe(true);
});
it("permits only known internal return paths", () => {
  const invite = "/join/" + "f".repeat(64);
  expect(returnPath(invite)).toBe(invite);
  for (const path of [
    "//bad.com",
    "/\\bad",
    "/join/bad",
    "/app?redirect=evil",
    "/setup/../bad",
    null,
  ])
    expect(returnPath(path)).toBe("/app");
  expect(gateUrl("a/b")).toMatch(/\/g\/a%2Fb$/);
});
it("requires a valid property time zone and ZIP", () => {
  const data = {
    name: "Depot",
    street: "1 Main",
    city: "Miami",
    state: "fl",
    zip: "33101",
    timezone: "America/New_York",
    instructions: "",
  };
  expect(property.parse(data).state).toBe("FL");
  expect(property.safeParse({ ...data, timezone: "Bad/Timezone" }).success).toBe(false);
  expect(property.safeParse({ ...data, zip: "123" }).success).toBe(false);
});
