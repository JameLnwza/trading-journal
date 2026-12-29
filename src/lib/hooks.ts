'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EMPTY_REF,
  loadObservations,
  loadRefData,
  loadTrades,
  seedDefaults,
  type RefData,
} from './data';
import { resolveRange, type RangeKey } from './dates';
import type { ObservationWithTrade, TradeWithTags } from './types';

export interface Async<T> {
  data: T;
  loading: boolean;
  error: unknown;
  reload: () => void;
}

/**
 * Accounts, instruments and the three taxonomies. Seeds sensible defaults the
 * first time a new user loads the app so nothing is an empty dropdown.
 */
export function useRefData(): Async<RefData> {
  const [data, setData] = useState<RefData>(EMPTY_REF);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  // `loading` only means "no data yet". A reload() refreshes in the background
  // so editing accounts / instruments / taxonomies doesn't blank the page.
  const loadedOnce = useRef(false);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    if (!loadedOnce.current) setLoading(true);

    (async () => {
      try {
        let ref = await loadRefData();
        if (ref.strategies.length === 0 && ref.instruments.length === 0) {
          await seedDefaults();
          ref = await loadRefData();
        }
        if (!cancelled) {
          setData(ref);
          setError(null);
          loadedOnce.current = true;
        }
      } catch (e) {
        if (!cancelled) setError(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [nonce]);

  return { data, loading, error, reload };
}

export function useTrades(rangeKey: RangeKey): Async<TradeWithTags[]> {
  const [data, setData] = useState<TradeWithTags[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const range = resolveRange(rangeKey);

    loadTrades(range.from, range.to)
      .then((rows) => {
        if (cancelled) return;
        setData(rows);
        setError(null);
      })
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [rangeKey, nonce]);

  return { data, loading, error, reload };
}

/** Trades between two explicit YYYY-MM-DD bounds (inclusive). */
export function useTradesBetween(from: string, to: string): Async<TradeWithTags[]> {
  const [data, setData] = useState<TradeWithTags[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    loadTrades(from, to)
      .then((rows) => {
        if (cancelled) return;
        setData(rows);
        setError(null);
      })
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [from, to, nonce]);

  return { data, loading, error, reload };
}

/** Observations between two YYYY-MM-DD bounds (inclusive); null = unbounded. */
export function useObservations(
  from: string | null,
  to: string | null,
): Async<ObservationWithTrade[]> {
  const [data, setData] = useState<ObservationWithTrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    loadObservations(from, to)
      .then((rows) => {
        if (cancelled) return;
        setData(rows);
        setError(null);
      })
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [from, to, nonce]);

  return { data, loading, error, reload };
}

/** A string setting kept in localStorage so it survives navigation and reloads. */
export function useLocalState<T extends string>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(fallback);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) setValue(saved as T);
    } catch {
      // Private mode or blocked storage — the default is fine.
    }
  }, [key]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // Ignore.
      }
    },
    [key],
  );

  return [value, update] as const;
}

/** Remembers the selected period across visits. */
export function useStoredRange(key = 'journal.range', fallback: RangeKey = 'this_month') {
  const [range, setRange] = useState<RangeKey>(fallback);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) setRange(saved as RangeKey);
    } catch {
      // Private mode or blocked storage — the default is fine.
    }
  }, [key]);

  const update = useCallback(
    (next: RangeKey) => {
      setRange(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // Ignore.
      }
    },
    [key],
  );

  return [range, update] as const;
}
