/** The public address of the site, for robots.txt and the sitemap. */
export function siteUrl() {
  const set = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  return (set || "http://localhost:3000").replace(/\/$/, "");
}
