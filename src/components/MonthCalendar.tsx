'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { WEEKDAYS, WEEKDAYS_ZH, addDays, addMonths, formatMonth, monthStart, today } from '@/lib/dates';
import { computeStats, fmtMoney, fmtMoneyCompact, fmtPct, fmtR } from '@/lib/metrics';
import type { TradeWithTags } from '@/lib/types';
import { useI18n } from './LangProvider';

export type CalUnit = 'R' | '$';


function dow(dateStr: string): number {
  return new Date(dateStr + 'T00:00:00Z').getUTCDay();
}

/** Six rows of seven days, Sunday-first, covering the month plus spill days. */
function buildGrid(anchor: string): string[][] {
  const first = monthStart(anchor);
  let cur = addDays(first, -dow(first));
  const weeks: string[][] = [];
  for (let w = 0; w < 6; w++) {
    const row: string[] = [];
    for (let d = 0; d < 7; d++) {
      row.push(cur);
      cur = addDays(cur, 1);
    }
    weeks.push(row);
  }
  return weeks;
}

/** The date span the grid for `anchor` will display — used to fetch trades. */
export function calendarGridRange(anchor: string): { from: string; to: string } {
  const grid = buildGrid(anchor);
  return { from: grid[0][0], to: grid[5][6] };
}

function toneOf(net: number, hasData: boolean): 'win' | 'loss' | 'flat' {
  if (!hasData || Math.abs(net) < 1e-9) return 'flat';
  return net > 0 ? 'win' : 'loss';
}

