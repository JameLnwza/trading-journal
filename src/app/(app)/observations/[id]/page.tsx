'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useI18n } from '@/components/LangProvider';
import { ObservationForm } from '@/components/ObservationForm';
import { EmptyState, ErrorBox, Loading } from '@/components/ui';
import { loadObservation } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { useRefData } from '@/lib/hooks';
import type { ObservationWithTrade } from '@/lib/types';

export default function EditObservationPage() {
  const params = useParams<{ id: string }>();
  const { lang, t } = useI18n();
  const { data: ref, loading: refLoading, error: refError, reload: reloadRef } = useRefData();

  const [obs, setObs] = useState<ObservationWithTrade | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadObservation(params.id)
      .then((o) => !cancelled && setObs(o))
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  if (loading || refLoading) return <Loading />;
  if (error != null || refError != null) return <ErrorBox error={error ?? refError} />;
  if (!obs) {
    return (
      <EmptyState
        title={t('Observation not found', '找不到这条观察')}
        hint={t('It may have been deleted.', '可能已被删除。')}
        action={
          <Link href="/observations" className="btn btn-ghost">
            {t('Back to observations', '返回现象观察')}
          </Link>
        }
      />
    );
  }

  const phenomenon = ref.phenomena.find((p) => p.id === obs.phenomenon_id);

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-xl font-semibold tracking-tight">
          {phenomenon?.name ?? t('Observation', '观察')}
        </h1>
        <span className="text-sm text-ink-3">
          {formatDate(obs.observed_on, lang)}
          {obs.observed_time && ` · ${obs.observed_time.slice(0, 5)}`}
        </span>
        {obs.trade && (
          <Link href={`/trades/${obs.trade.id}`} className="text-sm text-accent hover:underline">
            {t('Open linked trade', '查看关联交易')}
          </Link>
        )}
      </header>

      <ObservationForm ref={ref} observation={obs} onRefChanged={reloadRef} />
    </div>
  );
}
