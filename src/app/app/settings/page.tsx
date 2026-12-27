import { Settings } from "@/features/staff/settings";
import { showcase } from "@/server/wag-config.mjs";
export const metadata = { title: "Settings" };
export default function Page() {
  return <Settings demo={showcase()} />;
}
