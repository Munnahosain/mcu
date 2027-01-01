'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest =
    error instanceof Error && 'digest' in error && typeof error.digest === 'string'
      ? error.digest
      : null;

  useEffect(() => {
    console.error('[app-error]', digest ? { digest } : 'Unhandled route error');
  }, [digest]);

  return (
    <main className="flex min-h-[70vh] w-full items-center justify-center bg-background px-4 py-16 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-foreground/15 bg-foreground/[0.03] p-8 text-center">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          Something went wrong
        </p>
        <h1 className="mt-3 text-2xl font-black tracking-tight">
          We hit an unexpected error
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-foreground/65">
          Please try again. If the problem keeps happening, return to your workspace or contact support.
        </p>
        {digest ? (
          <p className="mt-4 font-mono text-xs text-foreground/45">
            Reference: {digest}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-black transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <Link
            href="/"
            className="rounded-full border border-foreground/20 px-5 py-2.5 text-sm font-semibold text-foreground hover:border-primary hover:text-primary"
          >
            Go home
          </Link>
        </div>
      </div>
    </main>
  );
}
