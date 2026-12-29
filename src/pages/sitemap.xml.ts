import type { APIRoute } from "astro";
import { getPublications, publicationPath } from "../lib/publications";
import { getReleases, releasePath, releaseUpdated } from "../lib/releases";
import { publicRoutes, siteUrl } from "../lib/site";

export const GET: APIRoute = async () => {
  const lastmod = new Date().toISOString();
  const urls = publicRoutes
    .map((route) => {
      const loc =
        route.path === "/" ? `${siteUrl}/` : `${siteUrl}${route.path}`;
      return `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${route.changeFrequency}</changefreq>
    <priority>${route.priority}</priority>
  </url>`;
    })
    .concat(
      (await getPublications()).map(
        (entry) => `  <url>
    <loc>${siteUrl}${publicationPath(entry)}</loc>
    <lastmod>${(entry.data.updated ?? entry.data.date).toISOString()}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`,
      ),
    )
    .concat(
      (await getReleases()).map(
        (entry) => `  <url>
    <loc>${siteUrl}${releasePath(entry)}</loc>
    <lastmod>${releaseUpdated(entry).toISOString()}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`,
      ),
    )
    .join("\n");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
