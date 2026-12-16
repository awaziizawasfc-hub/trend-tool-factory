import type { APIRoute } from 'astro';
import { buildRegistryJson, loadAllTools } from '../lib/catalog';

export const GET: APIRoute = async () => {
  const tools = await loadAllTools();
  const json = buildRegistryJson(tools);

  return new Response(json, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
