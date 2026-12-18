import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, Terminal } from 'lucide-react';
import { CATEGORY_LABELS, TOOL_CATEGORIES, type ToolCategory } from '../config/site';
import type { ToolMeta } from '../lib/schemas';

export interface ToolDirectoryProps {
  tools: ToolMeta[];
}

function matchesSearch(tool: ToolMeta, query: string): boolean {
  if (!query) {
    return true;
  }
  const haystack = [
    tool.slug,
    tool.title,
    tool.summary,
    tool.problem_summary,
    ...tool.keywords,
  ];
  return haystack.some((field) => field.toLowerCase().includes(query));
}

function formatUtcDate(isoString: string): string {
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) {
    return isoString;
  }
  return new Date(parsed).toISOString().slice(0, 10);
}

/**
 * Interactive client-side tool catalog with keyword search and category filters.
 */
export default function ToolDirectory({ tools }: ToolDirectoryProps) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ToolCategory>('all');

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tool of tools) {
      counts.set(tool.category, (counts.get(tool.category) ?? 0) + 1);
    }
    return counts;
  }, [tools]);

  const filteredTools = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return tools.filter((tool) => {
      if (selectedCategory !== 'all' && tool.category !== selectedCategory) {
        return false;
      }
      return matchesSearch(tool, normalizedQuery);
    });
  }, [tools, query, selectedCategory]);

  const hasActiveFilters = query.trim().length > 0 || selectedCategory !== 'all';

  return (
    <section aria-label="Tool directory" className="space-y-6">
      <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="tool-search"
              className="mb-1.5 block text-sm font-medium text-[var(--color-card-foreground)]"
            >
              Search tools by name, problem, or keyword
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
              />
              <input
                id="tool-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. vram, gguf, gpu, roi, kv-cache, ollama..."
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] py-2.5 pl-9 pr-3 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] ui-transition focus:border-[var(--color-accent)]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm text-[var(--color-muted-foreground)]">
            <SlidersHorizontal aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span aria-live="polite" className="font-mono-data">
              {filteredTools.length} of {tools.length} {tools.length === 1 ? 'tool' : 'tools'}
            </span>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter by category"
          className="mt-4 flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ui-transition ${
              selectedCategory === 'all'
                ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                : 'border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]'
            }`}
          >
            All ({tools.length})
          </button>

          {TOOL_CATEGORIES.map((category) => {
            const count = categoryCounts.get(category) ?? 0;
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(category)}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium ui-transition ${
                  active
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                    : 'border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]'
                }`}
              >
                {CATEGORY_LABELS[category]} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {filteredTools.length === 0 ? (
        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-8 text-center">
          <Terminal
            aria-hidden="true"
            className="mx-auto mb-3 h-7 w-7 text-[var(--color-muted-foreground)]"
          />
          <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
            No matching tools found
          </h2>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            {tools.length === 0
              ? 'No tools have been shipped to the catalog yet.'
              : 'Try clearing your search query or switching to All categories.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCategory('all');
              }}
              className="mt-4 rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-[var(--color-on-accent)] ui-transition hover:bg-[var(--color-accent-hover)]"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTools.map((tool) => (
            <li
              key={tool.slug}
              className="flex min-w-0 flex-col justify-between rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-5 ui-transition hover:border-[var(--color-accent)]"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="rounded bg-[var(--color-muted)] px-2.5 py-0.5 font-medium text-[var(--color-foreground)]">
                    {CATEGORY_LABELS[tool.category]}
                  </span>
                  <span className="font-mono-data text-xs text-[var(--color-accent)]">
                    Score {tool.ideation_score}/100
                  </span>
                </div>

                <h2 className="mt-3 text-lg font-semibold leading-snug text-[var(--color-card-foreground)]">
                  <a
                    href={`/tools/${tool.slug}`}
                    className="ui-transition hover:text-[var(--color-accent)]"
                  >
                    {tool.title}
                  </a>
                </h2>

                <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                  {tool.summary}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {tool.keywords.slice(0, 4).map((kw) => (
                    <span
                      key={kw}
                      className="rounded border border-[var(--color-border-subtle)] px-2 py-0.5 text-xs text-[var(--color-muted-foreground)]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3.5 text-sm">
                <time
                  dateTime={tool.created_at}
                  className="font-mono-data text-xs text-[var(--color-muted-foreground)]"
                >
                  {formatUtcDate(tool.created_at)}
                </time>
                <a
                  href={`/tools/${tool.slug}`}
                  className="font-semibold text-[var(--color-accent)] ui-transition hover:text-[var(--color-accent-hover)]"
                >
                  Launch tool
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
