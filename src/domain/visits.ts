import { z } from "zod";
export const purposes = ["delivery", "pickup", "contractor", "meeting", "other"] as const;
export const active = ["waiting", "approved", "on_site"] as const;
export const completed = ["checked_out", "declined", "cancelled"] as const;
export type Status = (typeof active)[number] | (typeof completed)[number];
export type Role = "owner" | "manager" | "guard";
export const labels: Record<Status, string> = {
  waiting: "Waiting",
  approved: "Approved",
  on_site: "On site",
  checked_out: "Checked out",
  declined: "Declined",
  cancelled: "Cancelled",
};
export const guidance: Record<Status, string> = {
  waiting: "Wait outside for approval.",
  approved: "Wait for the guard before entering.",
  on_site: "Entry recorded. Check out with the guard when you leave.",
  checked_out: "Visit complete. Safe travels!",
  declined: "Entry declined. Please contact gate staff.",
  cancelled: "Request closed. Contact gate staff if you need help.",
};
export const transitions = {
  approve: { from: ["waiting"], to: "approved", title: "Approve", manager: true },
  decline: { from: ["waiting"], to: "declined", title: "Decline", manager: true },
  enter: { from: ["approved"], to: "on_site", title: "Record entry", manager: false },
  revoke: { from: ["approved"], to: "declined", title: "Revoke approval", manager: true },
  cancel: { from: ["waiting", "approved"], to: "cancelled", title: "Cancel visit", manager: false },
  checkout: { from: ["on_site"], to: "checked_out", title: "Check out", manager: false },
} as const;
export type Action = keyof typeof transitions;
export function actionsFor(status: Status, role: Role) {
  return (Object.keys(transitions) as Action[]).filter((key) => {
    const rule = transitions[key];
    return (!rule.manager || role !== "guard") && (rule.from as readonly Status[]).includes(status);
  });
}
export const required = (purpose: string) => ({
  company: ["delivery", "pickup", "contractor"].includes(purpose),
  vehicle: ["delivery", "pickup"].includes(purpose),
  reason: ["meeting", "other"].includes(purpose),
});
const short = (max: number) => z.string().trim().max(max);
export const arrival = z
  .object({
    name: short(100).min(1, "Enter your name."),
    purpose: z.enum(purposes),
    company: short(100),
    vehicle: short(30),
    reason: short(120),
  })
  .superRefine((data, ctx) => {
    const rules = required(data.purpose);
    for (const key of ["company", "vehicle", "reason"] as const) {
      if (rules[key] && !data[key])
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Enter a " + key + " for this visit.",
        });
    }
  });
export type Arrival = z.infer<typeof arrival>;
export type Receipt = {
  reference: string;
  status: Status;
  instruction: string | null;
  withdrawn: boolean;
  property: string;
};
export type EventRow = {
  action: string;
  created_at: string;
  actor: string | null;
  note: string | null;
  instruction: string | null;
};
export type Visit = Arrival &
  Omit<Receipt, "property"> & {
    id: string;
    version: number;
    source: "gate" | "staff" | "pass";
    pass_id: string | null;
    requested_at: string;
    approved_at: string | null;
    entered_at: string | null;
    closed_at: string | null;
    exited_at: string | null;
    approver: string | null;
    entry_staff: string | null;
    exit_staff: string | null;
  };
export function minutes(from: string | null, to: string | null) {
  if (!from || !to) return "";
  return Math.floor((Date.parse(to) - Date.parse(from)) / 60000);
}
export function overdue(visit: Pick<Visit, "status" | "entered_at">, now: number) {
  return (
    visit.status === "on_site" &&
    !!visit.entered_at &&
    now - Date.parse(visit.entered_at) >= 86400000
  );
}
