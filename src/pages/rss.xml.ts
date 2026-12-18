import type { APIRoute } from 'astro';
import { SITE_CONFIG } from '../config/site';
import { buildRssXml, loadAllGuides, loadAllTools } from '../lib/catalog';

export const GET: APIRoute = async ({ site }) => {
  const [tools, guides] = await Promise.all([loadAllTools(), loadAllGuides()]);
  const siteUrl = site?.toString() ?? SITE_CONFIG.siteUrl;
  const xml = buildRssXml(tools, siteUrl, guides);

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
