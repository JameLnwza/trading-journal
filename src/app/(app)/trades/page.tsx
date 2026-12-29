'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/components/LangProvider';
import { RangePicker } from '@/components/RangePicker';
import { ViewSwitch } from '@/components/ViewSwitch';
import { EmptyState, ErrorBox, Loading, RBadge, toneClass } from '@/components/ui';
import { downloadCsv, tradesToCsv } from '@/lib/csv';
import { WEEKDAYS, WEEKDAYS_ZH, formatDateShort, resolveRange } from '@/lib/dates';
import { useRefData, useStoredRange, useTrades } from '@/lib/hooks';
import { labelOf } from '@/lib/i18n';
import { computeStats, fmtR } from '@/lib/metrics';
import { OUTCOMES, type Outcome, type TradeWithTags } from '@/lib/types';

type OutcomeFilter = 'all' | 'win' | 'loss' | 'breakeven';
type RuleFilter = 'all' | 'followed' | 'broke';

export default function TradesPage() {
  const [rangeKey, setRangeKey] = useStoredRange();
  const { data: trades, loading, error } = useTrades(rangeKey);
  const { data: ref } = useRefData();
  const { t } = useI18n();

  const [outcome, setOutcome] = useState<OutcomeFilter>('all');
  const [rules, setRules] = useState<RuleFilter>('all');
  const [strategyId, setStrategyId] = useState('');
  const [symbol, setSymbol] = useState('');

  const symbols = useMemo(
    () => [...new Set(trades.map((tr) => tr.symbol))].sort(),
    [trades],
  );

  const filtered = useMemo(
    () =>
      trades.filter((tr) => {
        if (outcome !== 'all' && tr.outcome !== outcome) return false;
        if (rules === 'followed' && !tr.followed_rules) return false;
        if (rules === 'broke' && tr.followed_rules) return false;
        if (strategyId && tr.strategy_id !== strategyId) return false;
        if (symbol && tr.symbol !== symbol) return false;
        return true;
      }),
    [trades, outcome, rules, strategyId, symbol],
  );

  const days = useMemo(() => {
    const byDate = new Map<string, TradeWithTags[]>();
    for (const tr of filtered) {
      const list = byDate.get(tr.trade_date);
      if (list) list.push(tr);
      else byDate.set(tr.trade_date, [tr]);
    }
    return [...byDate].map(([date, list]) => ({ date, trades: list }));
  }, [filtered]);

  const strategyName = (id: string | null) =>
    id ? ref.strategies.find((s) => s.id === id)?.name : undefined;

  function exportCsv() {
    const range = resolveRange(rangeKey);
    const stamp = range.from ? `${range.from}_${range.to}` : 'all';
    downloadCsv(`trades_${stamp}.csv`, tradesToCsv(filtered, ref));
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('Trades', '交易')}</h1>
        <span className="text-sm text-ink-3">
          {t(
            `${filtered.length} of ${trades.length}`,
            filtered.length === trades.length
              ? `${trades.length} 笔`
              : `${trades.length} 笔中的 ${filtered.length} 笔`,
          )}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <ViewSwitch current="list" />
          <button
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="btn btn-ghost"
          >
            {t('Export CSV', '导出 CSV')}
          </button>
        </div>
      </header>

      <RangePicker value={rangeKey} onChange={setRangeKey} />

      <div className="flex flex-wrap gap-2">
        <select
          className="field w-auto"
          value={outcome}
          onChange={(e) => setOutcome(e.target.value as OutcomeFilter)}
        >
          <option value="all">{t('All outcomes', '全部结果')}</option>
          <option value="win">{t('Wins', '盈利')}</option>
          <option value="loss">{t('Losses', '亏损')}</option>
          <option value="breakeven">{t('Breakeven', '保本')}</option>
        </select>

        <select
          className="field w-auto"
          value={rules}
          onChange={(e) => setRules(e.target.value as RuleFilter)}
        >
          <option value="all">{t('All discipline', '全部纪律')}</option>
          <option value="followed">{t('Followed rules', '守规则')}</option>
          <option value="broke">{t('Broke rules', '违规')}</option>
        </select>

        <select
          className="field w-auto"
          value={strategyId}
          onChange={(e) => setStrategyId(e.target.value)}
        >
          <option value="">{t('All strategies', '全部策略')}</option>
          {ref.strategies.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          className="field w-auto"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
        >
          <option value="">{t('All symbols', '全部品种')}</option>
          {symbols.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {error != null && <ErrorBox error={error} />}

      {loading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t('No trades here', '没有交易')}
          hint={t(
            'Change the period or filters, or log your first trade for this range.',
            '换一个时间段或筛选条件,或者记录这段时间的第一笔交易。',
          )}
          action={
            <Link href="/trades/new" className="btn btn-primary">
              {t('Journal', '记一笔')}
            </Link>
          }
        />
      ) : (
        <div className="card divide-y divide-line">
          {days.map(({ date, trades: list }) => (
            <section key={date} className="md:grid md:grid-cols-[9.5rem_minmax(0,1fr)]">
              <DayHeading date={date} trades={list} />
              <ul className="divide-y divide-line-soft px-2 pb-2 md:py-2 md:pl-0">
                {list.map((tr) => (
                  <TradeRow key={tr.id} trade={tr} strategy={strategyName(tr.strategy_id)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function DayHeading({ date, trades }: { date: string; trades: TradeWithTags[] }) {
  const { lang, t } = useI18n();
  const { netR, scored } = computeStats(trades);
  const weekday = (lang === 'zh' ? WEEKDAYS_ZH : WEEKDAYS)[
    new Date(`${date}T00:00:00Z`).getUTCDay()
  ];
  return (
    <div className="flex items-baseline gap-2 px-4 pb-1 pt-3.5 md:flex-col md:gap-0.5 md:py-4 md:pl-5">
      <h2 className="num text-sm font-semibold">{formatDateShort(date, lang)}</h2>
      <p className="text-xs text-ink-3">
        {weekday} · {t(`${trades.length} trade${trades.length === 1 ? '' : 's'}`, `${trades.length} 笔`)}
      </p>
      {scored > 0 && (
        <p className={`num ml-auto text-sm font-semibold md:ml-0 md:mt-1 ${toneClass(netR)}`}>
          {fmtR(netR)}
        </p>
      )}
    </div>
  );
}

function TradeRow({ trade, strategy }: { trade: TradeWithTags; strategy?: string }) {
  const { t } = useI18n();
  return (
    <li>
      <Link
        href={`/trades/${trade.id}`}
        className="flex items-center gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-surface-2"
      >
        <span className="num w-5 shrink-0 text-xs text-ink-3">#{trade.seq_no}</span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold">{trade.symbol}</span>
            <span className="text-xs font-medium text-ink-2">
              {trade.direction === 'long' ? t('Long', '多') : t('Short', '空')}
            </span>
            {strategy && <span className="text-xs text-ink-3">{strategy}</span>}
            {!trade.followed_rules && (
              <span className="rounded bg-loss-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold text-loss">
                {t('Rule break', '违规')}
              </span>
            )}
            {!trade.in_plan && (
              <span className="rounded bg-warn-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold text-warn">
                {t('Off plan', '计划外')}
              </span>
            )}
          </div>
          {trade.setup_notes && (
            <p className="mt-0.5 truncate text-xs text-ink-3">{trade.setup_notes}</p>
          )}
        </div>

        {trade.r_multiple == null && trade.outcome ? (
          <OutcomeTag outcome={trade.outcome} />
        ) : (
          <RBadge r={trade.r_multiple} />
        )}
      </Link>
    </li>
  );
}

/** Stands in for the R badge on trades logged without prices. */
function OutcomeTag({ outcome }: { outcome: Outcome }) {
  const { lang } = useI18n();
  const cls =
    outcome === 'win'
      ? 'bg-win-soft text-win'
      : outcome === 'loss'
        ? 'bg-loss-soft text-loss'
        : 'bg-surface-2 text-ink-3';
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${cls}`}>
      {labelOf(OUTCOMES, outcome, lang)}
    </span>
  );
}
