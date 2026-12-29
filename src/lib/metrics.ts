// The backtesting engine.
//
// Everything is measured in R (risk multiples), not dollars. One R is the
// amount you had at risk on that trade: the distance from entry to stop.
// A 580 dollar win on MNQ and a 50 dollar win on gold are not comparable;
// +2.1R and +0.4R are. This is what makes week / month / year aggregation
// across different instruments meaningful.

import type { Outcome, TradeWithTags } from './types';
import { EXIT_REASONS, SESSIONS } from './types';
import { bucketKey, bucketLabel, weekdayLabel, weekdayName, type Granularity } from './dates';
import { labelOf, pick, type Lang } from './i18n';

export interface Stats {
  /** Every trade in the set. */
  total: number;
  /** Trades with enough price data to produce an R value. */
  scored: number;
  wins: number;
  losses: number;
  breakevens: number;
  /** wins / (wins + losses) — breakevens excluded. 0 when undecided. */
  winRate: number;
  netR: number;
  /** Net R divided by scored trades. This is expectancy. */
  avgR: number;
  avgWinR: number;
  /** Negative. */
  avgLossR: number;
  /** Gross win R / gross loss R. Infinity when there are no losses. */
  profitFactor: number;
  netPnl: number;
  bestR: number;
  worstR: number;
  /** Deepest peak-to-trough decline of the cumulative R curve. Positive. */
  maxDrawdownR: number;
  /** Longest run of consecutive losses. */
  maxLossStreak: number;
}

export const EMPTY_STATS: Stats = {
  total: 0,
  scored: 0,
  wins: 0,
  losses: 0,
  breakevens: 0,
  winRate: 0,
  netR: 0,
  avgR: 0,
  avgWinR: 0,
  avgLossR: 0,
  profitFactor: 0,
  netPnl: 0,
  bestR: 0,
  worstR: 0,
  maxDrawdownR: 0,
  maxLossStreak: 0,
};

/** Chronological order: oldest first. Drawdown and streaks depend on it. */
function chronological(trades: TradeWithTags[]): TradeWithTags[] {
  return [...trades].sort((a, b) => {
    if (a.trade_date !== b.trade_date) return a.trade_date < b.trade_date ? -1 : 1;
    return a.seq_no - b.seq_no;
  });
}

export function computeStats(trades: TradeWithTags[]): Stats {
  if (trades.length === 0) return EMPTY_STATS;

  const ordered = chronological(trades);

  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let scored = 0;
  let netR = 0;
  let grossWinR = 0;
  let grossLossR = 0; // kept positive
  let netPnl = 0;
  let bestR = -Infinity;
  let worstR = Infinity;

  let cum = 0;
  let peak = 0;
  let maxDD = 0;
  let streak = 0;
  let maxStreak = 0;

  for (const t of ordered) {
    if (t.pnl != null) netPnl += t.pnl;

    if (t.outcome === 'win') wins++;
    else if (t.outcome === 'loss') losses++;
    else if (t.outcome === 'breakeven') breakevens++;

    if (t.outcome === 'loss') {
      streak++;
      if (streak > maxStreak) maxStreak = streak;
    } else if (t.outcome === 'win') {
      streak = 0;
    }

    const r = t.r_multiple;
    if (r == null || !Number.isFinite(r)) continue;

    scored++;
    netR += r;
    if (r > 0) grossWinR += r;
    else if (r < 0) grossLossR += -r;
    if (r > bestR) bestR = r;
    if (r < worstR) worstR = r;

    cum += r;
    if (cum > peak) peak = cum;
    const dd = peak - cum;
    if (dd > maxDD) maxDD = dd;
  }

  const decided = wins + losses;
  const rWins = ordered.filter((t) => t.r_multiple != null && t.r_multiple > 0);
  const rLosses = ordered.filter((t) => t.r_multiple != null && t.r_multiple < 0);

  return {
    total: ordered.length,
    scored,
    wins,
    losses,
    breakevens,
    winRate: decided > 0 ? wins / decided : 0,
    netR,
    avgR: scored > 0 ? netR / scored : 0,
    avgWinR: rWins.length > 0 ? grossWinR / rWins.length : 0,
    avgLossR: rLosses.length > 0 ? -grossLossR / rLosses.length : 0,
    profitFactor: grossLossR > 0 ? grossWinR / grossLossR : grossWinR > 0 ? Infinity : 0,
    netPnl,
    bestR: Number.isFinite(bestR) ? bestR : 0,
    worstR: Number.isFinite(worstR) ? worstR : 0,
    maxDrawdownR: maxDD,
    maxLossStreak: maxStreak,
  };
}

