import { z } from "zod";
import type { Role } from "./visits";

export const property = z.object({
  name: z.string().trim().min(1).max(100),
  street: z.string().trim().min(1).max(160),
  city: z.string().trim().min(1).max(80),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Use a two-letter state code."),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}(-\d{4})?$/, "Enter a US ZIP code."),
  timezone: z.string().refine((zone) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
      return zone.includes("/");
    } catch {
      return false;
    }
  }, "Confirm the property time zone."),
  instructions: z.string().trim().max(240),
});
export type Property = z.infer<typeof property>;
export type Workspace = Property & {
  id: string;
  channel_id: string;
  retention: number;
  code: string | null;
};
export type Session = { email: string; role: Role | null; workspace: Workspace | null };
export type Staff = Session & { role: Role; workspace: Workspace };
export type Member = { id: string; role: Role; email: string };
export type Invite = Member & { expires_at: string };
export const vendorPass = z
  .object({
    name: z.string().trim().min(1, "Enter a vendor name.").max(100),
    company: z.string().trim().min(1, "Enter a company.").max(100),
    vehicle: z.string().trim().max(30).default(""),
    starts: z.iso.date("Enter a valid start date."),
    ends: z.iso.date("Enter a valid end date."),
  })
  .refine(({ starts, ends }) => starts <= ends, "The end date must be on or after the start date.");
export type Pass = {
  id: string;
  name: string;
  company: string;
  vehicle: string;
  code: string;
  starts: string;
  ends: string;
  issuer?: string;
  revoked_at: string | null;
};
