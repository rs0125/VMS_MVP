import type { NextConfig } from "next";
import { vercelOrigin } from "./src/server/wag-config.mjs";

if (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development") {
  process.env.NEXT_PUBLIC_SITE_ORIGIN = vercelOrigin(process.env);
}

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  logging: { incomingRequests: false },
  experimental: { cpus: 2, useTypeScriptCli: false },
  async redirects() {
    if (process.env.VMS_DEMO_ONLY !== "1") return [];
    return [
      {
        source:
          "/:area(app|visit|auth|setup|join|g|signup|login|forgot-password|reset-password)/:path*",
        destination: "/#sample",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        source:
          "/:area(app|visit|api|auth|setup|join|g|signup|login|forgot-password|reset-password)/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};
export default config;
