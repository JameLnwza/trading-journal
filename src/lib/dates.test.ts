import { describe, expect, it } from 'vitest';
import {
  addDays,
  addPeriods,
  bucketLabel,
  childStarts,
  formatDate,
  formatDateShort,
  formatMonth,
  inRange,
  isoWeekNumber,
  monthEnd,
  periodLabel,
  quarterEnd,
  quarterOf,
  quarterStart,
  rangeLabel,
  resolveRange,
  weekEnd,
  weekStart,
  weekdayName,
} from './dates';

describe('day arithmetic', () => {
  it('crosses month, year and leap-day boundaries', () => {
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('knows the weekday', () => {
    expect(weekdayName('2026-09-14')).toBe('Mon');
    expect(weekdayName('2026-09-13')).toBe('Sun');
  });
});

describe('weeks', () => {
  it('start on Monday, including when the date is a Sunday', () => {
    expect(weekStart('2026-09-15')).toBe('2026-09-14');
    expect(weekStart('2026-09-14')).toBe('2026-09-14');
    expect(weekStart('2026-09-13')).toBe('2026-09-07');
    expect(weekEnd('2026-09-15')).toBe('2026-09-20');
  });

  it('are numbered ISO 8601 style across year ends', () => {
    expect(isoWeekNumber('2026-01-01')).toBe(1);
    expect(isoWeekNumber('2026-09-14')).toBe(38);
    expect(isoWeekNumber('2024-12-30')).toBe(1); // belongs to 2025's week 1
    expect(isoWeekNumber('2021-01-03')).toBe(53); // belongs to 2020's week 53
  });
});

describe('months and quarters', () => {
  it('end on the right day, leap years included', () => {
    expect(monthEnd('2024-02-10')).toBe('2024-02-29');
    expect(monthEnd('2026-02-10')).toBe('2026-02-28');
    expect(monthEnd('2026-09-15')).toBe('2026-09-30');
  });

  it('group months into quarters', () => {
    expect(quarterOf('2026-01-01')).toBe(1);
    expect(quarterOf('2026-08-15')).toBe(3);
    expect(quarterOf('2026-12-31')).toBe(4);
    expect(quarterStart('2026-08-15')).toBe('2026-07-01');
    expect(quarterEnd('2026-08-15')).toBe('2026-09-30');
  });
});

describe('review periods', () => {
  it('label each level', () => {
    expect(periodLabel('week', '2026-09-15')).toBe('Week 38 · 14 Sep – 20 Sep');
    expect(periodLabel('month', '2026-09-15')).toBe('Sep 2026');
    expect(periodLabel('quarter', '2026-09-15')).toBe('Q3 2026');
    expect(periodLabel('year', '2026-09-15')).toBe('2026');
  });

  it('step whole periods forwards and back', () => {
    expect(addPeriods('week', '2026-09-16', 1)).toBe('2026-09-21');
    expect(addPeriods('month', '2026-01-31', 1)).toBe('2026-02-01');
    expect(addPeriods('quarter', '2026-08-15', -1)).toBe('2026-04-01');
    expect(addPeriods('year', '2026-09-15', -1)).toBe('2025-01-01');
  });

  it('list child periods, with boundary weeks under the month their Monday is in', () => {
    expect(childStarts('quarter', '2026-08-01')).toEqual(['2026-07-01', '2026-08-01', '2026-09-01']);
    // 1 Sep 2026 is a Tuesday, so the first week listed starts 31 Aug.
    expect(childStarts('month', '2026-09-15')).toEqual([
      '2026-08-31',
      '2026-09-07',
      '2026-09-14',
      '2026-09-21',
      '2026-09-28',
    ]);
    expect(childStarts('week', '2026-09-15')).toEqual([]);
  });
});

describe('range presets', () => {
  const ref = '2026-09-15';

  it('resolve relative to the reference day', () => {
    expect(resolveRange('this_week', ref)).toMatchObject({ from: '2026-09-14', to: '2026-09-20' });
    expect(resolveRange('last_week', ref)).toMatchObject({ from: '2026-09-07', to: '2026-09-13' });
    expect(resolveRange('this_month', ref)).toMatchObject({ from: '2026-09-01', to: '2026-09-30' });
    expect(resolveRange('last_30', ref)).toMatchObject({ from: '2026-08-17', to: ref });
    expect(resolveRange('last_90', ref)).toMatchObject({ from: '2026-06-18', to: ref });
    expect(resolveRange('this_year', ref)).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
    expect(resolveRange('all', ref)).toMatchObject({ from: null, to: null });
  });

  it('handles last month across a year boundary', () => {
    expect(resolveRange('last_month', '2026-01-15')).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31',
    });
  });

  it('includes both ends and treats null as unbounded', () => {
    const sep = resolveRange('this_month', ref);
    expect(inRange('2026-09-01', sep)).toBe(true);
    expect(inRange('2026-09-30', sep)).toBe(true);
    expect(inRange('2026-10-01', sep)).toBe(false);
    expect(inRange('2023-09-01', resolveRange('all', ref))).toBe(true);
  });
});

describe('labels', () => {
  it('format buckets and dates', () => {
    expect(bucketLabel('2026-09-05', 'day')).toBe('Sep 5');
    expect(bucketLabel('2026-09-14', 'week')).toBe('W38');
    expect(bucketLabel('2026-09-01', 'month')).toBe('Sep 26');
    expect(bucketLabel('2026-01-01', 'year')).toBe('2026');
    expect(formatDate('2026-09-05')).toBe('5 Sep 2026');
  });

  it('switch to Chinese when asked', () => {
    expect(formatDate('2026-09-05', 'zh')).toBe('2026年9月5日');
    expect(formatDateShort('2026-09-05', 'zh')).toBe('9月5日');
    expect(formatMonth('2026-10-01', 'zh')).toBe('2026年10月');
    expect(formatMonth('2026-10-01')).toBe('October 2026');
    expect(bucketLabel('2026-09-05', 'day', 'zh')).toBe('9/5');
    expect(bucketLabel('2026-09-01', 'month', 'zh')).toBe('26年9月');
    expect(periodLabel('week', '2026-09-15', 'zh')).toBe('第 38 周 · 9月14日 – 9月20日');
    expect(periodLabel('month', '2026-09-15', 'zh')).toBe('2026年9月');
    expect(periodLabel('quarter', '2026-09-15', 'zh')).toBe('2026 Q3');
    expect(weekdayName('2026-09-14', 'zh')).toBe('周一');
    expect(rangeLabel('this_week', 'zh')).toBe('本周');
    expect(resolveRange('this_week', '2026-09-15').label).toBe('This week');
  });
});
