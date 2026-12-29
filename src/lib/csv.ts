'use client';

import type { RefData } from './data';
import { downloadFile } from './download';
import type { TradeWithTags } from './types';

function cell(value: unknown): string {
  if (value == null) return '';
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const HEADERS = [
  'date',
  'seq_no',
  'symbol',
  'direction',
  'session',
  'account',
  'strategy',
  'confluences',
  'entry',
  'stop',
  'target',
  'exit',
  'size',
  'planned_risk',
  'planned_rr',
  'r_multiple',
  'mae_r',
  'mfe_r',
  'outcome',
  'exit_reason',
  'pnl',
  'in_plan',
  'followed_rules',
  'rule_breaks',
  'mood_before',
  'confidence_before',
  'mood_after',
  'setup_notes',
  'execution_notes',
  'lesson',
  'improvement',
];

export function tradesToCsv(trades: TradeWithTags[], ref: RefData): string {
  const nameOf = (list: { id: string; name: string }[], id: string | null) =>
    id ? (list.find((x) => x.id === id)?.name ?? '') : '';

  const lines = [HEADERS.join(',')];

  for (const t of trades) {
    lines.push(
      [
        t.trade_date,
        t.seq_no,
        t.symbol,
        t.direction,
        t.session ?? '',
        nameOf(ref.accounts, t.account_id),
        nameOf(ref.strategies, t.strategy_id),
        t.confluence_ids.map((id) => nameOf(ref.confluences, id)).join(' | '),
        t.entry_price,
        t.stop_price,
        t.target_price,
        t.exit_price,
        t.size,
        t.planned_risk,
        t.planned_rr?.toFixed(3),
        t.r_multiple?.toFixed(3),
        t.mae_r?.toFixed(3),
        t.mfe_r?.toFixed(3),
        t.outcome ?? '',
        t.exit_reason ?? '',
        t.pnl,
        t.in_plan ? 'yes' : 'no',
        t.followed_rules ? 'yes' : 'no',
        t.rule_break_ids.map((id) => nameOf(ref.ruleBreaks, id)).join(' | '),
        t.mood_before,
        t.confidence_before,
        t.mood_after,
        t.setup_notes,
        t.execution_notes,
        t.lesson,
        t.improvement,
      ]
        .map(cell)
        .join(','),
    );
  }

  return lines.join('\n');
}

export function downloadCsv(filename: string, csv: string): void {
  // The BOM keeps Excel from mangling Chinese text.
  downloadFile(filename, '﻿' + csv, 'text/csv;charset=utf-8');
}
