// Test data builders. Only imported by *.test.ts files.

import type { ObservationWithTrade, Outcome, Phenomenon, TradeWithTags } from '@/lib/types';

let seq = 0;

/** A blank trade: no prices, so no R. Override only what a test cares about. */
export function makeTrade(overrides: Partial<TradeWithTags> = {}): TradeWithTags {
  seq += 1;
  return {
    id: `trade-${seq}`,
    plan_id: null,
    account_id: null,
    instrument_id: null,
    strategy_id: null,
    trade_date: '2026-09-01',
    symbol: 'MNQ',
    direction: 'long',
    session: null,
    entry_price: null,
    stop_price: null,
    target_price: null,
    size: null,
    planned_risk: null,
    entry_time: null,
    exit_time: null,
    exit_price: null,
    pnl: null,
    fees: 0,
    mae_price: null,
    mfe_price: null,
    outcome: null,
    exit_reason: null,
    in_plan: true,
    followed_rules: true,
    mood_before: null,
    confidence_before: null,
    mood_after: null,
    setup_notes: null,
    execution_notes: null,
    lesson: null,
    improvement: null,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
    risk_per_unit: null,
    planned_rr: null,
    r_multiple: null,
    mae_r: null,
    mfe_r: null,
    seq_no: 1,
    prev_outcome: null,
    confluence_ids: [],
    rule_break_ids: [],
    ...overrides,
  };
}

/** A trade with a realised R and the outcome the form would infer from it. */
export function scored(r: number, overrides: Partial<TradeWithTags> = {}): TradeWithTags {
  const outcome: Outcome = r > 0.05 ? 'win' : r < -0.05 ? 'loss' : 'breakeven';
  return makeTrade({ r_multiple: r, outcome, ...overrides });
}

/** A watch-only, untagged observation with no result yet. */
export function makeObservation(overrides: Partial<ObservationWithTrade> = {}): ObservationWithTrade {
  seq += 1;
  return {
    id: `obs-${seq}`,
    phenomenon_id: null,
    trade_id: null,
    observed_on: '2026-10-01',
    observed_time: null,
    symbol: 'MNQ',
    session: null,
    direction: null,
    result: null,
    notes: null,
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    trade: null,
    ...overrides,
  };
}

export function makePhenomenon(overrides: Partial<Phenomenon> = {}): Phenomenon {
  seq += 1;
  return {
    id: `phen-${seq}`,
    name: `Phenomenon ${seq}`,
    description: null,
    color: '#06b6d4',
    sort_order: seq,
    is_active: true,
    ...overrides,
  };
}
