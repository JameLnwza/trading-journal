'use client';

import { ErrorFallback } from '@/components/ErrorFallback';

// Pages outside the app layout, e.g. /login.
export default function RootError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="px-4">
      <ErrorFallback {...props} />
    </main>
  );
}
