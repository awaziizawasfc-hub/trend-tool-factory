import type { APIRoute } from 'astro';
import { SITE_CONFIG } from '../config/site';
import { loadAllTools } from '../lib/catalog';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = async ({ site }) => {
  const tools = await loadAllTools();
  const baseUrl = (site?.toString() ?? SITE_CONFIG.siteUrl).replace(/\/+$/, '');
  const latestDate =
    tools.length > 0
      ? tools[0].created_at.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  const entries = [
    `  <url>\n    <loc>${escapeXml(`${baseUrl}/`)}</loc>\n    <lastmod>${escapeXml(latestDate)}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(`${baseUrl}/boardroom/`)}</loc>\n    <lastmod>${escapeXml(latestDate)}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.7</priority>\n  </url>`,
    ...tools.map((tool) => {
      const lastmod = tool.created_at.slice(0, 10);
      return `  <url>\n    <loc>${escapeXml(`${baseUrl}/tools/${tool.slug}/`)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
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
