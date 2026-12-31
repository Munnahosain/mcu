'use client';

import { useEffect } from 'react';

export default function GlobalError({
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
    console.error('[global-error]', digest ? { digest } : 'Unhandled application error');
  }, [digest]);

  return (
    <html lang="en">
      <head>
        <title>MCUSTOCK AI — Unexpected error</title>
      </head>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#09100b',
          color: '#dce5dc',
          fontFamily: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '440px',
            borderRadius: '16px',
            border: '1px solid #3c4a41',
            backgroundColor: '#161d18',
            padding: '32px',
            textAlign: 'center',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#47e49e',
            }}
          >
            MCUSTOCK AI
          </p>
          <h1 style={{ margin: '12px 0 0', fontSize: '24px', fontWeight: 800 }}>
            Something went wrong
          </h1>
          <p style={{ margin: '12px 0 0', fontSize: '14px', lineHeight: 1.5, color: '#bbcabf' }}>
            The app ran into an unexpected error. Try reloading this view to continue.
          </p>
          {digest ? (
            <p style={{ margin: '16px 0 0', fontSize: '12px', color: '#859489', fontFamily: 'ui-monospace, monospace' }}>
              Reference: {digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: '24px',
              border: 0,
              borderRadius: '999px',
              backgroundColor: '#47e49e',
              color: '#003822',
              fontSize: '14px',
              fontWeight: 700,
              padding: '10px 24px',
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
