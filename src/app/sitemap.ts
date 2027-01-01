import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

/** The public pages. Anything behind sign-in stays out. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/pricing", "/tools", "/download", "/docs", "/blog", "/support"].map((path) => ({ url: `${siteUrl()}${path}` }));
}
