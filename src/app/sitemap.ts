import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://sportstrade-os.vercel.app";
  const routes = [
    "",
    "/imports",
    "/b2b",
    "/inventory",
    "/wms",
    "/governance",
    "/case-studies",
    "/login",
    "/privacy",
    "/accessibility",
  ];
  return routes.map((r) => ({
    url: `${baseUrl}${r}`,
    lastModified: new Date("2026-12-23T22:00:00.000Z"),
    changeFrequency: "weekly",
    priority: r === "" ? 1 : 0.8,
  }));
}
