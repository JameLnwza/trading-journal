'use client';

// Full export of the owner's data as one JSON file. The free Supabase tier has
// no point-in-time restore, so this download is the safety net.

import { createClient } from '@/lib/supabase/client';

/** Every table in supabase/schema.sql. backup.test.ts fails if one is missing. */
export const BACKUP_TABLES = [
  'accounts',
  'instruments',
  'strategies',
  'confluences',
  'rule_breaks',
  'daily_plans',
  'trades',
  'trade_confluences',
  'trade_rule_breaks',
  'trade_screenshots',
  'reviews',
  'phenomena',
  'observations',
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];

export interface Backup {
  format: 'jun-trading-journal-backup';
  version: 1;
  exported_at: string;
  counts: Record<BackupTable, number>;
  tables: Record<BackupTable, Record<string, unknown>[]>;
}

// PostgREST caps one response at 1000 rows by default, so page through.
const PAGE = 1000;

/** A stable sort for paging. The join tables have a composite key and no `id`. */
function orderColumns(table: BackupTable): string[] {
  if (table === 'trade_confluences') return ['trade_id', 'confluence_id'];
  if (table === 'trade_rule_breaks') return ['trade_id', 'rule_break_id'];
  return ['id'];
}

async function fetchAll(table: BackupTable): Promise<Record<string, unknown>[]> {
  const supabase = createClient();
  const rows: Record<string, unknown>[] = [];

  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select('*');
    for (const col of orderColumns(table)) q = q.order(col);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if (!data || data.length < PAGE) break;
  }

  return rows;
}

/** Reads every table. Throws rather than returning a partial backup. */
export async function buildBackup(): Promise<Backup> {
  const results = await Promise.all(BACKUP_TABLES.map(fetchAll));

  const tables = {} as Backup['tables'];
  const counts = {} as Backup['counts'];
  BACKUP_TABLES.forEach((table, i) => {
    tables[table] = results[i];
    counts[table] = results[i].length;
  });

  return {
    format: 'jun-trading-journal-backup',
    version: 1,
    exported_at: new Date().toISOString(),
    counts,
    tables,
  };
}
