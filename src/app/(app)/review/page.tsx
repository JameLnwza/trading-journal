'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/components/LangProvider';
import { ObservationCard, PhenomenonTable } from '@/components/ObservationViews';
import { ReviewTradeCard } from '@/components/ReviewTradeCard';
import {
  ErrorBox,
  Field,
  Loading,
  Panel,
  RBadge,
  Scale,
  StatCard,
  toneClass,
} from '@/components/ui';
import {
  loadObservations,
  loadPlans,
  loadReview,
  loadReviews,
  loadTrades,
  saveReview,
} from '@/lib/data';
import {
  addPeriods,
  childKind,
  childStarts,
  formatDateShort,
  periodEnd,
  periodLabel,
  periodNoun,
  periodStart,
  today,
  weekdayName,
  type Granularity,
} from '@/lib/dates';
import { labelOf, type Lang } from '@/lib/i18n';
import { useLocalState, useRefData } from '@/lib/hooks';
import {
  computeStats,
  disciplineSplit,
  equityCurve,
  fmtFactor,
  fmtPct,
  fmtR,
} from '@/lib/metrics';
import { phenomenonStats, untagged } from '@/lib/observations';
import {
  BIASES,
  RATING_DIMENSIONS,
  overallRating,
  type DailyPlan,
  type ObservationWithTrade,
  type PeriodType,
  type Phenomenon,
  type Review,
  type TradeWithTags,
} from '@/lib/types';

const KINDS: { value: PeriodType; label: string; zh: string }[] = [
  { value: 'week', label: 'Week', zh: '周' },
  { value: 'month', label: 'Month', zh: '月' },
  { value: 'quarter', label: 'Quarter', zh: '季度' },
  { value: 'year', label: 'Year', zh: '年' },
];

/** A rating dimension's label and hint in the current language. */
function dimText(d: (typeof RATING_DIMENSIONS)[number], lang: Lang) {
  return lang === 'zh' ? { label: d.zh, hint: d.zhHint } : { label: d.label, hint: d.hint };
}

const BUCKET_G: Record<PeriodType, Granularity> = {
  week: 'day',
  month: 'week',
  quarter: 'month',
  year: 'month',
};

function groupByDay(trades: TradeWithTags[]): [string, TradeWithTags[]][] {
  const m = new Map<string, TradeWithTags[]>();
  for (const t of trades) {
    const list = m.get(t.trade_date) ?? [];
    list.push(t);
    m.set(t.trade_date, list);
  }
  return [...m.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([d, ts]) => [d, ts.sort((x, y) => x.seq_no - y.seq_no)] as [string, TradeWithTags[]]);
}

const netROf = (ts: TradeWithTags[]) => ts.reduce((a, t) => a + (t.r_multiple ?? 0), 0);

