import { describe, expect, it } from 'vitest';
import { makeObservation, makePhenomenon } from '@/test/factories';
import { hitCounts, phenomenonStats, tradedStats, untagged } from './observations';
import type { LinkedTrade } from './types';

function trade(id: string, r: number | null, outcome: LinkedTrade['outcome']): LinkedTrade {
  return {
    id,
    trade_date: '2026-10-01',
    symbol: 'MNQ',
    direction: 'long',
    r_multiple: r,
    outcome,
    followed_rules: true,
  };
}

describe('hitCounts', () => {
  it('leaves unclear and pending out of the hit rate', () => {
    const c = hitCounts([
      makeObservation({ result: 'played_out' }),
      makeObservation({ result: 'played_out' }),
      makeObservation({ result: 'failed' }),
      makeObservation({ result: 'unclear' }),
      makeObservation({ result: null }),
    ]);
    expect(c).toMatchObject({ total: 5, playedOut: 2, failed: 1, unclear: 1, pending: 1 });
    expect(c.hitRate).toBeCloseTo(2 / 3);
  });

  it('is 0 with nothing decided', () => {
    expect(hitCounts([makeObservation({ result: 'unclear' })]).hitRate).toBe(0);
  });
});

describe('tradedStats', () => {
  it('counts a trade once even when two sightings link it', () => {
    const t = trade('t1', 2, 'win');
    const s = tradedStats([
      makeObservation({ trade_id: 't1', trade: t }),
      makeObservation({ trade_id: 't1', trade: t }),
      makeObservation({ trade_id: 't2', trade: trade('t2', -1, 'loss') }),
    ]);
    expect(s).toMatchObject({ total: 2, scored: 2, wins: 1, losses: 1, netR: 1, avgR: 0.5 });
    expect(s.winRate).toBe(0.5);
  });

  it('counts a trade without R in the outcome but not in R', () => {
    const s = tradedStats([makeObservation({ trade_id: 't3', trade: trade('t3', null, 'win') })]);
    expect(s).toMatchObject({ total: 1, scored: 0, wins: 1, netR: 0, avgR: 0 });
  });
});

describe('phenomenonStats', () => {
  const a = makePhenomenon({ id: 'a', name: 'VWAP reclaim' });
  const b = makePhenomenon({ id: 'b', name: 'Absorption at GEX' });

  it('splits each phenomenon into watched and traded', () => {
    const rows = phenomenonStats(
      [
        makeObservation({ phenomenon_id: 'a', result: 'played_out' }),
        makeObservation({ phenomenon_id: 'a', result: 'played_out' }),
        makeObservation({ phenomenon_id: 'a', result: 'failed' }),
        makeObservation({
          phenomenon_id: 'a',
          result: 'played_out',
          trade_id: 't1',
          trade: trade('t1', -1, 'loss'),
        }),
        makeObservation({ phenomenon_id: 'b', result: 'failed' }),
      ],
      [a, b],
    );

    expect(rows.map((r) => r.label)).toEqual(['VWAP reclaim', 'Absorption at GEX']);
    const [va] = rows;
    expect(va.all).toMatchObject({ total: 4, playedOut: 3, failed: 1 });
    expect(va.watched).toMatchObject({ total: 3, playedOut: 2, failed: 1 });
    expect(va.traded).toMatchObject({ total: 1, playedOut: 1 });
    // The phenomenon played out, but the trade on it still lost.
    expect(va.trades).toMatchObject({ total: 1, netR: -1, losses: 1 });
  });

  it('treats a link to a deleted trade as watched', () => {
    const [row] = phenomenonStats(
      [makeObservation({ phenomenon_id: 'a', trade_id: 'gone', trade: null })],
      [a],
    );
    expect(row.watched.total).toBe(1);
    expect(row.traded.total).toBe(0);
  });

  it('leaves untagged observations out, and counts them separately', () => {
    const obs = [
      makeObservation({ phenomenon_id: null }),
      makeObservation({ phenomenon_id: 'deleted' }),
      makeObservation({ phenomenon_id: 'a' }),
    ];
    expect(phenomenonStats(obs, [a])).toHaveLength(1);
    expect(untagged(obs, [a])).toBe(2);
  });
});
