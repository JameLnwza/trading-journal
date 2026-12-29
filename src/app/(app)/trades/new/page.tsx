'use client';

import { useI18n } from '@/components/LangProvider';
import { TradeForm } from '@/components/TradeForm';
import { ErrorBox, Loading } from '@/components/ui';
import { useRefData } from '@/lib/hooks';

export default function NewTradePage() {
  const { data: ref, loading, error, reload } = useRefData();
  const { t } = useI18n();

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight">{t('Journal a trade', '记录一笔交易')}</h1>
        <p className="mt-0.5 text-sm text-ink-3">
          {t('Plan, execution, discipline, mindset, result.', '计划、执行、纪律、心态、结果。')}
        </p>
      </header>

      {error != null && <ErrorBox error={error} />}
      {loading ? <Loading /> : <TradeForm ref={ref} trade={null} onRefChanged={reload} />}
    </div>
  );
}
