import { labels, type Arrival, type Status } from "@/domain/visits";
import { quote } from "@/domain/history";
import { demoVisitors, visitorExample } from "@/domain/examples.mjs";

export const defaults = {
  property: "Riverbend Distribution",
  directions: "Park in the waiting area before checking in.",
  note: "Proceed to Bay 3",
  visitor: {
    ...visitorExample,
    company: "Kaveri Logistics",
    purpose: "delivery",
    reason: "",
  } satisfies Arrival,
};
export const stages = [
  "Gate setup",
  "Check-in",
  "Approval",
  "Entry",
  "Checkout",
  "History",
] as const;
export type Outcome = "checked_out" | "declined" | "withdrawn";
export const times = {
  requested: "8:02 AM",
  approved: "8:04 AM",
  entered: "8:08 AM",
  exited: "8:45 AM",
};

export function sampleRecord(step: number, visitor: Arrival, outcome: Outcome) {
  const status: Status =
    step < 3
      ? "waiting"
      : step === 3
        ? "approved"
        : step === 4
          ? "on_site"
          : outcome === "checked_out"
            ? "checked_out"
            : "declined";
  const withdrawn = step === 5 && outcome === "withdrawn";
  const approved = step >= 3 && (status !== "declined" || withdrawn);
  const entered = status === "on_site" || status === "checked_out";
  const events = [
    ["Requested", times.requested],
    ...(approved ? [["Approved", times.approved]] : []),
    ...(entered ? [["Entered", times.entered]] : []),
    ...(status === "checked_out" ? [["Checked out", times.exited]] : []),
    ...(status === "declined"
      ? [withdrawn ? ["Approval withdrawn", "8:06 AM"] : ["Declined", times.approved]]
      : []),
  ];
  const row = [
    visitor.name,
    visitor.purpose[0].toUpperCase() + visitor.purpose.slice(1),
    times.requested,
    approved ? times.approved : "",
    entered ? times.entered : "",
    status === "checked_out" ? times.exited : "",
    withdrawn ? "Withdrawn" : labels[status],
  ];
  return { status, withdrawn, row, events };
}

export const columns = [
  "Visitor",
  "Purpose",
  "Requested",
  "Approved",
  "Entered",
  "Exited",
  "Status",
];
export const otherVisits = [
  [demoVisitors[1].name, "Meeting", "8:52 AM", "", "", "", "Waiting"],
  [demoVisitors[2].name, "Pickup", "8:36 AM", "8:38 AM", "8:43 AM", "", "On site"],
  [demoVisitors[3].name, "Contractor", "7:15 AM", "7:21 AM", "7:25 AM", "8:00 AM", "Checked out"],
];
export function sampleCsv(rows: string[][]) {
  return [columns, ...rows].map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
}