// ---------------------------------------------------------------------------
// Equity curve
// ---------------------------------------------------------------------------

export interface EquityPoint {
  key: string;
  label: string;
  /** R gained or lost inside this bucket. */
  periodR: number;
  /** Running total of R from the start of the series. */
  cumulativeR: number;
  trades: number;
}

export function equityCurve(
  trades: TradeWithTags[],
  g: Granularity,
  lang: Lang = 'en',
): EquityPoint[] {
  const buckets = new Map<string, { r: number; n: number }>();

  for (const t of chronological(trades)) {
    const key = bucketKey(t.trade_date, g);
    const b = buckets.get(key) ?? { r: 0, n: 0 };
    if (t.r_multiple != null && Number.isFinite(t.r_multiple)) b.r += t.r_multiple;
    b.n += 1;
    buckets.set(key, b);
  }

  const keys = [...buckets.keys()].sort();
  let cum = 0;
  return keys.map((key) => {
    const b = buckets.get(key)!;
    cum += b.r;
    return {
      key,
      label: bucketLabel(key, g, lang),
      periodR: b.r,
      cumulativeR: cum,
      trades: b.n,
    };
  });
}

// ---------------------------------------------------------------------------
// Breakdowns — "group the trades by X, then score each group"
// ---------------------------------------------------------------------------

export interface Breakdown {
  key: string;
  label: string;
  stats: Stats;
}

function scoreGroups(groups: Map<string, { label: string; trades: TradeWithTags[] }>): Breakdown[] {
  return [...groups.entries()]
    .map(([key, g]) => ({ key, label: g.label, stats: computeStats(g.trades) }))
    .sort((a, b) => b.stats.netR - a.stats.netR);
}

/** Group by a single-valued field. */
export function breakdownBy(
  trades: TradeWithTags[],
  labeller: (t: TradeWithTags) => { key: string; label: string } | null,
): Breakdown[] {
  const groups = new Map<string, { label: string; trades: TradeWithTags[] }>();
  for (const t of trades) {
    const g = labeller(t);
    if (!g) continue;
    const bucket = groups.get(g.key) ?? { label: g.label, trades: [] };
    bucket.trades.push(t);
    groups.set(g.key, bucket);
  }
  return scoreGroups(groups);
}

/**
 * Group by a multi-valued field (confluences, rule breaks). A trade tagged with
 * three confluences is counted once under each, so the group totals will not
 * sum to the overall total. That is intended: the question being answered is
 * "how do trades that include this tag perform", not "how is my P&L split up".
 */
export function breakdownByTags(
  trades: TradeWithTags[],
  idsOf: (t: TradeWithTags) => string[],
  nameOf: (id: string) => string | undefined,
): Breakdown[] {
  const groups = new Map<string, { label: string; trades: TradeWithTags[] }>();
  for (const t of trades) {
    for (const id of idsOf(t)) {
      const label = nameOf(id);
      if (!label) continue;
      const bucket = groups.get(id) ?? { label, trades: [] };
      bucket.trades.push(t);
      groups.set(id, bucket);
    }
  }
  return scoreGroups(groups);
}

export function bySession(trades: TradeWithTags[], lang: Lang = 'en'): Breakdown[] {
  return breakdownBy(trades, (t) =>
    t.session ? { key: t.session, label: labelOf(SESSIONS, t.session, lang) } : null,
  );
}

