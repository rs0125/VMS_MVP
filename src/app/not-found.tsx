import Link from "next/link";
import { Brand } from "@/components/brand";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="narrow stack unavailable-page">
      <Brand />
      <h1>Page not found</h1>
      <p>Check the address. If you scanned a gate sign, ask staff for the current link.</p>
      <Link className="button" href="/">
        Back to home
      </Link>
    </main>
  );
}
