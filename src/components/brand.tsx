import Link from "next/link";
import { product, support } from "@/domain/config";

export function Brand({ label }: { label?: string }) {
  return (
    <Link className="brand" href="/">
      <svg width="36" height="32" viewBox="0 0 36 32" fill="currentColor" aria-hidden="true">
        <path d="M1 10.2 31.8 1l2.1 6.9L1 17.7zM1 20l8-2.4V31H1zm24-7.2 8-2.4V31h-8z" />
        <path d="m13 16.4 8-2.4v17h-8z" />
      </svg>
      {label ? <span>{label}</span> : product}
    </Link>
  );
}
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <Brand />
        <nav aria-label="Product">
          <strong>Product</strong>
          <Link href="/#sample">Sample visit</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/#log">Shift log</Link>
        </nav>
        <nav aria-label="Help">
          <strong>Help</strong>
          <Link href="/#faq">FAQs</Link>
          <a href={"mailto:" + support}>{support}</a>
        </nav>
        <nav aria-label="Legal">
          <strong>Legal</strong>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </div>
    </footer>
  );
}
