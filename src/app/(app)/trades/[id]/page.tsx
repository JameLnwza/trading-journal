'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useI18n } from '@/components/LangProvider';
import { PhenomenonTag, ResultBadge } from '@/components/ObservationViews';
import { TradeForm } from '@/components/TradeForm';
import { EmptyState, ErrorBox, Loading, RBadge } from '@/components/ui';
import { loadObservationsForTrade, loadTrade } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { useRefData } from '@/lib/hooks';
import type { ObservationWithTrade, TradeWithTags } from '@/lib/types';

export default function EditTradePage() {
  const params = useParams<{ id: string }>();
  const { data: ref, loading: refLoading, error: refError, reload: reloadRef } = useRefData();

  const { lang, t } = useI18n();

  const [trade, setTrade] = useState<TradeWithTags | null>(null);
  const [observations, setObservations] = useState<ObservationWithTrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadTrade(params.id)
      .then((tr) => !cancelled && setTrade(tr))
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));
    // Secondary: the trade page still works if observations can't be loaded.
    loadObservationsForTrade(params.id)
      .then((rows) => !cancelled && setObservations(rows))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  if (loading || refLoading) return <Loading />;
  if (error != null || refError != null) return <ErrorBox error={error ?? refError} />;
  if (!trade) {
    return (
      <EmptyState
        title={t('Trade not found', '找不到这笔交易')}
        hint={t('It may have been deleted.', '可能已被删除。')}
        action={
          <Link href="/trades" className="btn btn-ghost">
            {t('Back to trades', '返回交易列表')}
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-xl font-semibold tracking-tight">
          {trade.symbol}{' '}
          <span className={trade.direction === 'long' ? 'text-win' : 'text-loss'}>
            {trade.direction === 'long' ? t('Long', '多') : t('Short', '空')}
          </span>
        </h1>
        <RBadge r={trade.r_multiple} />
        <span className="text-sm text-ink-3">
          {formatDate(trade.trade_date, lang)} ·{' '}
          {t(`trade #${trade.seq_no} of that day`, `当天第 ${trade.seq_no} 笔`)}
        </span>
      </header>

      <div className="mb-4 flex flex-wrap items-center gap-1.5 text-sm">
        <span className="text-ink-3">{t('Phenomena:', '现象:')}</span>
        {observations.map((o) => (
          <Link
            key={o.id}
            href={`/observations/${o.id}`}
            className="inline-flex items-center gap-1 transition-opacity hover:opacity-75"
          >
            <PhenomenonTag phenomenon={ref.phenomena.find((p) => p.id === o.phenomenon_id)} />
            <ResultBadge result={o.result} />
          </Link>
        ))}
        <Link
          href={`/observations/new?date=${trade.trade_date}&trade=${trade.id}`}
          className="text-xs text-accent hover:underline"
        >
          {t('+ Record a phenomenon on this trade', '+ 记录这笔交易里的现象')}
        </Link>
      </div>

      <TradeForm ref={ref} trade={trade} onRefChanged={reloadRef} />
    </div>
  );
}
