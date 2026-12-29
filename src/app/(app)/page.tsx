'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { BreakdownTable } from '@/components/BreakdownTable';
import { EquityChart, MiniBar, PeriodBars } from '@/components/charts';
import { useI18n } from '@/components/LangProvider';
import { RangePicker } from '@/components/RangePicker';
import { EmptyState, ErrorBox, Loading, Panel, RBadge, toneClass } from '@/components/ui';
import { formatDateShort, rangeLabel, resolveRange } from '@/lib/dates';
import { useRefData, useStoredRange, useTrades } from '@/lib/hooks';
import {
  breakdownBy,
  computeStats,
  disciplineSplit,
  equityCurve,
  fmtFactor,
  fmtMoney,
  fmtPct,
  fmtR,
  type Stats,
} from '@/lib/metrics';
import type { TradeWithTags } from '@/lib/types';

export default function DashboardPage() {
  const [rangeKey, setRangeKey] = useStoredRange();
  const { data: trades, loading, error } = useTrades(rangeKey);
  const { data: ref } = useRefData();
  const { lang, t } = useI18n();

  const range = resolveRange(rangeKey);
  const stats = useMemo(() => computeStats(trades), [trades]);
  const curve = useMemo(
    () => equityCurve(trades, range.granularity, lang),
    [trades, range.granularity, lang],
  );
  const discipline = useMemo(() => disciplineSplit(trades), [trades]);

  const byStrategy = useMemo(
    () =>
      breakdownBy(trades, (tr) => {
        const s = ref.strategies.find((x) => x.id === tr.strategy_id);
        return s ? { key: s.id, label: s.name } : { key: 'none', label: t('Untagged', '未标记') };
      }),
    [trades, ref.strategies, t],
  );

  const recent = trades.slice(0, 6);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('Dashboard', '总览')}</h1>
        <span className="text-sm text-ink-3">{rangeLabel(rangeKey, lang)}</span>
      </header>

      <RangePicker value={rangeKey} onChange={setRangeKey} />

      {error != null && <ErrorBox error={error} />}

      {loading ? (
        <Loading />
      ) : trades.length === 0 ? (
        <EmptyState
          title={t('Nothing logged in this period', '这段时间没有记录')}
          hint={t(
            'Pick a wider range, or log a trade to start building the record.',
            '换一个更长的时间段,或者记一笔交易开始积累数据。',
          )}
          action={
            <Link href="/trades/new" className="btn btn-primary">
              {t('Journal', '记一笔')}
            </Link>
          }
        />
      ) : (
        <>
          <section className="card grid lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0 p-4 md:p-5">
              <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
                <div>
                  <h2 className="section-title">{t('Net R', '净 R')}</h2>
                  <p
                    className={`num mt-1 text-[2.5rem] font-semibold leading-none tracking-tight ${toneClass(stats.netR)}`}
                  >
                    {fmtR(stats.netR, 1)}
                  </p>
                </div>
                <dl className="flex flex-wrap gap-x-8 gap-y-3">
                  <Metric
                    label={t('Win rate', '胜率')}
                    value={fmtPct(stats.winRate)}
                    sub={t(
                      `${stats.wins}W · ${stats.losses}L · ${stats.breakevens}BE`,
                      `${stats.wins} 盈 · ${stats.losses} 亏 · ${stats.breakevens} 保本`,
                    )}
                  />
                  <Metric
                    label={t('Expectancy', '期望值')}
                    value={fmtR(stats.avgR)}
                    sub={t(
                      `per trade, ${stats.scored} of ${stats.total} scored`,
                      `每笔,${stats.total} 笔中 ${stats.scored} 笔有 R`,
                    )}
                    tone={toneClass(stats.avgR)}
                  />
                </dl>
              </div>
              <div className="mt-5">
                <EquityChart points={curve} height={300} />
              </div>
              <p className="mt-1 text-xs text-ink-3">
                {t(
                  'Cumulative R. Dollar size changes; R does not.',
                  '累计 R。美元仓位会变,R 不会。',
                )}
              </p>
            </div>

            <DisciplineColumn split={discipline} />
          </section>

          <dl className="card grid grid-cols-2 gap-x-4 gap-y-4 p-4 sm:grid-cols-3 md:p-5 lg:grid-cols-5">
            <Metric
              label={t('Net P&L', '净盈亏')}
              value={fmtMoney(stats.netPnl)}
              tone={toneClass(stats.netPnl)}
            />
            <Metric label={t('Profit factor', '盈亏比')} value={fmtFactor(stats.profitFactor)} />
            <Metric
              label={t('Max drawdown', '最大回撤')}
              value={`${stats.maxDrawdownR.toFixed(1)}R`}
            />
            <Metric
              label={t('Avg win / loss', '平均盈 / 亏')}
              value={`${stats.avgWinR.toFixed(2)} / ${stats.avgLossR.toFixed(2)}`}
              sub={t('in R', '单位 R')}
            />
            <Metric
              label={t('Worst streak', '最长连亏')}
              value={`${stats.maxLossStreak}`}
              sub={t('losses in a row', '连续亏损笔数')}
            />
          </dl>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title={t(
                `R per ${range.granularity}`,
                `每${{ day: '日', week: '周', month: '月', year: '年' }[range.granularity]} R`,
              )}
            >
              <PeriodBars points={curve} height={236} />
            </Panel>

            <Panel
              title={t('Recent trades', '最近交易')}
              right={
                <Link href="/trades" className="text-sm text-accent hover:underline">
                  {t('See all', '查看全部')}
                </Link>
              }
            >
              <RecentTrades trades={recent} />
            </Panel>
          </div>

          <Panel
            title={t('By strategy', '按策略')}
            desc={t('Which of your systems actually earns its place.', '哪套系统真正值得保留。')}
            right={
              <Link href="/analytics" className="text-sm text-accent hover:underline">
                {t('All breakdowns', '全部分析')}
              </Link>
            }
          >
            <BreakdownTable rows={byStrategy} nameHeader={t('Strategy', '策略')} />
          </Panel>
        </>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  sub,
  tone = 'text-ink',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: string;
}) {
  return (
    <div>
      <dt className="section-title">{label}</dt>
      <dd className={`num mt-0.5 text-xl font-semibold tracking-tight ${tone}`}>{value}</dd>
      {sub && <dd className="num text-xs text-ink-3">{sub}</dd>}
    </div>
  );
}

