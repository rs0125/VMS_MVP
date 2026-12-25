import { Install } from "@/components/install";
import type { Metadata, Viewport } from "next";
import { origin, product } from "@/domain/config";
import "@fontsource-variable/inter";
import "./globals.css";
const description =
  "Replace your paper gate register with a printed QR sign, a live arrival queue and a timestamped record of entry and departure.";
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: {
    default: product + " | Visitor check-in for staffed gates",
    template: "%s | " + product,
  },
  description,
  openGraph: { title: product, description, type: "website", images: ["/icon-512.png"] },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Install />
        {children}
      </body>
    </html>
  );
}