export function MonthCalendar({
  trades,
  month,
  onMonthChange,
  unit,
  onUnitChange,
  loading = false,
}: {
  trades: TradeWithTags[];
  month: string;
  onMonthChange: (anchor: string) => void;
  unit: CalUnit;
  onUnitChange: (u: CalUnit) => void;
  loading?: boolean;
}) {
  const router = useRouter();
  const { lang, t } = useI18n();
  const grid = useMemo(() => buildGrid(month), [month]);
  const days = (n: number) => t(`${n} day${n === 1 ? '' : 's'}`, `${n} 天`);

  const byDay = useMemo(() => {
    const m = new Map<string, TradeWithTags[]>();
    for (const t of trades) {
      const list = m.get(t.trade_date);
      if (list) list.push(t);
      else m.set(t.trade_date, [t]);
    }
    return m;
  }, [trades]);

  const netOf = (ts: TradeWithTags[]): number => {
    const s = computeStats(ts);
    return unit === 'R' ? s.netR : s.netPnl;
  };
  const labelOf = (ts: TradeWithTags[]): string => {
    const s = computeStats(ts);
    return unit === 'R' ? fmtR(s.netR, 1) : fmtMoney(s.netPnl);
  };

  const monthKey = month.slice(0, 7);
  const monthTrades = useMemo(
    () => trades.filter((tr) => tr.trade_date.slice(0, 7) === monthKey),
    [trades, monthKey],
  );
  const monthNet = netOf(monthTrades);
  const monthDays = new Set(monthTrades.map((tr) => tr.trade_date)).size;

  const todayStr = today();
  const thisMonth = monthStart(todayStr);

  return (
    <div className="space-y-3">
      {/* Month navigation + unit toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center">
          <button
            type="button"
            className="btn btn-ghost px-2.5"
            aria-label={t('Previous month', '上个月')}
            onClick={() => onMonthChange(addMonths(month, -1))}
          >
            ‹
          </button>
          <span className="num min-w-[9rem] text-center text-sm font-semibold">
            {formatMonth(month, lang)}
          </span>
          <button
            type="button"
            className="btn btn-ghost px-2.5"
            aria-label={t('Next month', '下个月')}
            onClick={() => onMonthChange(addMonths(month, 1))}
          >
            ›
          </button>
        </div>

        {month !== thisMonth && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onMonthChange(thisMonth)}
          >
            {t('This month', '本月')}
          </button>
        )}

        <div className="ml-auto flex items-center gap-2.5">
          <span className="text-xs text-ink-3">
            {days(monthDays)} ·{' '}
            <b
              className={`num ${
                monthNet > 0 ? 'text-win' : monthNet < 0 ? 'text-loss' : 'text-ink-2'
              }`}
            >
              {labelOf(monthTrades)}
            </b>
          </span>
          <div className="flex gap-1">
            {(['$', 'R'] as CalUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                className="chip w-8 justify-center"
                data-on={unit === u}
                aria-pressed={unit === u}
                onClick={() => onUnitChange(u)}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && <p className="text-xs text-ink-3">{t('Loading…', '加载中…')}</p>}

      {/* Phones get seven compact columns with no sideways scroll; the weekly
          column and the per-day detail appear from md up. */}
      <div className="space-y-1">
        {/* Weekday header */}
        <div className="grid grid-cols-7 gap-1 md:grid-cols-[repeat(7,1fr)_5rem]">
          {(lang === 'zh' ? WEEKDAYS_ZH : WEEKDAYS).map((d) => (
            <div
              key={d}
              className="pb-1 text-center text-[0.6875rem] font-semibold uppercase tracking-wide text-ink-3"
            >
              {d}
            </div>
          ))}
          <div className="hidden pb-1 text-center text-[0.6875rem] font-semibold uppercase tracking-wide text-ink-3 md:block">
            {t('Weekly', '周汇总')}
          </div>
        </div>

        {grid.map((row, wi) => {
          const weekTrades = row.flatMap((d) => byDay.get(d) ?? []);
          const weekNet = netOf(weekTrades);
          const weekTone = toneOf(weekNet, weekTrades.length > 0);
          const weekToneText =
            weekTone === 'win' ? 'text-win' : weekTone === 'loss' ? 'text-loss' : 'text-ink-3';
          const tradingDays = row.filter((d) => (byDay.get(d)?.length ?? 0) > 0).length;

          return (
            <div key={wi}>
              <div className="grid grid-cols-7 gap-1 md:grid-cols-[repeat(7,1fr)_5rem]">
                {row.map((date) => {
                  const inMonth = date.slice(0, 7) === monthKey;
                  const dayTrades = byDay.get(date) ?? [];
                  const has = dayTrades.length > 0;
                  const stats = has ? computeStats(dayTrades) : null;
                  const dayNet = unit === 'R' ? (stats?.netR ?? 0) : (stats?.netPnl ?? 0);
                  const tone = toneOf(dayNet, has);
                  const isToday = date === todayStr;

                  return (
                    <button
                      key={date}
                      type="button"
                      disabled={!inMonth && !has}
                      onClick={() => router.push(`/plans/${date}`)}
                      className={[
                        'flex min-h-[3.25rem] min-w-0 flex-col overflow-hidden rounded-lg border p-1 text-left transition-colors md:min-h-[5.25rem] md:p-1.5',
                        inMonth ? '' : 'opacity-40',
                        tone === 'win'
                          ? 'border-win/40 bg-win-soft/50'
                          : tone === 'loss'
                            ? 'border-loss/40 bg-loss-soft/50'
                            : 'border-line bg-surface',
                        isToday ? 'ring-1 ring-accent ring-offset-1 ring-offset-canvas' : '',
                        inMonth || has ? 'hover:border-ink-3' : 'cursor-default',
                      ].join(' ')}
                    >
                      <span
                        className={`num self-end text-[0.6875rem] ${
                          isToday ? 'font-bold text-accent' : 'text-ink-3'
                        }`}
                      >
                        {Number(date.slice(8, 10))}
                      </span>

                      {has && stats && (
                        <span className="mt-auto block min-w-0">
                          <span
                            className={`num block truncate text-[0.6875rem] font-semibold leading-tight md:text-sm ${
                              tone === 'win'
                                ? 'text-win'
                                : tone === 'loss'
                                  ? 'text-loss'
                                  : 'text-ink-2'
                            }`}
                          >
                            {unit === 'R' ? (
                              fmtR(stats.netR, 1)
                            ) : (
                              <>
                                <span className="md:hidden">{fmtMoneyCompact(stats.netPnl)}</span>
                                <span className="hidden md:inline">{fmtMoney(stats.netPnl)}</span>
                              </>
                            )}
                          </span>
                          <span className="hidden text-[0.625rem] leading-tight text-ink-3 md:block">
                            {t(`${stats.total} trade${stats.total === 1 ? '' : 's'}`, `${stats.total} 笔`)}
                          </span>
                          <span className="hidden text-[0.625rem] leading-tight text-ink-3 md:block">
                            {t(`${fmtPct(stats.winRate)} win`, `胜率 ${fmtPct(stats.winRate)}`)}
                          </span>
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Weekly summary */}
                <div
                  className={`hidden flex-col justify-center rounded-lg border px-2 py-1 md:flex ${
                    tradingDays === 0
                      ? 'border-line-soft'
                      : weekTone === 'win'
                        ? 'border-win/30'
                        : weekTone === 'loss'
                          ? 'border-loss/30'
                          : 'border-line'
                  }`}
                >
                  <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-ink-3">
                    {t(`Week ${wi + 1}`, `第 ${wi + 1} 周`)}
                  </span>
                  <span className={`num text-xs font-semibold ${weekToneText}`}>
                    {labelOf(weekTrades)}
                  </span>
                  <span className="text-[0.625rem] text-ink-3">{days(tradingDays)}</span>
                </div>
              </div>

              {/* No weekly column on phones: the week's total sits under its row. */}
              {tradingDays > 0 && (
                <p className="flex items-center justify-end gap-1.5 px-1 pt-0.5 text-[0.6875rem] text-ink-3 md:hidden">
                  <span className="font-semibold uppercase tracking-wide">
                    {t(`Week ${wi + 1}`, `第 ${wi + 1} 周`)}
                  </span>
                  <b className={`num ${weekToneText}`}>{labelOf(weekTrades)}</b>
                  <span>· {days(tradingDays)}</span>
                </p>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-ink-3">
        {unit === '$'
          ? t(
              'Uses the P&L you enter on each trade. Switch to R for days where P&L is blank.',
              '使用每笔交易填写的盈亏。盈亏没填的日子请切换到 R。',
            )
          : t(
              'R is computed from entry, stop and exit — always populated. Tap a day for its plan and trades.',
              'R 由入场、止损、出场价计算。点击某天查看当天的计划和交易。',
            )}
      </p>
    </div>
  );
}