function RecentTrades({ trades }: { trades: TradeWithTags[] }) {
  const { lang, t } = useI18n();
  return (
    <ul className="divide-y divide-line-soft">
      {trades.map((tr) => (
        <li key={tr.id}>
          <Link
            href={`/trades/${tr.id}`}
            className="flex items-center gap-3 -mx-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-surface-2"
          >
            <span className="num w-14 shrink-0 text-xs text-ink-3">
              {formatDateShort(tr.trade_date, lang)}
            </span>
            <span className="text-sm font-medium">{tr.symbol}</span>
            <span
              className="text-xs font-medium text-ink-2"
            >
              {tr.direction === 'long' ? t('Long', '多') : t('Short', '空')}
            </span>
            {!tr.followed_rules && (
              <span className="rounded bg-loss-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold text-loss">
                {t('Rule break', '违规')}
              </span>
            )}
            <span className="ml-auto">
              <RBadge r={tr.r_multiple} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The headline insight: what your system earns when you follow it, versus what
 * your habits cost when you do not. All four bars share one scale.
 */
function DisciplineColumn({ split }: { split: ReturnType<typeof disciplineSplit> }) {
  const { followed, broke, inPlan, offPlan, breakRate } = split;
  const { t } = useI18n();
  const max = Math.max(...[followed, broke, inPlan, offPlan].map((s) => Math.abs(s.netR)), 1e-6);

  return (
    <div className="border-t border-line-soft p-4 md:p-5 lg:border-l lg:border-t-0">
      <h2 className="text-[0.9375rem] font-semibold">{t('Discipline', '纪律')}</h2>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
        {t(
          'Rule-following trades measure your edge. Rule-breaking trades measure your leak.',
          '守规则的交易衡量你的优势,违规的交易衡量你的漏洞。',
        )}
      </p>

      <div className="mt-4 space-y-3.5">
        <SplitRow title={t('Followed the rules', '守规则')} stats={followed} max={max} />
        <SplitRow title={t('Broke the rules', '违规')} stats={broke} max={max} />
      </div>
      <div className="mt-4 space-y-3.5 border-t border-line-soft pt-4">
        <SplitRow title={t('In plan', '计划内')} stats={inPlan} max={max} />
        <SplitRow title={t('Off plan', '计划外')} stats={offPlan} max={max} />
      </div>

      {broke.total > 0 && (
        <p className="mt-4 text-sm leading-relaxed text-ink-2">
          {t('You broke your rules on ', '你有 ')}
          <b className="num text-ink">{fmtPct(breakRate)}</b>
          {t(' of trades. Those trades came to ', ' 的交易违规,这些交易合计 ')}
          <b className={`num ${toneClass(broke.netR)}`}>{fmtR(broke.netR, 1)}</b>
          {broke.netR < 0 && followed.netR > 0 && (
            <>
              {t(' — without them this period would read ', ' —— 没有它们,这段时间会是 ')}
              <b className="num text-win">{fmtR(followed.netR, 1)}</b>
              {t(' instead of ', ',而不是 ')}
              <b className={`num ${toneClass(followed.netR + broke.netR)}`}>
                {fmtR(followed.netR + broke.netR, 1)}
              </b>
            </>
          )}
          {t('.', '。')}
        </p>
      )}
    </div>
  );
}

function SplitRow({ title, stats, max }: { title: string; stats: Stats; max: number }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        <p className={`num text-lg font-semibold leading-tight ${toneClass(stats.netR)}`}>
          {fmtR(stats.netR, 1)}
        </p>
      </div>
      <div className="my-1.5">
        <MiniBar value={stats.netR} max={max} />
      </div>
      <p className="num text-xs text-ink-3">
        {t(
          `${stats.total} trades · ${fmtPct(stats.winRate)} win · ${fmtR(stats.avgR)} avg`,
          `${stats.total} 笔 · 胜率 ${fmtPct(stats.winRate)} · 平均 ${fmtR(stats.avgR)}`,
        )}
      </p>
    </div>
  );
}
