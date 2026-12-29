'use client';

import { createClient } from '@/lib/supabase/client';
import type {
  Account,
  Confluence,
  DailyPlan,
  Instrument,
  ObservationWithTrade,
  Phenomenon,
  Review,
  RuleBreak,
  Screenshot,
  Strategy,
  TradeWithTags,
} from './types';

export interface RefData {
  accounts: Account[];
  instruments: Instrument[];
  strategies: Strategy[];
  confluences: Confluence[];
  ruleBreaks: RuleBreak[];
  phenomena: Phenomenon[];
}

export const EMPTY_REF: RefData = {
  accounts: [],
  instruments: [],
  strategies: [],
  confluences: [],
  ruleBreaks: [],
  phenomena: [],
};

async function userId(): Promise<string> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in');
  return user.id;
}

/** Idempotent: fills in accounts / instruments / taxonomies on first run. */
export async function seedDefaults(): Promise<void> {
  const supabase = createClient();
  await supabase.rpc('seed_defaults');
}

export async function loadRefData(): Promise<RefData> {
  const supabase = createClient();

  const [accounts, instruments, strategies, confluences, ruleBreaks, phenomena] =
    await Promise.all([
      supabase.from('accounts').select('*').order('sort_order'),
      supabase.from('instruments').select('*').order('sort_order'),
      supabase.from('strategies').select('*').order('sort_order'),
      supabase.from('confluences').select('*').order('sort_order'),
      supabase.from('rule_breaks').select('*').order('sort_order'),
      supabase.from('phenomena').select('*').order('sort_order'),
    ]);

  const err =
    accounts.error || instruments.error || strategies.error || confluences.error || ruleBreaks.error;
  if (err) throw err;

  return {
    accounts: (accounts.data ?? []) as Account[],
    instruments: (instruments.data ?? []) as Instrument[],
    strategies: (strategies.data ?? []) as Strategy[],
    confluences: (confluences.data ?? []) as Confluence[],
    ruleBreaks: (ruleBreaks.data ?? []) as RuleBreak[],
    // Tolerated on its own: until schema.sql is re-run the table does not exist,
    // and that must not take the trade journal down with it.
    phenomena: phenomena.error ? [] : ((phenomena.data ?? []) as Phenomenon[]),
  };
}

/**
 * Trades in a date range, with their multi-select tags merged in.
 * The tags live in join tables rather than on the row, and `trades_enriched`
 * is a view (PostgREST cannot infer embeds through it), so they are fetched
 * alongside and stitched together here.
 */
