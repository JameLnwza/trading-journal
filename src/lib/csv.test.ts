import { describe, expect, it } from 'vitest';
import { makeTrade } from '@/test/factories';
import { tradesToCsv } from './csv';
import type { RefData } from './data';

/** Minimal RFC 4180 reader, enough to check that quoting survives a round trip. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

const ref = {
  accounts: [{ id: 'a1', name: 'Main' }],
  instruments: [],
  strategies: [{ id: 's1', name: 'TCISD Reversal' }],
  confluences: [
    { id: 'c1', name: 'Absorption' },
    { id: 'c2', name: 'GEX' },
  ],
  ruleBreaks: [{ id: 'rb1', name: 'Moved TP' }],
} as unknown as RefData;

describe('tradesToCsv', () => {
  it('writes a 31-column header and one row per trade', () => {
    const rows = parseCsv(tradesToCsv([makeTrade(), makeTrade()], ref));
    expect(rows).toHaveLength(3);
    expect(rows[0].slice(0, 3)).toEqual(['date', 'seq_no', 'symbol']);
    for (const r of rows) expect(r).toHaveLength(31);
  });

  it('resolves tag names and escapes commas, quotes and newlines in notes', () => {
    const trade = makeTrade({
      trade_date: '2026-09-14',
      seq_no: 2,
      symbol: 'MNQ',
      direction: 'long',
      session: 'ny_open',
      account_id: 'a1',
      strategy_id: 's1',
      confluence_ids: ['c1', 'c2'],
      entry_price: 21000,
      stop_price: 20990,
      target_price: 21030,
      exit_price: 21020,
      size: 2,
      planned_risk: 40,
      planned_rr: 3,
      r_multiple: 2,
      mae_r: -0.5,
      mfe_r: 2.5,
      outcome: 'win',
      exit_reason: 'manual_profit',
      pnl: 80,
      in_plan: true,
      followed_rules: false,
      rule_break_ids: ['rb1'],
      mood_before: 4,
      confidence_before: 3,
      mood_after: 5,
      setup_notes: 'absorption, then TCISD',
      execution_notes: '他说 "等回踩"\n然后入场',
      lesson: null,
      improvement: '',
    });

    const [, row] = parseCsv(tradesToCsv([trade], ref));
    expect(row).toEqual([
      '2026-09-14',
      '2',
      'MNQ',
      'long',
      'ny_open',
      'Main',
      'TCISD Reversal',
      'Absorption | GEX',
      '21000',
      '20990',
      '21030',
      '21020',
      '2',
      '40',
      '3.000',
      '2.000',
      '-0.500',
      '2.500',
      'win',
      'manual_profit',
      '80',
      'yes',
      'no',
      'Moved TP',
      '4',
      '3',
      '5',
      'absorption, then TCISD',
      '他说 "等回踩"\n然后入场',
      '',
      '',
    ]);
  });

  it('leaves blanks for an unscored imported trade', () => {
    const [, row] = parseCsv(tradesToCsv([makeTrade({ strategy_id: 'gone', outcome: 'loss' })], ref));
    expect(row[6]).toBe(''); // unknown strategy
    expect(row.slice(8, 18)).toEqual(Array(10).fill(''));
    expect(row[18]).toBe('loss');
  });
});
