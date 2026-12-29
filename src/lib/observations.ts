// Phenomenon statistics.
//
// Every sighting of a phenomenon says something about whether the phenomenon
// itself is real: did price do what it pointed to? Only the sightings you
// actually traded say whether *you* make money on it. Those are two different
// questions, so they are counted separately — the same idea as splitting every
// trade stat by followed-rules versus broke-rules.
//
// R comes from the linked trade's own generated `r_multiple`; nothing here
// computes R.

import type { LinkedTrade, ObservationWithTrade, Phenomenon } from './types';

export interface HitCounts {
  total: number;
  playedOut: number;
  failed: number;
  unclear: number;
  /** No result recorded yet. */
  pending: number;
  /** playedOut / (playedOut + failed). Unclear and pending are left out. 0 when undecided. */
  hitRate: number;
}

export interface TradedStats {
  /** Distinct linked trades. */
  total: number;
  /** Of those, how many have an R value. */
  scored: number;
  wins: number;
  losses: number;
  /** wins / (wins + losses). 0 when undecided. */
  winRate: number;
  netR: number;
  avgR: number;
}

export interface PhenomenonStats {
  key: string;
  label: string;
  color: string | null;
  /** Every sighting. Answers "does this phenomenon work?". */
  all: HitCounts;
  /** Sightings with no linked trade. */
  watched: HitCounts;
  /** Sightings you traded. */
  traded: HitCounts;
  /** The linked trades themselves. Answers "do I make money trading it?". */
  trades: TradedStats;
}

export function hitCounts(obs: ObservationWithTrade[]): HitCounts {
  let playedOut = 0;
  let failed = 0;
  let unclear = 0;
  let pending = 0;
  for (const o of obs) {
    if (o.result === 'played_out') playedOut++;
    else if (o.result === 'failed') failed++;
    else if (o.result === 'unclear') unclear++;
    else pending++;
  }
  const decided = playedOut + failed;
  return {
    total: obs.length,
    playedOut,
    failed,
    unclear,
    pending,
    hitRate: decided > 0 ? playedOut / decided : 0,
  };
}

/**
 * Scores the distinct trades behind a set of observations. Two sightings that
 * point at the same trade count it once — its R happened once.
 */
export function tradedStats(obs: ObservationWithTrade[]): TradedStats {
  const byId = new Map<string, LinkedTrade>();
  for (const o of obs) if (o.trade) byId.set(o.trade.id, o.trade);

  let wins = 0;
  let losses = 0;
  let scored = 0;
  let netR = 0;
  for (const t of byId.values()) {
    if (t.outcome === 'win') wins++;
    else if (t.outcome === 'loss') losses++;
    if (t.r_multiple != null && Number.isFinite(t.r_multiple)) {
      scored++;
      netR += t.r_multiple;
    }
  }

  const decided = wins + losses;
  return {
    total: byId.size,
    scored,
    wins,
    losses,
    winRate: decided > 0 ? wins / decided : 0,
    netR,
    avgR: scored > 0 ? netR / scored : 0,
  };
}

/** True when the observation was traded. A deleted trade leaves `trade` null. */
export function isTraded(o: ObservationWithTrade): boolean {
  return o.trade_id != null && o.trade != null;
}

/**
 * One row per phenomenon that has sightings, most-seen first. Observations not
 * yet tagged with a phenomenon are left out — count them with `untagged`.
 */
export function phenomenonStats(
  obs: ObservationWithTrade[],
  phenomena: Phenomenon[],
): PhenomenonStats[] {
  const byId = new Map(phenomena.map((p) => [p.id, p]));
  const groups = new Map<string, ObservationWithTrade[]>();
  for (const o of obs) {
    if (!o.phenomenon_id || !byId.has(o.phenomenon_id)) continue;
    const list = groups.get(o.phenomenon_id) ?? [];
    list.push(o);
    groups.set(o.phenomenon_id, list);
  }

  return [...groups.entries()]
    .map(([id, list]) => {
      const p = byId.get(id)!;
      const traded = list.filter(isTraded);
      return {
        key: id,
        label: p.name,
        color: p.color,
        all: hitCounts(list),
        watched: hitCounts(list.filter((o) => !isTraded(o))),
        traded: hitCounts(traded),
        trades: tradedStats(traded),
      };
    })
    .sort((a, b) => b.all.total - a.all.total || a.label.localeCompare(b.label));
}

/** Observations still waiting for a phenomenon tag. */
export function untagged(obs: ObservationWithTrade[], phenomena: Phenomenon[]): number {
  const ids = new Set(phenomena.map((p) => p.id));
  return obs.filter((o) => !o.phenomenon_id || !ids.has(o.phenomenon_id)).length;
}