export async function loadTrades(
  from: string | null,
  to: string | null,
): Promise<TradeWithTags[]> {
  const supabase = createClient();

  let q = supabase.from('trades_enriched').select('*').order('trade_date', { ascending: false });
  if (from) q = q.gte('trade_date', from);
  if (to) q = q.lte('trade_date', to);

  const [tradesRes, confRes, breakRes] = await Promise.all([
    q,
    supabase.from('trade_confluences').select('trade_id, confluence_id'),
    supabase.from('trade_rule_breaks').select('trade_id, rule_break_id'),
  ]);

  if (tradesRes.error) throw tradesRes.error;
  if (confRes.error) throw confRes.error;
  if (breakRes.error) throw breakRes.error;

  const confMap = new Map<string, string[]>();
  for (const row of confRes.data ?? []) {
    const list = confMap.get(row.trade_id) ?? [];
    list.push(row.confluence_id);
    confMap.set(row.trade_id, list);
  }

  const breakMap = new Map<string, string[]>();
  for (const row of breakRes.data ?? []) {
    const list = breakMap.get(row.trade_id) ?? [];
    list.push(row.rule_break_id);
    breakMap.set(row.trade_id, list);
  }

  const rows = (tradesRes.data ?? []) as TradeWithTags[];

  return rows.map((t) => ({
    ...t,
    confluence_ids: confMap.get(t.id) ?? [],
    rule_break_ids: breakMap.get(t.id) ?? [],
  }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadTrade(id: string): Promise<TradeWithTags | null> {
  // A mistyped URL would otherwise surface Postgres' "invalid input syntax for
  // type uuid" instead of "Trade not found".
  if (!UUID.test(id)) return null;

  const supabase = createClient();

  const [tradeRes, confRes, breakRes] = await Promise.all([
    supabase.from('trades_enriched').select('*').eq('id', id).maybeSingle(),
    supabase.from('trade_confluences').select('confluence_id').eq('trade_id', id),
    supabase.from('trade_rule_breaks').select('rule_break_id').eq('trade_id', id),
  ]);

  if (tradeRes.error) throw tradeRes.error;
  if (!tradeRes.data) return null;

  const confRows = (confRes.data ?? []) as { confluence_id: string }[];
  const breakRows = (breakRes.data ?? []) as { rule_break_id: string }[];

  return {
    ...(tradeRes.data as TradeWithTags),
    confluence_ids: confRows.map((r) => r.confluence_id),
    rule_break_ids: breakRows.map((r) => r.rule_break_id),
  };
}

export type TradeInput = Record<string, unknown>;

/** Insert or update a trade plus its confluence / rule-break tags. */
export async function saveTrade(
  id: string | null,
  fields: TradeInput,
  confluenceIds: string[],
  ruleBreakIds: string[],
): Promise<string> {
  const supabase = createClient();
  const uid = await userId();

  let tradeId = id;

  if (tradeId) {
    const { error } = await supabase.from('trades').update(fields).eq('id', tradeId);
    if (error) throw error;
  } else {
    const { data, error } = await supabase
      .from('trades')
      .insert({ ...fields, user_id: uid })
      .select('id')
      .single();
    if (error) throw error;
    tradeId = data.id as string;
  }

  // Replace the tag sets wholesale — simpler and safer than diffing.
  const [delConf, delBreak] = await Promise.all([
    supabase.from('trade_confluences').delete().eq('trade_id', tradeId),
    supabase.from('trade_rule_breaks').delete().eq('trade_id', tradeId),
  ]);
  if (delConf.error) throw delConf.error;
  if (delBreak.error) throw delBreak.error;

  if (confluenceIds.length > 0) {
    const { error } = await supabase.from('trade_confluences').insert(
      confluenceIds.map((confluence_id) => ({ trade_id: tradeId!, confluence_id, user_id: uid })),
    );
    if (error) throw error;
  }

  if (ruleBreakIds.length > 0) {
    const { error } = await supabase.from('trade_rule_breaks').insert(
      ruleBreakIds.map((rule_break_id) => ({ trade_id: tradeId!, rule_break_id, user_id: uid })),
    );
    if (error) throw error;
  }

  return tradeId;
}

export async function deleteTrade(id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('trades').delete().eq('id', id);
  if (error) throw error;
}

/** Patch a few columns on a trade, leaving its confluence / rule-break tags alone. */
export async function updateTradeFields(id: string, fields: TradeInput): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('trades').update(fields).eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Daily plans
// ---------------------------------------------------------------------------

export async function loadPlans(from: string | null, to: string | null): Promise<DailyPlan[]> {
  const supabase = createClient();
  let q = supabase.from('daily_plans').select('*').order('plan_date', { ascending: false });
  if (from) q = q.gte('plan_date', from);
  if (to) q = q.lte('plan_date', to);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as DailyPlan[];
}

export async function loadPlanByDate(date: string): Promise<DailyPlan | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('daily_plans')
    .select('*')
    .eq('plan_date', date)
    .maybeSingle();
  if (error) throw error;
  return (data as DailyPlan) ?? null;
}

/** Upserts on (user_id, plan_date) so one date always has one plan. */
export async function savePlan(fields: TradeInput): Promise<DailyPlan> {
  const supabase = createClient();
  const uid = await userId();
  const { data, error } = await supabase
    .from('daily_plans')
    .upsert({ ...fields, user_id: uid }, { onConflict: 'user_id,plan_date' })
    .select('*')
    .single();
  if (error) throw error;
  return data as DailyPlan;
}

// ---------------------------------------------------------------------------
// Screenshots
// ---------------------------------------------------------------------------

export type ScreenshotParent = 'trade_id' | 'observation_id';

export async function loadScreenshots(
  parentId: string,
  parent: ScreenshotParent = 'trade_id',
): Promise<Screenshot[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('trade_screenshots')
    .select('*')
    .eq(parent, parentId)
    .order('sort_order');
  if (error) throw error;
  return (data ?? []) as Screenshot[];
}

/** Uploads to storage, then records the path. Returns the new row. */
export async function uploadScreenshot(
  file: File,
  opts: {
    tradeId?: string;
    planId?: string;
    observationId?: string;
    kind?: string;
    caption?: string;
  },
): Promise<Screenshot> {
  const supabase = createClient();
  const uid = await userId();

  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  const parent = opts.tradeId ?? opts.observationId ?? opts.planId ?? 'loose';
  const path = `${uid}/${parent}/${crypto.randomUUID()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('screenshots')
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from('trade_screenshots')
    .insert({
      user_id: uid,
      trade_id: opts.tradeId ?? null,
      plan_id: opts.planId ?? null,
      observation_id: opts.observationId ?? null,
      storage_path: path,
      kind: opts.kind ?? 'other',
      caption: opts.caption ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;

  return data as Screenshot;
}

export async function deleteScreenshot(shot: Screenshot): Promise<void> {
  const supabase = createClient();
  await supabase.storage.from('screenshots').remove([shot.storage_path]);
  const { error } = await supabase.from('trade_screenshots').delete().eq('id', shot.id);
  if (error) throw error;
}

/** Bucket is private, so images are served through short-lived signed URLs. */
export async function signedUrl(path: string, seconds = 3600): Promise<string | null> {
  const supabase = createClient();
  const { data, error } = await supabase.storage
    .from('screenshots')
    .createSignedUrl(path, seconds);
  if (error) return null;
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Observations
// ---------------------------------------------------------------------------

/** The linked trade comes along as an embed — only what scoring it needs. */
const OBSERVATION_SELECT =
  '*, trade:trades(id, trade_date, symbol, direction, r_multiple, outcome, followed_rules)';

export async function loadObservations(
  from: string | null,
  to: string | null,
): Promise<ObservationWithTrade[]> {
  const supabase = createClient();
  let q = supabase
    .from('observations')
    .select(OBSERVATION_SELECT)
    .order('observed_on', { ascending: false })
    .order('observed_time', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (from) q = q.gte('observed_on', from);
  if (to) q = q.lte('observed_on', to);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as ObservationWithTrade[];
}

export async function loadObservation(id: string): Promise<ObservationWithTrade | null> {
  if (!UUID.test(id)) return null;
  const supabase = createClient();
  const { data, error } = await supabase
    .from('observations')
    .select(OBSERVATION_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as ObservationWithTrade) ?? null;
}

export async function loadObservationsForTrade(tradeId: string): Promise<ObservationWithTrade[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('observations')
    .select(OBSERVATION_SELECT)
    .eq('trade_id', tradeId)
    .order('observed_time', { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as ObservationWithTrade[];
}

/** Insert or update an observation. Returns its id. */
export async function saveObservation(id: string | null, fields: TradeInput): Promise<string> {
  const supabase = createClient();

  if (id) {
    const { error } = await supabase.from('observations').update(fields).eq('id', id);
    if (error) throw error;
    return id;
  }

  const uid = await userId();
  const { data, error } = await supabase
    .from('observations')
    .insert({ ...fields, user_id: uid })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

/** Deletes the row and its chart images; the screenshot rows cascade. */
export async function deleteObservation(id: string): Promise<void> {
  const supabase = createClient();
  const shots = await loadScreenshots(id, 'observation_id');
  if (shots.length > 0) {
    await supabase.storage.from('screenshots').remove(shots.map((s) => s.storage_path));
  }
  const { error } = await supabase.from('observations').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export async function loadReview(
  periodType: Review['period_type'],
  periodStart: string,
): Promise<Review | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('period_type', periodType)
    .eq('period_start', periodStart)
    .maybeSingle();
  if (error) throw error;
  return (data as Review) ?? null;
}

/** Batch-load the review rows for a set of period starts of one type. */
export async function loadReviews(
  periodType: Review['period_type'],
  periodStarts: string[],
): Promise<Review[]> {
  if (periodStarts.length === 0) return [];
  const supabase = createClient();
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('period_type', periodType)
    .in('period_start', periodStarts);
  if (error) throw error;
  return (data ?? []) as Review[];
}

export async function saveReview(fields: TradeInput): Promise<void> {
  const supabase = createClient();
  const uid = await userId();
  const { error } = await supabase
    .from('reviews')
    .upsert({ ...fields, user_id: uid }, { onConflict: 'user_id,period_type,period_start' });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Settings CRUD (taxonomies)
// ---------------------------------------------------------------------------

export type TaxonomyTable =
  | 'accounts'
  | 'instruments'
  | 'strategies'
  | 'confluences'
  | 'rule_breaks'
  | 'phenomena';

export async function createRow(table: TaxonomyTable, fields: TradeInput): Promise<void> {
  const supabase = createClient();
  const uid = await userId();
  const { error } = await supabase.from(table).insert({ ...fields, user_id: uid });
  if (error) throw error;
}

/** Same as createRow, but hands back the new id so the caller can select it. */
export async function createRowReturning(
  table: TaxonomyTable,
  fields: TradeInput,
): Promise<string> {
  const supabase = createClient();
  const uid = await userId();
  const { data, error } = await supabase
    .from(table)
    .insert({ ...fields, user_id: uid })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

/**
 * How many trades reference this taxonomy row (for `phenomena`: how many
 * observations).
 *
 * Deleting a row that is in use rewrites history: a deleted strategy nulls out
 * on past trades, and a deleted confluence or rule break is cascaded off them
 * entirely. Callers use this count to offer hiding instead of deleting.
 *
 * Returns `null` when the count could not be established. This is a HEAD
 * request, which comes back with an empty body, so a failure carries no usable
 * message — there is nothing worth surfacing as an error, and the honest answer
 * is "unknown". Callers must treat null as "might be in use" and warn anyway;
 * guessing zero here would let a tag be deleted out from under old trades.
 */
export async function countUsage(table: TaxonomyTable, id: string): Promise<number | null> {
  const supabase = createClient();

  const lookup: Partial<Record<TaxonomyTable, { from: string; column: string }>> = {
    strategies: { from: 'trades', column: 'strategy_id' },
    confluences: { from: 'trade_confluences', column: 'confluence_id' },
    rule_breaks: { from: 'trade_rule_breaks', column: 'rule_break_id' },
    accounts: { from: 'trades', column: 'account_id' },
    instruments: { from: 'trades', column: 'instrument_id' },
    phenomena: { from: 'observations', column: 'phenomenon_id' },
  };

  const target = lookup[table];
  if (!target) return 0;

  try {
    const { count, error } = await supabase
      .from(target.from)
      .select('*', { count: 'exact', head: true })
      .eq(target.column, id);

    if (error) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}

export async function updateRow(
  table: TaxonomyTable,
  id: string,
  fields: TradeInput,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from(table).update(fields).eq('id', id);
  if (error) throw error;
}

export async function deleteRow(table: TaxonomyTable, id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw error;
}
