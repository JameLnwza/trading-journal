// Date helpers. Everything works on plain 'YYYY-MM-DD' strings so a trade
// never drifts across a day boundary because of a timezone.

import type { Lang } from './i18n';
import type { PeriodType } from './types';

export type Granularity = 'day' | 'week' | 'month' | 'year';

const DAY_MS = 24 * 60 * 60 * 1000;

function toUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUTC(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today in the browser's local timezone, as YYYY-MM-DD. */
export function today(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const d = toUTC(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUTC(d);
}

export function addMonths(dateStr: string, months: number): string {
  const d = toUTC(dateStr);
  d.setUTCMonth(d.getUTCMonth() + months);
  return fromUTC(d);
}

/** Monday of the ISO week containing dateStr. */
export function weekStart(dateStr: string): string {
  const d = toUTC(dateStr);
  const dow = d.getUTCDay(); // 0 = Sunday
  d.setUTCDate(d.getUTCDate() + (dow === 0 ? -6 : 1 - dow));
  return fromUTC(d);
}

export function weekEnd(dateStr: string): string {
  return addDays(weekStart(dateStr), 6);
}

export function monthStart(dateStr: string): string {
  return dateStr.slice(0, 8) + '01';
}

export function monthEnd(dateStr: string): string {
  return addDays(addMonths(monthStart(dateStr), 1), -1);
}

export function yearStart(dateStr: string): string {
  return dateStr.slice(0, 4) + '-01-01';
}

export function yearEnd(dateStr: string): string {
  return dateStr.slice(0, 4) + '-12-31';
}

/** 1–4. */
export function quarterOf(dateStr: string): number {
  return Math.floor((Number(dateStr.slice(5, 7)) - 1) / 3) + 1;
}

export function quarterStart(dateStr: string): string {
  const firstMonth = (quarterOf(dateStr) - 1) * 3 + 1;
  return `${dateStr.slice(0, 4)}-${String(firstMonth).padStart(2, '0')}-01`;
}

export function quarterEnd(dateStr: string): string {
  return addDays(addMonths(quarterStart(dateStr), 3), -1);
}

// ---------------------------------------------------------------------------
// Review periods — the week / month / quarter / year hierarchy used by /review
// ---------------------------------------------------------------------------

/** First day of the period `kind` that contains `ref`. */
export function periodStart(kind: PeriodType, ref: string): string {
  switch (kind) {
    case 'week':
      return weekStart(ref);
    case 'month':
      return monthStart(ref);
    case 'quarter':
      return quarterStart(ref);
    case 'year':
      return yearStart(ref);
  }
}

/** Last day of the period `kind` that contains `ref`. */
export function periodEnd(kind: PeriodType, ref: string): string {
  switch (kind) {
    case 'week':
      return weekEnd(ref);
    case 'month':
      return monthEnd(ref);
    case 'quarter':
      return quarterEnd(ref);
    case 'year':
      return yearEnd(ref);
  }
}

/** Shift the anchor by `n` whole periods (n may be negative). */
export function addPeriods(kind: PeriodType, ref: string, n: number): string {
  switch (kind) {
    case 'week':
      return addDays(weekStart(ref), n * 7);
    case 'month':
      return addMonths(monthStart(ref), n);
    case 'quarter':
      return addMonths(quarterStart(ref), n * 3);
    case 'year':
      return addMonths(yearStart(ref), n * 12);
  }
}

export function periodLabel(kind: PeriodType, ref: string, lang: Lang = 'en'): string {
  const s = periodStart(kind, ref);
  const [y, m] = s.split('-');
  const zh = lang === 'zh';
  switch (kind) {
    case 'week': {
      const span = `${formatDateShort(s, lang)} – ${formatDateShort(periodEnd(kind, ref), lang)}`;
      return zh ? `第 ${isoWeekNumber(s)} 周 · ${span}` : `Week ${isoWeekNumber(s)} · ${span}`;
    }
    case 'month':
      return zh ? `${y}年${Number(m)}月` : `${MONTHS[Number(m) - 1]} ${y}`;
    case 'quarter':
      return zh ? `${y} Q${quarterOf(s)}` : `Q${quarterOf(s)} ${y}`;
    case 'year':
      return zh ? `${y}年` : y;
  }
}

/** "week" / "周" — the noun for a review period. */
export function periodNoun(kind: PeriodType, lang: Lang = 'en'): string {
  if (lang === 'en') return kind;
  return { week: '周', month: '月', quarter: '季度', year: '年' }[kind];
}

/** The period one level down, or null for a week (its children are days). */
export function childKind(kind: PeriodType): PeriodType | null {
  switch (kind) {
    case 'week':
      return null;
    case 'month':
      return 'week';
    case 'quarter':
      return 'month';
    case 'year':
      return 'quarter';
  }
}

/**
 * Start dates of the child periods that make up `kind` at `ref`. Month → weeks
 * uses ISO weeks, so a boundary week is listed under whichever month its Monday
 * falls in — its stats are clipped to the parent's date range at render time.
 */
export function childStarts(kind: PeriodType, ref: string): string[] {
  const ck = childKind(kind);
  if (!ck) return [];
  const end = periodEnd(kind, ref);
  const out: string[] = [];
  let cur = periodStart(ck, periodStart(kind, ref));
  for (let i = 0; i < 60 && cur <= end; i++) {
    out.push(cur);
    cur = addPeriods(ck, cur, 1);
  }
  return out;
}

/** ISO 8601 week number (1-53). */
export function isoWeekNumber(dateStr: string): number {
  const d = toUTC(dateStr);
  const dayNum = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // nearest Thursday
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const fDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fDayNum + 3);
  return 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * DAY_MS));
}

