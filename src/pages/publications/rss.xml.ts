import type { APIRoute } from "astro";
import { getPublications, publicationPath } from "../../lib/publications";
import { siteName, siteUrl } from "../../lib/site";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const GET: APIRoute = async () => {
  const entries = await getPublications();
  const feedUrl = `${siteUrl}/publications/rss.xml`;

  const items = entries
    .map((entry) => {
      const link = `${siteUrl}${publicationPath(entry)}`;
      return `    <item>
      <title>${escapeXml(entry.data.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <description>${escapeXml(entry.data.description)}</description>
      <pubDate>${entry.data.date.toUTCString()}</pubDate>
      <category>${entry.data.type}</category>
      <category>${entry.data.project}</category>
    </item>`;
    })
    .join("\n");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${siteName} publications</title>
    <link>${siteUrl}/publications</link>
    <description>Articles, announcements, and papers from ${siteName}.</description>
    <language>en-us</language>
    <atom:link href="${feedUrl}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;

  return new Response(body, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
};
