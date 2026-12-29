'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useI18n } from '@/components/LangProvider';
import { ObservationForm } from '@/components/ObservationForm';
import { ErrorBox, Loading } from '@/components/ui';
import { useRefData } from '@/lib/hooks';

function NewObservation() {
  const { t } = useI18n();
  const params = useSearchParams();
  const { data: ref, loading, error, reload } = useRefData();

  // Opened from a plan day or a trade, the form starts on that day / trade.
  const date = params.get('date');
  const defaults = {
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    tradeId: params.get('trade') ?? undefined,
  };

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight">
          {t('Record an observation', '记录现象')}
        </h1>
        <p className="mt-0.5 text-sm text-ink-3">
          {t(
            'Something the market did that you want to count. It does not touch your trade log.',
            '记下盘面上值得统计的现象。不会影响交易日志。',
          )}
        </p>
      </header>

      {error != null && <ErrorBox error={error} />}
      {loading ? (
        <Loading />
      ) : (
        <ObservationForm ref={ref} observation={null} defaults={defaults} onRefChanged={reload} />
      )}
    </div>
  );
}

export default function NewObservationPage() {
  return (
    <Suspense fallback={<Loading />}>
      <NewObservation />
    </Suspense>
  );
}
