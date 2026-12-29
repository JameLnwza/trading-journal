import { describe, expect, it } from 'vitest';
import { makeTrade, scored } from '@/test/factories';
import {
  EMPTY_STATS,
  breakdownBy,
  breakdownByTags,
  byPrevOutcome,
  bySequence,
  bySession,
  byWeekday,
  computeStats,
  disciplineSplit,
  equityCurve,
  excursionInsight,
  fmtFactor,
  fmtMoney,
  fmtMoneyCompact,
  fmtPct,
  fmtR,
  inferOutcome,
} from './metrics';

describe('computeStats', () => {
  it('returns the empty stats for no trades', () => {
    expect(computeStats([])).toEqual(EMPTY_STATS);
  });

  it('scores a mixed run of trades', () => {
    const s = computeStats([
      scored(2, { trade_date: '2026-09-01', pnl: 200 }),
      scored(-1, { trade_date: '2026-09-02', pnl: -100 }),
      scored(-1, { trade_date: '2026-09-03', pnl: -100 }),
      scored(3, { trade_date: '2026-09-04', pnl: 300 }),
      scored(0, { trade_date: '2026-09-05' }),
    ]);

    expect(s).toMatchObject({
      total: 5,
      scored: 5,
      wins: 2,
      losses: 2,
      breakevens: 1,
      bestR: 3,
      worstR: -1,
      maxLossStreak: 2,
      netPnl: 300,
    });
    expect(s.winRate).toBeCloseTo(0.5);
    expect(s.netR).toBeCloseTo(3);
    expect(s.avgR).toBeCloseTo(0.6);
    expect(s.avgWinR).toBeCloseTo(2.5);
    expect(s.avgLossR).toBeCloseTo(-1);
    expect(s.profitFactor).toBeCloseTo(2.5);
    // Curve: 2 → 1 → 0 → 3 → 3. Peak 2, trough 0.
    expect(s.maxDrawdownR).toBeCloseTo(2);
  });

  it('sorts by date before measuring drawdown', () => {
    // Chronological: -1 → +2 → 0, so the deepest fall is 2R, not 3R.
    const s = computeStats([
      scored(3, { trade_date: '2026-09-02' }),
      scored(-2, { trade_date: '2026-09-03' }),
      scored(-1, { trade_date: '2026-09-01' }),
    ]);
    expect(s.maxDrawdownR).toBeCloseTo(2);
  });

  it('sorts by seq_no within a day before measuring streaks', () => {
    const s = computeStats([
      scored(-1, { seq_no: 1 }),
      scored(-1, { seq_no: 3 }),
      scored(1, { seq_no: 2 }),
    ]);
    expect(s.maxLossStreak).toBe(1);
  });

  it('counts outcomes without R (Notion imports) but keeps them out of R stats', () => {
    const s = computeStats([
      makeTrade({ outcome: 'win', pnl: 580 }),
      makeTrade({ outcome: 'loss' }),
      scored(1.5),
    ]);
    expect(s).toMatchObject({ total: 3, scored: 1, wins: 2, losses: 1, netPnl: 580 });
    expect(s.netR).toBeCloseTo(1.5);
    expect(s.winRate).toBeCloseTo(2 / 3);
  });

  it('does not let a breakeven reset a losing streak', () => {
    const s = computeStats([
      scored(-1, { trade_date: '2026-09-01' }),
      scored(0, { trade_date: '2026-09-02' }),
      scored(-1, { trade_date: '2026-09-03' }),
    ]);
    expect(s.maxLossStreak).toBe(2);
  });

  it('reports an infinite profit factor with wins and no losses', () => {
    expect(computeStats([scored(1), scored(2)]).profitFactor).toBe(Infinity);
    expect(computeStats([scored(0)]).profitFactor).toBe(0);
  });

  it('ignores non-finite R values', () => {
    const s = computeStats([scored(1), makeTrade({ r_multiple: NaN })]);
    expect(s.scored).toBe(1);
    expect(s.netR).toBe(1);
  });

  it('reports zero best / worst when nothing is scored', () => {
    const s = computeStats([makeTrade({ outcome: 'win' })]);
    expect(s.bestR).toBe(0);
    expect(s.worstR).toBe(0);
  });
});

