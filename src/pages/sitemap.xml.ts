import type { APIRoute } from 'astro';
import { SITE_CONFIG } from '../config/site';
import { loadAllGuides, loadAllTools } from '../lib/catalog';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = async ({ site }) => {
  const [tools, guides] = await Promise.all([loadAllTools(), loadAllGuides()]);
  const baseUrl = (site?.toString() ?? SITE_CONFIG.siteUrl).replace(/\/+$/, '');
  const latestToolDate = tools[0]?.created_at.slice(0, 10);
  const latestGuideDate = guides[0]?.published_at.slice(0, 10);
  const latestDate =
    [latestToolDate, latestGuideDate].filter(Boolean).sort().pop() ??
    new Date().toISOString().slice(0, 10);

  const entries = [
    `  <url>\n    <loc>${escapeXml(`${baseUrl}/`)}</loc>\n    <lastmod>${escapeXml(latestDate)}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(`${baseUrl}/guides/`)}</loc>\n    <lastmod>${escapeXml(latestGuideDate ?? latestDate)}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(`${baseUrl}/pro/`)}</loc>\n    <lastmod>${escapeXml(latestDate)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(`${baseUrl}/boardroom/`)}</loc>\n    <lastmod>${escapeXml(latestDate)}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.7</priority>\n  </url>`,
    ...tools.map((tool) => {
      const lastmod = tool.created_at.slice(0, 10);
      return `  <url>\n    <loc>${escapeXml(`${baseUrl}/tools/${tool.slug}/`)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
    }),
    ...guides.map((guide) => {
      const lastmod = guide.published_at.slice(0, 10);
      return `  <url>\n    <loc>${escapeXml(`${baseUrl}/guides/${guide.slug}/`)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`;
    }),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
