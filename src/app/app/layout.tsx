import { StaffShell } from "@/features/staff/shell";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