describe('equityCurve', () => {
  it('buckets by month and keeps a running total', () => {
    const points = equityCurve(
      [
        scored(2, { trade_date: '2026-09-02' }),
        scored(1, { trade_date: '2026-08-05' }),
        scored(-0.5, { trade_date: '2026-08-20' }),
        makeTrade({ trade_date: '2026-09-03' }),
      ],
      'month',
    );

    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({ key: '2026-08-01', label: 'Aug 26', trades: 2 });
    expect(points[0].periodR).toBeCloseTo(0.5);
    expect(points[0].cumulativeR).toBeCloseTo(0.5);
    expect(points[1]).toMatchObject({ key: '2026-09-01', label: 'Sep 26', trades: 2 });
    expect(points[1].periodR).toBeCloseTo(2);
    expect(points[1].cumulativeR).toBeCloseTo(2.5);
  });

  it('uses Monday-start weeks', () => {
    const points = equityCurve(
      [scored(1, { trade_date: '2026-09-13' }), scored(1, { trade_date: '2026-09-14' })],
      'week',
    );
    expect(points.map((p) => p.key)).toEqual(['2026-09-07', '2026-09-14']);
  });
});

describe('breakdowns', () => {
  it('sorts groups by net R, best first', () => {
    const rows = breakdownBy(
      [scored(-1, { symbol: 'XAUUSD' }), scored(2, { symbol: 'MNQ' }), scored(1, { symbol: 'MNQ' })],
      (t) => ({ key: t.symbol, label: t.symbol }),
    );
    expect(rows.map((r) => [r.key, r.stats.netR])).toEqual([
      ['MNQ', 3],
      ['XAUUSD', -1],
    ]);
  });

  it('skips trades the labeller rejects', () => {
    const rows = bySession([scored(1, { session: 'london' }), scored(1, { session: null })]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: 'london', label: 'London' });
    expect(rows[0].stats.total).toBe(1);
  });

  it('counts a multi-tagged trade once under each known tag', () => {
    const names: Record<string, string> = { c1: 'Absorption', c2: 'GEX' };
    const rows = breakdownByTags(
      [
        scored(2, { confluence_ids: ['c1', 'c2', 'deleted'] }),
        scored(-1, { confluence_ids: ['c1'] }),
      ],
      (t) => t.confluence_ids,
      (id) => names[id],
    );
    expect(rows.map((r) => [r.label, r.stats.total, r.stats.netR])).toEqual([
      ['GEX', 1, 2],
      ['Absorption', 2, 1],
    ]);
  });

  it('lumps trade 6 and later together, in order', () => {
    const rows = bySequence([
      scored(1, { seq_no: 7 }),
      scored(1, { seq_no: 1 }),
      scored(1, { seq_no: 6 }),
      scored(-1, { seq_no: 2 }),
    ]);
    expect(rows.map((r) => [r.label, r.stats.total])).toEqual([
      ['Trade 1', 1],
      ['Trade 2', 1],
      ['Trade 6+', 2],
    ]);
  });

  it('orders the previous-outcome rows and names the first trade', () => {
    const rows = byPrevOutcome([
      scored(-2, { prev_outcome: 'loss' }),
      scored(1, { prev_outcome: null }),
      scored(1, { prev_outcome: 'win' }),
    ]);
    expect(rows.map((r) => r.label)).toEqual(['First trade of day', 'After a win', 'After a loss']);
  });

  it('labels in Chinese but keeps the grouping keys', () => {
    const rows = byWeekday([scored(1, { trade_date: '2026-09-14' })], 'zh');
    expect(rows[0]).toMatchObject({ key: 'Mon', label: '周一' });
    expect(bySession([scored(1, { session: 'london' })], 'zh')[0].label).toBe('伦敦');
  });

  it('orders weekdays Monday first, whatever the net R', () => {
    const rows = byWeekday([
      scored(3, { trade_date: '2026-09-11' }), // Friday
      scored(-1, { trade_date: '2026-09-14' }), // Monday
    ]);
    expect(rows.map((r) => r.key)).toEqual(['Mon', 'Fri']);
  });
});

