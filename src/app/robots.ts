import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/privacy", "/terms"],
      disallow: [
        "/api/",
        "/app",
        "/join/",
        "/visit",
        "/g/",
        "/auth/",
        "/setup",
        "/login",
        "/signup",
        "/forgot-password",
        "/reset-password",
      ],
    },
  };
}