/** Weekday name, Mon-Sun. Also a stable grouping key, so English unless asked. */
export function weekdayName(dateStr: string, lang: Lang = 'en'): string {
  const day = toUTC(dateStr).getUTCDay();
  return lang === 'zh' ? WEEKDAYS_ZH[day] : WEEKDAYS[day];
}

/** Sunday-first. */
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/** Translate an English weekday key from WEEKDAYS. */
export function weekdayLabel(key: string, lang: Lang): string {
  const i = WEEKDAYS.indexOf(key);
  return lang === 'zh' && i >= 0 ? WEEKDAYS_ZH[i] : key;
}

/** Sort key that groups trades into day / week / month / year buckets. */
export function bucketKey(dateStr: string, g: Granularity): string {
  switch (g) {
    case 'day':
      return dateStr;
    case 'week':
      return weekStart(dateStr);
    case 'month':
      return monthStart(dateStr);
    case 'year':
      return yearStart(dateStr);
  }
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function bucketLabel(key: string, g: Granularity, lang: Lang = 'en'): string {
  const [y, m, d] = key.split('-');
  const zh = lang === 'zh';
  switch (g) {
    case 'day':
      return zh ? `${Number(m)}/${Number(d)}` : `${MONTHS[Number(m) - 1]} ${Number(d)}`;
    case 'week':
      return `W${isoWeekNumber(key)}`;
    case 'month':
      return zh ? `${y.slice(2)}年${Number(m)}月` : `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
    case 'year':
      return y;
  }
}

export function formatDate(dateStr: string, lang: Lang = 'en'): string {
  const [y, m, d] = dateStr.split('-');
  if (lang === 'zh') return `${y}年${Number(m)}月${Number(d)}日`;
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function formatDateShort(dateStr: string, lang: Lang = 'en'): string {
  const [, m, d] = dateStr.split('-');
  if (lang === 'zh') return `${Number(m)}月${Number(d)}日`;
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}

/** "October 2026" / "2026年10月" — a calendar month heading. */
export function formatMonth(dateStr: string, lang: Lang = 'en'): string {
  const [y, m] = dateStr.split('-');
  if (lang === 'zh') return `${y}年${Number(m)}月`;
  return `${MONTHS_LONG[Number(m) - 1]} ${y}`;
}

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** A timestamp as a short local date + time, e.g. for "last saved". */
export function formatTimestamp(iso: string, lang: Lang = 'en', withYear = false): string {
  return new Date(iso).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ---------------------------------------------------------------------------
// Range presets used by the period switcher
// ---------------------------------------------------------------------------

export type RangeKey =
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'last_30'
  | 'last_90'
  | 'this_year'
  | 'all';

export interface DateRange {
  key: RangeKey;
  label: string;
  from: string | null; // null = unbounded
  to: string | null;
  /** Sensible bucket size when charting this range. */
  granularity: Granularity;
}

export const RANGE_KEYS: RangeKey[] = [
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'last_30',
  'last_90',
  'this_year',
  'all',
];

const RANGE_LABELS: Record<RangeKey, [string, string]> = {
  this_week: ['This week', '本周'],
  last_week: ['Last week', '上周'],
  this_month: ['This month', '本月'],
  last_month: ['Last month', '上月'],
  last_30: ['Last 30 days', '近 30 天'],
  last_90: ['Last 90 days', '近 90 天'],
  this_year: ['This year', '今年'],
  all: ['All time', '全部'],
};

export function rangeLabel(key: RangeKey, lang: Lang = 'en'): string {
  return RANGE_LABELS[key][lang === 'zh' ? 1 : 0];
}

export function resolveRange(key: RangeKey, ref: string = today(), lang: Lang = 'en'): DateRange {
  const label = rangeLabel(key, lang);
  switch (key) {
    case 'this_week':
      return { key, label, from: weekStart(ref), to: weekEnd(ref), granularity: 'day' };
    case 'last_week': {
      const lw = addDays(weekStart(ref), -7);
      return { key, label, from: lw, to: addDays(lw, 6), granularity: 'day' };
    }
    case 'this_month':
      return { key, label, from: monthStart(ref), to: monthEnd(ref), granularity: 'day' };
    case 'last_month': {
      const lm = addMonths(monthStart(ref), -1);
      return { key, label, from: lm, to: monthEnd(lm), granularity: 'day' };
    }
    case 'last_30':
      return { key, label, from: addDays(ref, -29), to: ref, granularity: 'day' };
    case 'last_90':
      return { key, label, from: addDays(ref, -89), to: ref, granularity: 'week' };
    case 'this_year':
      return { key, label, from: yearStart(ref), to: yearEnd(ref), granularity: 'month' };
    case 'all':
      return { key, label, from: null, to: null, granularity: 'month' };
  }
}

export function inRange(dateStr: string, range: DateRange): boolean {
  if (range.from && dateStr < range.from) return false;
  if (range.to && dateStr > range.to) return false;
  return true;
}
