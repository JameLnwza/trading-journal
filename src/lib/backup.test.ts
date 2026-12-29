import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@/lib/supabase/client';
import { BACKUP_TABLES, buildBackup } from './backup';

vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));

/** A stand-in for the query builder: select().order().range() → rows. */
function fakeSupabase(rowCounts: Partial<Record<string, number>>) {
  const requests: string[] = [];
  const client = {
    from(table: string) {
      const builder = {
        select: () => builder,
        order: () => builder,
        range(from: number, to: number) {
          requests.push(`${table}:${from}-${to}`);
          const total = rowCounts[table] ?? 0;
          const n = Math.max(0, Math.min(to + 1, total) - from);
          const data = Array.from({ length: n }, (_, i) => ({ id: `${table}-${from + i}` }));
          return Promise.resolve({ data, error: null });
        },
      };
      return builder;
    },
  };
  return { client, requests };
}

describe('BACKUP_TABLES', () => {
  it('covers every table in supabase/schema.sql', () => {
    const sql = readFileSync(new URL('../../supabase/schema.sql', import.meta.url), 'utf8');
    const tables = [...sql.matchAll(/create table if not exists\s+(\w+)/gi)].map((m) => m[1]);
    expect([...BACKUP_TABLES].sort()).toEqual([...new Set(tables)].sort());
  });
});

describe('buildBackup', () => {
  it('pages through tables larger than one PostgREST response', async () => {
    const fake = fakeSupabase({ trades: 2005, accounts: 3 });
    vi.mocked(createClient).mockReturnValue(fake.client as never);

    const backup = await buildBackup();

    expect(backup.format).toBe('jun-trading-journal-backup');
    expect(backup.counts.trades).toBe(2005);
    expect(new Set(backup.tables.trades.map((r) => r.id)).size).toBe(2005);
    expect(backup.counts.accounts).toBe(3);
    expect(backup.counts.reviews).toBe(0);
    expect(fake.requests.filter((r) => r.startsWith('trades:'))).toEqual([
      'trades:0-999',
      'trades:1000-1999',
      'trades:2000-2999',
    ]);
  });

  it('fails instead of producing a partial backup', async () => {
    const builder = {
      select: () => builder,
      order: () => builder,
      range: () => Promise.resolve({ data: null, error: { message: 'JWT expired' } }),
    };
    vi.mocked(createClient).mockReturnValue({ from: () => builder } as never);

    await expect(buildBackup()).rejects.toMatchObject({ message: 'JWT expired' });
  });
});
