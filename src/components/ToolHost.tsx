import { Component, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { loadToolComponent } from '../lib/tool-loader';

export interface ToolHostProps {
  slug: string;
  title: string;
}

interface BoundaryState {
  error: string | null;
}

class ToolErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(err: Error): BoundaryState {
    return { error: err.message || 'Unexpected tool runtime error.' };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          className="rounded-lg border border-[var(--color-destructive)] bg-[var(--color-card)] p-6 text-sm text-[var(--color-destructive-text)]"
        >
          <p className="font-semibold">Tool workspace failed to render</p>
          <p className="mt-1">{this.state.error}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Dynamically mounts a client-only tool module keyed by `slug`.
 */
export default function ToolHost({ slug, title }: ToolHostProps) {
  const [LoadedComponent, setLoadedComponent] = useState<ComponentType | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadedComponent(null);
    setLoadError(null);

    loadToolComponent(slug)
      .then((comp) => {
        if (cancelled) return;
        if (!comp) {
          setLoadError(`No tool module found for slug "${slug}".`);
          return;
        }
        setLoadedComponent(() => comp);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load tool module.');
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loadError) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-[var(--color-destructive)] bg-[var(--color-card)] p-6 text-sm text-[var(--color-destructive-text)]"
      >
        <p className="font-semibold">Unable to load {title}</p>
        <p className="mt-1">{loadError}</p>
      </div>
    );
  }

  if (!LoadedComponent) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-6 text-sm text-[var(--color-muted-foreground)]"
      >
        Loading {title} interactive workspace...
      </div>
    );
  }

  return (
    <ToolErrorBoundary>
      <LoadedComponent />
    </ToolErrorBoundary>
  );
}