export function byWeekday(trades: TradeWithTags[], lang: Lang = 'en'): Breakdown[] {
  const order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const rows = breakdownBy(trades, (t) => {
    const name = weekdayName(t.trade_date);
    return { key: name, label: weekdayLabel(name, lang) };
  });
  return rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

export function byDirection(trades: TradeWithTags[], lang: Lang = 'en'): Breakdown[] {
  return breakdownBy(trades, (t) => ({
    key: t.direction,
    label: t.direction === 'long' ? pick(lang, 'Long', '多') : pick(lang, 'Short', '空'),
  }));
}

export function bySymbol(trades: TradeWithTags[]): Breakdown[] {
  return breakdownBy(trades, (t) => ({ key: t.symbol, label: t.symbol }));
}

/**
 * How does the Nth trade of the day perform? A sharp fall after trade 2 or 3
 * is the statistical signature of overtrading.
 */
export function bySequence(trades: TradeWithTags[], lang: Lang = 'en'): Breakdown[] {
  const rows = breakdownBy(trades, (t) => {
    const n = Math.min(t.seq_no, 6);
    const label =
      n >= 6 ? pick(lang, 'Trade 6+', '第 6 笔及以后') : pick(lang, `Trade ${n}`, `第 ${n} 笔`);
    return { key: String(n), label };
  });
  return rows.sort((a, b) => Number(a.key) - Number(b.key));
}

/**
 * How does a trade perform based on how the previous trade that day ended?
 * The "after a loss" row is your revenge-trading number.
 */
export function byPrevOutcome(trades: TradeWithTags[], lang: Lang = 'en'): Breakdown[] {
  const labels: Record<string, string> =
    lang === 'zh'
      ? { none: '当天第一笔', win: '上一笔盈利后', loss: '上一笔亏损后', breakeven: '上一笔保本后' }
      : {
          none: 'First trade of day',
          win: 'After a win',
          loss: 'After a loss',
          breakeven: 'After a breakeven',
        };
  const order = ['none', 'win', 'loss', 'breakeven'];
  const rows = breakdownBy(trades, (t) => {
    const key = t.prev_outcome ?? 'none';
    return { key, label: labels[key] ?? key };
  });
  return rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

export function byMoodBefore(trades: TradeWithTags[], lang: Lang = 'en'): Breakdown[] {
  const rows = breakdownBy(trades, (t) =>
    t.mood_before
      ? { key: String(t.mood_before), label: `${pick(lang, 'Mood', '情绪')} ${t.mood_before}/5` }
      : null,
  );
  return rows.sort((a, b) => Number(a.key) - Number(b.key));
}

export function byConfidence(trades: TradeWithTags[], lang: Lang = 'en'): Breakdown[] {
  const rows = breakdownBy(trades, (t) =>
    t.confidence_before
      ? {
          key: String(t.confidence_before),
          label: `${pick(lang, 'Confidence', '信心')} ${t.confidence_before}/5`,
        }
      : null,
  );
  return rows.sort((a, b) => Number(a.key) - Number(b.key));
}

export function byExitReason(trades: TradeWithTags[], lang: Lang = 'en'): Breakdown[] {
  // Shorter than the form's wording, so the table column stays narrow.
  const short: Record<string, string> = {
    manual_profit: 'Manual (profit)',
    manual_loss: 'Manual (loss)',
  };
  return breakdownBy(trades, (t) =>
    t.exit_reason
      ? {
          key: t.exit_reason,
          label:
            (lang === 'en' && short[t.exit_reason]) || labelOf(EXIT_REASONS, t.exit_reason, lang),
        }
      : null,
  );
}

// ---------------------------------------------------------------------------
// Discipline — the split that matters most
// ---------------------------------------------------------------------------

export interface DisciplineSplit {
  followed: Stats;
  broke: Stats;
  inPlan: Stats;
  offPlan: Stats;
  /** R given up by the trades where rules were broken (negative = a leak). */
  ruleBreakCostR: number;
  /** Share of trades that broke at least one rule, 0..1. */
  breakRate: number;
}

export function disciplineSplit(trades: TradeWithTags[]): DisciplineSplit {
  const followed = trades.filter((t) => t.followed_rules);
  const broke = trades.filter((t) => !t.followed_rules);
  const inPlan = trades.filter((t) => t.in_plan);
  const offPlan = trades.filter((t) => !t.in_plan);

  const brokeStats = computeStats(broke);

  return {
    followed: computeStats(followed),
    broke: brokeStats,
    inPlan: computeStats(inPlan),
    offPlan: computeStats(offPlan),
    ruleBreakCostR: brokeStats.netR,
    breakRate: trades.length > 0 ? broke.length / trades.length : 0,
  };
}

// ---------------------------------------------------------------------------
// Excursion analysis — is my stop too tight, is my target too early?
// ---------------------------------------------------------------------------

export interface ExcursionInsight {
  /** Trades that recorded an MFE. */
  mfeCount: number;
  /** Average furthest-in-favour excursion, in R. */
  avgMfeR: number;
  /** Average realised R on those same trades. */
  avgRealisedR: number;
  /** avgMfeR - avgRealisedR: R left on the table, on average. */
  leftOnTableR: number;
  /** Trades that recorded an MAE. */
  maeCount: number;
  /** Average worst drawdown inside a trade, in R (negative). */
  avgMaeR: number;
  /** Of the trades that eventually won, how deep did they dip first? */
  avgMaeOnWinnersR: number;
  /** Share of losers that had been in profit by 1R or more before reversing. */
  losersThatWereUp1R: number;
}

export function excursionInsight(trades: TradeWithTags[]): ExcursionInsight {
  const withMfe = trades.filter(
    (t) => t.mfe_r != null && t.r_multiple != null && Number.isFinite(t.mfe_r),
  );
  const withMae = trades.filter((t) => t.mae_r != null && Number.isFinite(t.mae_r));
  const winners = withMae.filter((t) => t.outcome === 'win');
  const losers = trades.filter((t) => t.outcome === 'loss');
  const losersUp1R = losers.filter((t) => t.mfe_r != null && t.mfe_r >= 1);

  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

  const avgMfeR = mean(withMfe.map((t) => t.mfe_r!));
  const avgRealisedR = mean(withMfe.map((t) => t.r_multiple!));

  return {
    mfeCount: withMfe.length,
    avgMfeR,
    avgRealisedR,
    leftOnTableR: avgMfeR - avgRealisedR,
    maeCount: withMae.length,
    avgMaeR: mean(withMae.map((t) => t.mae_r!)),
    avgMaeOnWinnersR: mean(winners.map((t) => t.mae_r!)),
    losersThatWereUp1R: losers.length > 0 ? losersUp1R.length / losers.length : 0,
  };
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function fmtR(r: number | null | undefined, digits = 2): string {
  if (r == null || !Number.isFinite(r)) return '--';
  const s = r.toFixed(digits);
  return r > 0 ? `+${s}R` : `${s}R`;
}

export function fmtPct(x: number | null | undefined, digits = 0): string {
  if (x == null || !Number.isFinite(x)) return '--';
  return `${(x * 100).toFixed(digits)}%`;
}

export function fmtMoney(x: number | null | undefined, currency = 'USD'): string {
  if (x == null || !Number.isFinite(x)) return '--';
  const sign = x > 0 ? '+' : x < 0 ? '-' : '';
  const abs = Math.abs(x);
  const symbol = currency === 'USD' ? '$' : '';
  return `${sign}${symbol}${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Whole-dollar P&L short enough for a phone calendar cell: +483, -1.2k, +15k. */
export function fmtMoneyCompact(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return '--';
  const abs = Math.round(Math.abs(x));
  if (abs === 0) return '0';
  const sign = x > 0 ? '+' : '-';
  if (abs < 1000) return `${sign}${abs}`;
  const k = abs / 1000;
  return `${sign}${k < 10 ? k.toFixed(1) : Math.round(k)}k`;
}

export function fmtFactor(x: number | null | undefined): string {
  if (x == null) return '--';
  if (!Number.isFinite(x)) return '∞';
  return x.toFixed(2);
}

/** Decide win / loss / breakeven from the realised R, for form auto-fill. */
export function inferOutcome(r: number | null): Outcome | null {
  if (r == null || !Number.isFinite(r)) return null;
  if (r > 0.05) return 'win';
  if (r < -0.05) return 'loss';
  return 'breakeven';
}
