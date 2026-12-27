import type { MetadataRoute } from "next";
import { product } from "@/domain/config";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: product,
    short_name: product,
    start_url: process.env.VMS_DEMO_ONLY === "1" ? "/" : "/app",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ff5900",
    icons: [192, 512].map((size) => ({
      src: "/icon-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    })),
  };
}
