'use client';

import './globals.css';
import { ErrorFallback } from '@/components/ErrorFallback';

// Last resort when the root layout itself fails; it replaces <html>, so it
// brings its own. It renders outside the language provider, so it stays English.
export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="px-4">
          <ErrorFallback {...props} />
        </main>
      </body>
    </html>
  );
}
