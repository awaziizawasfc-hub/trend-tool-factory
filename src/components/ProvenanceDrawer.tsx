import { SITE_CONFIG } from '../config/site';
import type { ToolMeta } from '../lib/schemas';

export interface ProvenanceDrawerProps {
  tool: ToolMeta;
}

const RUBRIC_ROWS: Array<{
  key: keyof ToolMeta['rubric_breakdown'];
  label: string;
  max: number;
}> = [
  { key: 'real_pain', label: 'Real developer pain', max: 25 },
  { key: 'client_fit', label: '100% client-side fit', max: 20 },
  { key: 'uniqueness', label: 'Uniqueness & clarity', max: 20 },
  { key: 'shareability_seo', label: 'Shareability & SEO', max: 20 },
  { key: 'monetization', label: 'Sponsor & utility pull', max: 15 },
];

/**
 * Renders the collapsible AI provenance, ideation rubric breakdown, and build log for a tool.
 */
export default function ProvenanceDrawer({ tool }: ProvenanceDrawerProps) {
  const feedbackHref = `${SITE_CONFIG.feedbackUrl}?title=${encodeURIComponent(
    `[tool:${tool.slug}] Feedback or issue`,
  )}`;

  return (
    <section
      data-testid="provenance-drawer"
      aria-label="AI Provenance and Build Log"
      className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--color-card-foreground)]">
            AI Provenance &amp; Build Log
          </h2>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            Source thread, ideation scoring ({tool.ideation_score}/100), and autonomous build notes.
          </p>
        </div>

        <a
          href={tool.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2 text-sm font-medium text-[var(--color-foreground)] ui-transition hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
        >
          Source discussion ({tool.source_platform})
        </a>
      </div>

      <details className="mt-4 border-t border-[var(--color-border-subtle)] pt-4">
        <summary className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-accent)] ui-transition hover:text-[var(--color-accent-hover)]">
          Inspect rubric breakdown &amp; build log
        </summary>

        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--color-card-foreground)]">
                Problem summary
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                {tool.problem_summary}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[var(--color-card-foreground)]">
                Why selected
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                {tool.why_selected}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[var(--color-card-foreground)]">
                Build notes
              </h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-[var(--color-muted-foreground)]">
                {tool.build_notes.map((note, index) => (
                  <li key={`${index}-${note.slice(0, 16)}`}>{note}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--color-card-foreground)]">
                  Ideation rubric breakdown
                </h3>
                <span className="font-mono-data text-sm font-semibold text-[var(--color-accent)]">
                  {tool.ideation_score} / 100
                </span>
              </div>

              <dl className="mt-3 space-y-2.5">
                {RUBRIC_ROWS.map((row) => {
                  const val = tool.rubric_breakdown[row.key];
                  return (
                    <div
                      key={row.key}
                      className="flex items-center justify-between rounded border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-3 py-2 text-sm"
                    >
                      <dt className="text-[var(--color-muted-foreground)]">{row.label}</dt>
                      <dd className="font-mono-data font-medium text-[var(--color-foreground)]">
                        {val} / {row.max}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-3 text-sm">
              <span className="text-[var(--color-muted-foreground)]">
                Found an edge case or bug?
              </span>
              <a
                href={feedbackHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--color-accent)] underline underline-offset-4 ui-transition hover:text-[var(--color-accent-hover)]"
              >
                Open a GitHub issue
              </a>
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