export default function ReviewPage() {
  const [kind, setKind] = useLocalState<PeriodType>('journal.review.kind', 'week');
  const [anchor, setAnchor] = useState<string>(() => today());
  const { data: ref } = useRefData();
  const { lang, t } = useI18n();

  const [trades, setTrades] = useState<TradeWithTags[]>([]);
  const [observations, setObservations] = useState<ObservationWithTrade[]>([]);
  const [plans, setPlans] = useState<DailyPlan[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [prevReview, setPrevReview] = useState<Review | null>(null);
  const [childReviews, setChildReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const start = periodStart(kind, anchor);
  const end = periodEnd(kind, anchor);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const s = periodStart(kind, anchor);
    const e = periodEnd(kind, anchor);
    const prevS = periodStart(kind, addPeriods(kind, anchor, -1));
    const ck = childKind(kind);

    Promise.all([
      loadTrades(s, e),
      loadPlans(s, e),
      loadReview(kind, s),
      loadReview(kind, prevS),
      ck ? loadReviews(ck, childStarts(kind, anchor)) : Promise.resolve([] as Review[]),
      // Observations are a side panel; failing to load them must not block the review.
      loadObservations(s, e).catch(() => [] as ObservationWithTrade[]),
    ])
      .then(([tr, p, rv, prv, ch, obs]) => {
        if (cancelled) return;
        setTrades(tr);
        setObservations(obs);
        setPlans(p);
        setReview(rv);
        setPrevReview(prv);
        setChildReviews(ch);
      })
      .catch((err) => !cancelled && setError(err))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [kind, anchor]);

  const planByDate = useMemo(() => new Map(plans.map((p) => [p.plan_date, p])), [plans]);
  const confName = useMemo(
    () => new Map(ref.confluences.map((c) => [c.id, c.name])),
    [ref.confluences],
  );
  const breakName = useMemo(
    () => new Map(ref.ruleBreaks.map((b) => [b.id, b.name])),
    [ref.ruleBreaks],
  );
  const strategyName = (id: string | null) =>
    id ? ref.strategies.find((s) => s.id === id)?.name : undefined;

  const renderCard = (tr: TradeWithTags) => (
    <ReviewTradeCard
      key={tr.id}
      trade={tr}
      strategyName={strategyName(tr.strategy_id)}
      confluenceNames={tr.confluence_ids.map((id) => confName.get(id)).filter(Boolean) as string[]}
      ruleBreakNames={tr.rule_break_ids.map((id) => breakName.get(id)).filter(Boolean) as string[]}
    />
  );

  const stats = computeStats(trades);
  const disc = disciplineSplit(trades);
  const buckets = equityCurve(trades, BUCKET_G[kind], lang);
  const kindNoun = periodNoun(kind, lang);

  const isCurrent = start === periodStart(kind, today());
  const nextDisabled = periodStart(kind, addPeriods(kind, anchor, 1)) > today();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('Review', '复盘')}</h1>
        <div className="segments">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              className="segment"
              data-on={kind === k.value}
              aria-pressed={kind === k.value}
              onClick={() => setKind(k.value)}
            >
              {lang === 'zh' ? k.zh : k.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAnchor(addPeriods(kind, anchor, -1))}
          aria-label={t('Previous period', '上一期')}
          className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-2 transition-colors hover:text-ink"
        >
          ‹
        </button>
        <span className="text-sm font-medium">{periodLabel(kind, anchor, lang)}</span>
        <button
          type="button"
          onClick={() => setAnchor(addPeriods(kind, anchor, 1))}
          disabled={nextDisabled}
          aria-label={t('Next period', '下一期')}
          className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-2 transition-colors hover:text-ink disabled:opacity-30"
        >
          ›
        </button>
        {!isCurrent && (
          <button
            type="button"
            onClick={() => setAnchor(today())}
            className="text-xs text-accent hover:underline"
          >
            {t(`This ${kindNoun}`, `本${kindNoun}`)}
          </button>
        )}
      </div>

      {error != null && <ErrorBox error={error} />}

      {loading ? (
        <Loading />
      ) : (
        <>
          {prevReview?.focus_next?.trim() && (
            <div className="rounded-xl border border-line bg-surface-2 px-4 py-3">
              <p className="section-title">
                {t(`Last ${kindNoun} you set out to`, `上${kindNoun}给自己定的重点`)}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-2">
                {prevReview.focus_next}
              </p>
              {trades.length > 0 && (
                <p className="mt-2 text-xs text-ink-3">
                  {t(`This ${kindNoun}: broke rules on `, `本${kindNoun}:有 `)}
                  <b className={disc.breakRate > 0 ? 'text-loss' : 'text-ink-2'}>
                    {fmtPct(disc.breakRate)}
                  </b>
                  {t(' of trades', ' 的交易违规')}
                  {disc.ruleBreakCostR < 0 ? ` (${fmtR(disc.ruleBreakCostR, 1)})` : ''}
                  {t('.', '。')}
                </p>
              )}
            </div>
          )}

          <Panel
            title={t('The numbers', '数据')}
            desc={t('Written to be read against — not from memory.', '对着数据写,而不是凭记忆。')}
          >
            {trades.length === 0 ? (
              <p className="text-sm text-ink-3">
                {t(`No trades in this ${kindNoun}.`, `本${kindNoun}没有交易。`)}
              </p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                  <StatCard
                    label={t('Net R', '净 R')}
                    value={fmtR(stats.netR, 1)}
                    tone={stats.netR > 0 ? 'win' : stats.netR < 0 ? 'loss' : 'neutral'}
                    sub={t(`${stats.scored} scored`, `${stats.scored} 笔有 R`)}
                  />
                  <StatCard
                    label={t('Followed rules', '守规则')}
                    value={fmtR(disc.followed.netR, 1)}
                    tone={disc.followed.netR >= 0 ? 'win' : 'loss'}
                    sub={t(`${disc.followed.total} trades`, `${disc.followed.total} 笔`)}
                  />
                  <StatCard
                    label={t('Broke rules', '违规')}
                    value={fmtR(disc.broke.netR, 1)}
                    tone={disc.broke.netR >= 0 ? 'neutral' : 'loss'}
                    sub={t(`${disc.broke.total} trades`, `${disc.broke.total} 笔`)}
                  />
                  <StatCard
                    label={t('Win rate', '胜率')}
                    value={fmtPct(stats.winRate)}
                    sub={t(`${stats.total} total`, `共 ${stats.total} 笔`)}
                  />
                  <StatCard
                    label={t('Profit factor', '盈亏比')}
                    value={fmtFactor(stats.profitFactor)}
                    sub={t(`avg ${fmtR(stats.avgR)}`, `平均 ${fmtR(stats.avgR)}`)}
                  />
                  <StatCard
                    label={t('Best / worst', '最好 / 最差')}
                    value={`${fmtR(stats.bestR, 1)} / ${fmtR(stats.worstR, 1)}`}
                  />
                  <StatCard
                    label={t('Max drawdown', '最大回撤')}
                    value={`-${stats.maxDrawdownR.toFixed(1)}R`}
                    tone={stats.maxDrawdownR > 0 ? 'loss' : 'neutral'}
                    sub={t(`${stats.maxLossStreak} in a row`, `连亏 ${stats.maxLossStreak} 笔`)}
                  />
                  <StatCard
                    label={t('Break rate', '违规率')}
                    value={fmtPct(disc.breakRate)}
                    tone={disc.breakRate > 0 ? 'loss' : 'neutral'}
                  />
                </div>

                {buckets.length > 0 && <BucketBars points={buckets} />}
              </div>
            )}
          </Panel>

          <ObservationsPanel
            key={`obs:${kind}:${start}`}
            observations={observations}
            phenomena={ref.phenomena}
            kindNoun={kindNoun}
          />

          <PeriodSummary
            key={`${kind}:${start}`}
            kind={kind}
            start={start}
            initial={review}
          />

          {kind === 'week' ? (
            <TradeCards trades={trades} planByDate={planByDate} renderCard={renderCard} />
          ) : (
            <RollupBody
              kind={kind}
              anchor={anchor}
              periodEndStr={end}
              trades={trades}
              childReviews={childReviews}
              prevReview={prevReview}
              planByDate={planByDate}
              renderCard={renderCard}
            />
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function BucketBars({ points }: { points: ReturnType<typeof equityCurve> }) {
  const max = Math.max(...points.map((p) => Math.abs(p.periodR)), 1);
  return (
    <div className="space-y-1">
      {points.map((p) => (
        <div key={p.key} className="flex items-center gap-2 text-xs">
          <span className="w-16 shrink-0 text-ink-3">{p.label}</span>
          <div className="relative h-2 flex-1 rounded bg-surface-2">
            <div
              className={`absolute inset-y-0 rounded ${p.periodR >= 0 ? 'bg-win' : 'bg-loss'}`}
              style={{ width: `${(Math.abs(p.periodR) / max) * 100}%` }}
            />
          </div>
          <span className={`num w-12 text-right ${toneClass(p.periodR)}`}>{fmtR(p.periodR, 1)}</span>
          <span className="num w-5 text-right text-ink-3">{p.trades}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

/** What you noticed this period — the phenomenon scoreboard plus the notes. */
function ObservationsPanel({
  observations,
  phenomena,
  kindNoun,
}: {
  observations: ObservationWithTrade[];
  phenomena: Phenomenon[];
  kindNoun: string;
}) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  const rows = useMemo(() => phenomenonStats(observations, phenomena), [observations, phenomena]);
  const untaggedCount = untagged(observations, phenomena);
  const byId = useMemo(() => new Map(phenomena.map((p) => [p.id, p])), [phenomena]);

  return (
    <Panel
      title={t('Observations', '本期发现')}
      desc={t(
        'Phenomena you noticed, traded or not. Kept apart from the numbers above.',
        '这段时间发现的现象,有没有交易都算。不计入上面的交易数据。',
      )}
      right={
        <Link href="/observations" className="text-sm text-accent hover:underline">
          {t('All', '全部')}
        </Link>
      }
    >
      {observations.length === 0 ? (
        <p className="text-sm text-ink-3">
          {t(`Nothing recorded this ${kindNoun}.`, `本${kindNoun}没有记录。`)}
        </p>
      ) : (
        <div className="space-y-3">
          <PhenomenonTable rows={rows} untagged={untaggedCount} minSeen={3} />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="text-xs text-accent hover:underline"
          >
            {show
              ? t('Hide notes', '收起笔记')
              : t(
                  `Show ${observations.length} observation${observations.length === 1 ? '' : 's'}`,
                  `展开 ${observations.length} 条观察`,
                )}
          </button>
          {show && (
            <ul className="space-y-2">
              {observations.map((o) => (
                <ObservationCard
                  key={o.id}
                  obs={o}
                  phenomenon={o.phenomenon_id ? byId.get(o.phenomenon_id) : undefined}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------

function PeriodSummary({
  kind,
  start,
  initial,
}: {
  kind: PeriodType;
  start: string;
  initial: Review | null;
}) {
  const [f, setF] = useState({
    what_worked: initial?.what_worked ?? '',
    what_didnt: initial?.what_didnt ?? '',
    focus_next: initial?.focus_next ?? '',
    rating_plan: initial?.rating_plan ?? null,
    rating_patience: initial?.rating_patience ?? null,
    rating_risk: initial?.rating_risk ?? null,
    rating_recovery: initial?.rating_recovery ?? null,
    rating_journaling: initial?.rating_journaling ?? null,
  });
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const { lang, t } = useI18n();
  // Whether the row exists yet and what it last held are tracked here. Saving
  // used to reload the whole page for this, which blanked it mid-writing and
  // threw away scroll position and focus.
  const [exists, setExists] = useState(initial != null);
  const lastSaved = useRef(JSON.stringify(f));

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) =>
    setF((prev) => ({ ...prev, [k]: v }));

  const ratedCount = RATING_DIMENSIONS.filter((d) => f[d.key] != null).length;
  const overall = overallRating(f);

  async function save(next: typeof f) {
    // Leaving a field without changing it shouldn't write anything.
    const snapshot = JSON.stringify(next);
    if (snapshot === lastSaved.current) return;

    const anyRating = RATING_DIMENSIONS.some((d) => next[d.key] != null);
    const empty =
      !next.what_worked.trim() && !next.what_didnt.trim() && !next.focus_next.trim() && !anyRating;
    if (!exists && empty) return;

    setState('saving');
    try {
      await saveReview({
        period_type: kind,
        period_start: start,
        what_worked: next.what_worked.trim() || null,
        what_didnt: next.what_didnt.trim() || null,
        focus_next: next.focus_next.trim() || null,
        rating_plan: next.rating_plan,
        rating_patience: next.rating_patience,
        rating_risk: next.rating_risk,
        rating_recovery: next.rating_recovery,
        rating_journaling: next.rating_journaling,
        rating: overallRating(next),
      });
      lastSaved.current = snapshot;
      setExists(true);
      setState('saved');
      setTimeout(() => setState((s) => (s === 'saved' ? 'idle' : s)), 1500);
    } catch {
      // lastSaved is left alone, so leaving the next field retries.
      setState('error');
    }
  }

  return (
    <Panel
      title={t(
        `${kind[0].toUpperCase()}${kind.slice(1)} summary`,
        `${periodNoun(kind, 'zh')}总结`,
      )}
      desc={t(
        'Saves as you go. This is what next period reads first.',
        '边写边自动保存。下一期复盘时会先看到这里。',
      )}
      right={
        state === 'saving' ? (
          <span className="text-xs text-ink-3">{t('Saving…', '保存中…')}</span>
        ) : state === 'saved' ? (
          <span className="text-xs text-win">{t('Saved', '已保存')}</span>
        ) : state === 'error' ? (
          <span className="text-xs text-loss">
            {t('Not saved — retries when you leave a field', '未保存 —— 离开输入框时会重试')}
          </span>
        ) : null
      }
    >
      <div className="space-y-4">
        <Field label={t('What worked', '做对了什么')}>
          <textarea
            className="field"
            rows={3}
            placeholder="做对了什么…"
            value={f.what_worked}
            onChange={(e) => set('what_worked', e.target.value)}
            onBlur={() => save(f)}
          />
        </Field>
        <Field label={t("What didn't", '哪里出了问题')}>
          <textarea
            className="field"
            rows={3}
            placeholder="哪里出了问题…"
            value={f.what_didnt}
            onChange={(e) => set('what_didnt', e.target.value)}
            onBlur={() => save(f)}
          />
        </Field>
        <Field
          label={t('Focus next', '下阶段重点')}
          hint={t("Shown at the top of next period's review.", '会显示在下一期复盘的最上方。')}
        >
          <textarea
            className="field"
            rows={2}
            placeholder="下阶段重点…"
            value={f.focus_next}
            onChange={(e) => set('focus_next', e.target.value)}
            onBlur={() => save(f)}
          />
        </Field>

        <div className="space-y-3 border-t border-line-soft pt-4">
          <p className="section-title">
            {t('Self-rating · process, not P&L', '打法自评 · 评过程,不评盈亏')}
          </p>
          {RATING_DIMENSIONS.map((d) => (
            <Field key={d.key} label={dimText(d, lang).label} hint={dimText(d, lang).hint}>
              <Scale
                value={f[d.key]}
                onChange={(v) => {
                  const next = { ...f, [d.key]: v };
                  setF(next);
                  void save(next);
                }}
                lowLabel={t('Poor', '差')}
                highLabel={t('Great', '好')}
              />
            </Field>
          ))}
          <div className="rounded-lg bg-surface-2 px-3.5 py-2.5 text-sm">
            <span className="text-ink-3">{t('Overall ', '总分 ')}</span>
            <b className="num text-ink">{overall != null ? overall.toFixed(1) : '—'}</b>
            <span className="text-ink-3"> / 5</span>
            {ratedCount > 0 && ratedCount < RATING_DIMENSIONS.length && (
              <span className="text-xs text-ink-3">
                {' · '}
                {t(
                  `${ratedCount} of ${RATING_DIMENSIONS.length} rated`,
                  `已评 ${ratedCount} / ${RATING_DIMENSIONS.length} 项`,
                )}
              </span>
            )}
            <span className="ml-1 text-xs text-ink-3">
              {t('· average of the five above', '· 上面五项的平均')}
            </span>
          </div>
        </div>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------

function TradeCards({
  trades,
  planByDate,
  renderCard,
}: {
  trades: TradeWithTags[];
  planByDate: Map<string, DailyPlan>;
  renderCard: (t: TradeWithTags) => React.ReactNode;
}) {
  const { lang, t } = useI18n();
  if (trades.length === 0) {
    return <p className="px-1 text-sm text-ink-3">{t('No trades to review here.', '这里没有要复盘的交易。')}</p>;
  }
  return (
    <div className="space-y-5">
      {groupByDay(trades).map(([date, ts]) => {
        const plan = planByDate.get(date);
        return (
          <div key={date} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 border-b border-line-soft pb-1.5">
              <span className="text-sm font-semibold">
                {weekdayName(date, lang)} {formatDateShort(date, lang)}
              </span>
              <RBadge r={netROf(ts)} digits={1} />
              <span className="text-xs text-ink-3">
                {t(`${ts.length} trade${ts.length === 1 ? '' : 's'}`, `${ts.length} 笔`)}
              </span>
              {plan?.bias && (
                <span className="text-xs text-ink-3">
                  · {t('bias', '偏好')} {labelOf(BIASES, plan.bias, lang)}
                </span>
              )}
            </div>
            {plan?.day_review?.trim() && (
              <p className="whitespace-pre-wrap text-xs italic leading-relaxed text-ink-3">
                {plan.day_review}
              </p>
            )}
            {ts.map((t) => renderCard(t))}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------

function RollupBody({
  kind,
  anchor,
  periodEndStr,
  trades,
  childReviews,
  prevReview,
  planByDate,
  renderCard,
}: {
  kind: PeriodType;
  anchor: string;
  periodEndStr: string;
  trades: TradeWithTags[];
  childReviews: Review[];
  prevReview: Review | null;
  planByDate: Map<string, DailyPlan>;
  renderCard: (t: TradeWithTags) => React.ReactNode;
}) {
  const ck = childKind(kind)!;
  const starts = childStarts(kind, anchor);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const { lang, t } = useI18n();

  const toggle = (s: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  return (
    <div className="space-y-2">
      <ChildAverages ck={ck} childReviews={childReviews} prevReview={prevReview} />

      {starts.map((cs) => {
        const cEnd = periodEnd(ck, cs);
        const clipEnd = cEnd > periodEndStr ? periodEndStr : cEnd;
        const cTrades = trades.filter((tr) => tr.trade_date >= cs && tr.trade_date <= clipEnd);
        const cReview = childReviews.find((r) => r.period_start === cs);
        const isOpen = open.has(cs);
        const hasNotes = !!(
          cReview?.what_worked?.trim() ||
          cReview?.what_didnt?.trim() ||
          cReview?.focus_next?.trim()
        );

        return (
          <div key={cs} className="card overflow-hidden">
            <button
              type="button"
              onClick={() => toggle(cs)}
              className="flex w-full flex-wrap items-center gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-2"
            >
              <span className="text-ink-3">{isOpen ? '▾' : '▸'}</span>
              <span className="text-sm font-semibold">{periodLabel(ck, cs, lang)}</span>
              <RBadge r={netROf(cTrades)} digits={1} />
              <span className="text-xs text-ink-3">
                {t(
                  `${cTrades.length} trade${cTrades.length === 1 ? '' : 's'}`,
                  `${cTrades.length} 笔`,
                )}
              </span>
              {overallRating(cReview) != null && (
                <span className="text-xs text-ink-3">· {overallRating(cReview)!.toFixed(1)}/5</span>
              )}
              {hasNotes && <span className="text-xs text-accent">{t('notes', '有笔记')}</span>}
            </button>

            {isOpen && (
              <div className="space-y-3 border-t border-line-soft p-3.5">
                {hasNotes ? (
                  <div className="space-y-2 rounded-lg bg-surface-2 px-3 py-2.5">
                    {cReview?.what_worked?.trim() && (
                      <p className="text-sm leading-relaxed text-ink-2">
                        <span className="text-ink-3">{t('Worked: ', '做对了:')}</span>
                        {cReview.what_worked}
                      </p>
                    )}
                    {cReview?.what_didnt?.trim() && (
                      <p className="text-sm leading-relaxed text-ink-2">
                        <span className="text-ink-3">{t("Didn't: ", '出问题:')}</span>
                        {cReview.what_didnt}
                      </p>
                    )}
                    {cReview?.focus_next?.trim() && (
                      <p className="text-sm leading-relaxed text-ink-2">
                        <span className="text-ink-3">{t('Focus next: ', '下阶段重点:')}</span>
                        {cReview.focus_next}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-ink-3">
                    {t(
                      `No ${ck} summary written. Switch the picker to ${ck} to write it.`,
                      `还没写${periodNoun(ck, 'zh')}总结。切换到「${periodNoun(ck, 'zh')}」来写。`,
                    )}
                  </p>
                )}
                <ChildTrades trades={cTrades} planByDate={planByDate} renderCard={renderCard} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ChildAverages({
  ck,
  childReviews,
  prevReview,
}: {
  ck: PeriodType;
  childReviews: Review[];
  prevReview: Review | null;
}) {
  const { lang, t } = useI18n();
  const rows = RATING_DIMENSIONS.map((d) => {
    const vals = childReviews
      .map((r) => r[d.key])
      .filter((v): v is number => typeof v === 'number');
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    const prevVal = prevReview ? prevReview[d.key] : null;
    const prev = typeof prevVal === 'number' ? prevVal : null;
    const delta = avg != null && prev != null ? avg - prev : null;
    return { key: d.key, label: dimText(d, lang).label, avg, delta };
  });

  if (rows.every((r) => r.avg == null)) return null;

  return (
    <div className="card space-y-1.5 p-3.5">
      <p className="section-title">
        {t(
          `${ck[0].toUpperCase()}${ck.slice(1)} averages${prevReview ? ' · vs last period' : ''}`,
          `各${periodNoun(ck, 'zh')}平均${prevReview ? ' · 对比上一期' : ''}`,
        )}
      </p>
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2 text-sm">
          <span className="flex-1 text-ink-2">{r.label}</span>
          <span className="num text-ink">{r.avg != null ? r.avg.toFixed(1) : '—'}</span>
          {r.delta != null && Math.abs(r.delta) >= 0.05 && (
            <span className={`num text-xs ${r.delta > 0 ? 'text-win' : 'text-loss'}`}>
              {r.delta > 0 ? '▲' : '▼'} {Math.abs(r.delta).toFixed(1)}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function ChildTrades({
  trades,
  planByDate,
  renderCard,
}: {
  trades: TradeWithTags[];
  planByDate: Map<string, DailyPlan>;
  renderCard: (t: TradeWithTags) => React.ReactNode;
}) {
  const [show, setShow] = useState(false);
  const { t } = useI18n();
  if (trades.length === 0) return null;
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="text-xs text-accent hover:underline"
      >
        {show
          ? t('Hide trades', '收起交易')
          : t(
              `Show ${trades.length} trade${trades.length === 1 ? '' : 's'}`,
              `展开 ${trades.length} 笔交易`,
            )}
      </button>
      {show && <TradeCards trades={trades} planByDate={planByDate} renderCard={renderCard} />}
    </div>
  );
}
