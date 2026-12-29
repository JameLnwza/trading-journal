'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/components/LangProvider';
import { RangePicker } from '@/components/RangePicker';
import { EmptyState, ErrorBox, Loading } from '@/components/ui';
import { loadPlans } from '@/lib/data';
import { formatDate, resolveRange, today } from '@/lib/dates';
import { useStoredRange } from '@/lib/hooks';
import { labelOf } from '@/lib/i18n';
import { BIASES, type DailyPlan } from '@/lib/types';

export default function PlansPage() {
  const [rangeKey, setRangeKey] = useStoredRange('journal.plans.range', 'this_month');
  const [plans, setPlans] = useState<DailyPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const { lang, t } = useI18n();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const range = resolveRange(rangeKey);
    loadPlans(range.from, range.to)
      .then((rows) => !cancelled && setPlans(rows))
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [rangeKey]);

  const todayStr = today();
  const hasToday = plans.some((p) => p.plan_date === todayStr);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('Pre-market plans', '盘前计划')}</h1>
        <Link href={`/plans/${todayStr}`} className="btn btn-primary ml-auto">
          {hasToday ? t("Open today's plan", '打开今天的计划') : t("Write today's plan", '写今天的计划')}
        </Link>
      </header>

      <p className="text-sm leading-relaxed text-ink-3">
        {t(
          'Write the plan before the session. Every trade that day is linked to it automatically, which is what makes the in-plan versus off-plan comparison possible.',
          '开盘前写好计划。当天的每笔交易都会自动关联到它,这样才能比较计划内和计划外的交易。',
        )}
      </p>

      <RangePicker value={rangeKey} onChange={setRangeKey} />

      {error != null && <ErrorBox error={error} />}

      {loading ? (
        <Loading />
      ) : plans.length === 0 ? (
        <EmptyState
          title={t('No plans written in this period', '这段时间没有写计划')}
          action={
            <Link href={`/plans/${todayStr}`} className="btn btn-primary">
              {t("Write today's plan", '写今天的计划')}
            </Link>
          }
        />
      ) : (
        <ul className="card divide-y divide-line-soft overflow-hidden">
          {plans.map((p) => (
            <li key={p.id}>
              <Link
                href={`/plans/${p.plan_date}`}
                className="block px-4 py-3 transition-colors hover:bg-surface-2 md:px-5"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-sm font-semibold">{formatDate(p.plan_date, lang)}</span>
                  {p.bias && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[0.6875rem] font-semibold ${
                        p.bias === 'bull'
                          ? 'bg-win-soft text-win'
                          : p.bias === 'bear'
                            ? 'bg-loss-soft text-loss'
                            : 'bg-surface-2 text-ink-3'
                      }`}
                    >
                      {labelOf(BIASES, p.bias, lang)}
                    </span>
                  )}
                  {p.max_trades != null && (
                    <span className="num text-xs text-ink-3">
                      {t(`max ${p.max_trades} trades`, `最多 ${p.max_trades} 笔`)}
                    </span>
                  )}
                  {p.followed_plan === false && (
                    <span className="rounded bg-warn-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold text-warn">
                      {t('Deviated', '偏离计划')}
                    </span>
                  )}
                </div>
                {p.notes && <p className="mt-1 truncate text-xs text-ink-3">{p.notes}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
