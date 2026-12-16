import type { ComponentType } from 'react';

export interface ToolModule {
  default: ComponentType;
}

const toolModules = import.meta.glob<ToolModule>('../tools/*/index.tsx');

const SLUG_PATH_REGEX = /^\.\.\/tools\/([a-z0-9]+(?:-[a-z0-9]+)*)\/index\.tsx$/;

const loadersBySlug = new Map<string, () => Promise<ToolModule>>();

for (const [modulePath, loader] of Object.entries(toolModules)) {
  const match = SLUG_PATH_REGEX.exec(modulePath);
  if (match) {
    loadersBySlug.set(match[1], loader);
  }
}

/**
 * Returns sorted tool slugs discovered in `src/tools/<slug>/index.tsx`.
 */
export function getRegisteredToolSlugs(): string[] {
  return Array.from(loadersBySlug.keys()).sort();
}

/**
 * Checks whether a dynamic tool module is registered for the given slug.
 */
export function hasToolModule(slug: string): boolean {
  return loadersBySlug.has(slug);
}

/**
 * Dynamically loads the React component default export for a tool slug.
 */
export async function loadToolComponent(slug: string): Promise<ComponentType | null> {
  const loader = loadersBySlug.get(slug);
  if (!loader) {
    return null;
  }
  const mod = await loader();
  return mod.default ?? null;
}
