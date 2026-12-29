'use client';

import { ErrorFallback } from '@/components/ErrorFallback';

// Renders inside the app layout, so the nav stays usable.
export default function AppError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorFallback {...props} />;
}