describe('disciplineSplit', () => {
  it('splits the numbers on followed rules and on in plan', () => {
    const d = disciplineSplit([
      scored(2, { followed_rules: true, in_plan: true }),
      scored(1, { followed_rules: true, in_plan: false }),
      scored(-1, { followed_rules: false, in_plan: true }),
      scored(-2, { followed_rules: false, in_plan: false }),
    ]);
    expect(d.followed.netR).toBe(3);
    expect(d.broke.netR).toBe(-3);
    expect(d.inPlan.netR).toBe(1);
    expect(d.offPlan.netR).toBe(-1);
    expect(d.ruleBreakCostR).toBe(-3);
    expect(d.breakRate).toBe(0.5);
  });

  it('has a zero break rate with no trades', () => {
    expect(disciplineSplit([]).breakRate).toBe(0);
  });
});

describe('excursionInsight', () => {
  it('measures R left on the table and losers that had been up 1R', () => {
    const x = excursionInsight([
      scored(2, { mfe_r: 3, mae_r: -0.5 }),
      scored(-1, { mfe_r: 1.2, mae_r: -1 }),
      scored(-1, { mfe_r: 0.5, mae_r: -1 }),
      scored(1),
    ]);
    expect(x.mfeCount).toBe(3);
    expect(x.avgMfeR).toBeCloseTo(4.7 / 3);
    expect(x.avgRealisedR).toBeCloseTo(0);
    expect(x.leftOnTableR).toBeCloseTo(4.7 / 3);
    expect(x.maeCount).toBe(3);
    expect(x.avgMaeR).toBeCloseTo(-2.5 / 3);
    expect(x.avgMaeOnWinnersR).toBeCloseTo(-0.5);
    expect(x.losersThatWereUp1R).toBeCloseTo(0.5);
  });
});

describe('formatting', () => {
  it('fmtR signs and rounds', () => {
    expect(fmtR(1.234)).toBe('+1.23R');
    expect(fmtR(-1)).toBe('-1.00R');
    expect(fmtR(0)).toBe('0.00R');
    expect(fmtR(2, 1)).toBe('+2.0R');
    expect(fmtR(null)).toBe('--');
    expect(fmtR(NaN)).toBe('--');
  });

  it('fmtPct', () => {
    expect(fmtPct(0.456)).toBe('46%');
    expect(fmtPct(0.5, 1)).toBe('50.0%');
    expect(fmtPct(undefined)).toBe('--');
  });

  it('fmtMoney', () => {
    expect(fmtMoney(1234.5)).toBe('+$1,234.50');
    expect(fmtMoney(-3)).toBe('-$3.00');
    expect(fmtMoney(0)).toBe('$0.00');
    expect(fmtMoney(1, 'EUR')).toBe('+1.00');
    expect(fmtMoney(null)).toBe('--');
  });

  it('fmtMoneyCompact fits a phone calendar cell', () => {
    expect(fmtMoneyCompact(483)).toBe('+483');
    expect(fmtMoneyCompact(-757)).toBe('-757');
    expect(fmtMoneyCompact(336.4)).toBe('+336');
    expect(fmtMoneyCompact(0)).toBe('0');
    expect(fmtMoneyCompact(-0.3)).toBe('0');
    expect(fmtMoneyCompact(999.6)).toBe('+1.0k');
    expect(fmtMoneyCompact(-1234)).toBe('-1.2k');
    expect(fmtMoneyCompact(15400)).toBe('+15k');
    expect(fmtMoneyCompact(null)).toBe('--');
  });

  it('fmtFactor', () => {
    expect(fmtFactor(2.5)).toBe('2.50');
    expect(fmtFactor(Infinity)).toBe('∞');
    expect(fmtFactor(null)).toBe('--');
  });

  it('inferOutcome uses a ±0.05R breakeven band', () => {
    expect(inferOutcome(0.06)).toBe('win');
    expect(inferOutcome(0.05)).toBe('breakeven');
    expect(inferOutcome(-0.05)).toBe('breakeven');
    expect(inferOutcome(-0.06)).toBe('loss');
    expect(inferOutcome(null)).toBeNull();
  });
});
