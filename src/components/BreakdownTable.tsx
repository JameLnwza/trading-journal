'use client';

import type { Breakdown } from '@/lib/metrics';
import { fmtFactor, fmtPct, fmtR } from '@/lib/metrics';
import { MiniBar } from './charts';
import { useI18n } from './LangProvider';
import { toneClass } from './ui';

/**
 * One backtest slice. `minTrades` greys out rows with too little data — a 100%
 * win rate over two trades is noise, and showing it as a headline is worse
 * than showing nothing.
 */
export function BreakdownTable({
  rows,
  nameHeader,
  minTrades = 5,
  emptyLabel,
}: {
  rows: Breakdown[];
  nameHeader?: string;
  minTrades?: number;
  emptyLabel?: string;
}) {
  const { t } = useI18n();

  if (rows.length === 0) {
    return (
      <p className="py-3 text-sm text-ink-3">
        {emptyLabel ?? t('No data in this period.', '这段时间没有数据。')}
      </p>
    );
  }

  const maxAbsR = Math.max(...rows.map((r) => Math.abs(r.stats.netR)), 1e-6);

  return (
    <div className="scroll-x -mx-1">
      <table className="w-full min-w-[520px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line-soft text-left">
            <th className="px-1 pb-2 font-medium text-ink-3">{nameHeader ?? t('Group', '分组')}</th>
            <th className="px-1 pb-2 text-right font-medium text-ink-3">{t('N', '笔数')}</th>
            <th className="px-1 pb-2 text-right font-medium text-ink-3">{t('Win%', '胜率')}</th>
            <th className="px-1 pb-2 text-right font-medium text-ink-3">{t('Net R', '净 R')}</th>
            <th className="px-1 pb-2 text-right font-medium text-ink-3">{t('Avg R', '平均 R')}</th>
            <th className="px-1 pb-2 text-right font-medium text-ink-3">{t('PF', '盈亏比')}</th>
            <th className="w-24 px-1 pb-2" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const thin = row.stats.total < minTrades;
            return (
              <tr
                key={row.key}
                className={`border-b border-line-soft transition-colors last:border-0 hover:bg-surface-2/60 ${thin ? 'opacity-45' : ''}`}
              >
                <td className="px-1 py-2 font-medium">
                  {row.label}
                  {thin && (
                    <span className="ml-1.5 text-xs font-normal text-ink-3">
                      {t('thin', '样本少')}
                    </span>
                  )}
                </td>
                <td className="num px-1 py-2 text-right text-ink-2">{row.stats.total}</td>
                <td className="num px-1 py-2 text-right text-ink-2">
                  {fmtPct(row.stats.winRate)}
                </td>
                <td className={`num px-1 py-2 text-right font-semibold ${toneClass(row.stats.netR)}`}>
                  {fmtR(row.stats.netR, 1)}
                </td>
                <td className={`num px-1 py-2 text-right ${toneClass(row.stats.avgR)}`}>
                  {fmtR(row.stats.avgR)}
                </td>
                <td className="num px-1 py-2 text-right text-ink-2">
                  {fmtFactor(row.stats.profitFactor)}
                </td>
                <td className="px-1 py-2">
                  <MiniBar value={row.stats.netR} max={maxAbsR} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
