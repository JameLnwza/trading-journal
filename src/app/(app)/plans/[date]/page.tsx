'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useI18n } from '@/components/LangProvider';
import { ObservationCard } from '@/components/ObservationViews';
import { ErrorBox, Field, Loading, Panel, RBadge, Scale, Segmented } from '@/components/ui';
import { loadPlanByDate, loadTrades, savePlan } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { useObservations, useRefData } from '@/lib/hooks';
import { localize } from '@/lib/i18n';
import { computeStats, fmtPct, fmtR } from '@/lib/metrics';
import { BIASES, type Bias, type DailyPlan, type TradeWithTags } from '@/lib/types';

interface PlanState {
  bias: Bias | null;
  key_levels: string;
  news_events: string;
  watchlist: string;
  max_trades: string;
  max_loss_r: string;
  premarket_mood: number | null;
  premarket_energy: number | null;
  notes: string;
  day_review: string;
  followed_plan: boolean | null;
}

const BLANK: PlanState = {
  bias: null,
  key_levels: '',
  news_events: '',
  watchlist: '',
  max_trades: '',
  max_loss_r: '',
  premarket_mood: null,
  premarket_energy: null,
  notes: '',
  day_review: '',
  followed_plan: null,
};

function fromPlan(p: DailyPlan): PlanState {
  return {
    bias: p.bias,
    key_levels: p.key_levels ?? '',
    news_events: p.news_events ?? '',
    watchlist: p.watchlist ?? '',
    max_trades: p.max_trades?.toString() ?? '',
    max_loss_r: p.max_loss_r?.toString() ?? '',
    premarket_mood: p.premarket_mood,
    premarket_energy: p.premarket_energy,
    notes: p.notes ?? '',
    day_review: p.day_review ?? '',
    followed_plan: p.followed_plan,
  };
}

export default function PlanPage() {
  const params = useParams<{ date: string }>();
  const date = params.date;
  const router = useRouter();
  const { lang, t } = useI18n();
  const { data: ref } = useRefData();
  // Secondary to the plan: a failure here only empties the observations panel.
  const { data: observations } = useObservations(date, date);

  const [f, setF] = useState<PlanState>(BLANK);
  const [trades, setTrades] = useState<TradeWithTags[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const set = <K extends keyof PlanState>(k: K, v: PlanState[K]) =>
    setF((prev) => ({ ...prev, [k]: v }));

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([loadPlanByDate(date), loadTrades(date, date)])
      .then(([plan, dayTrades]) => {
        if (cancelled) return;
        setF(plan ? fromPlan(plan) : BLANK);
        setTrades(dayTrades);
      })
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [date]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await savePlan({
        plan_date: date,
        bias: f.bias,
        key_levels: f.key_levels.trim() || null,
        news_events: f.news_events.trim() || null,
        watchlist: f.watchlist.trim() || null,
        max_trades: f.max_trades.trim() ? Number(f.max_trades) : null,
        max_loss_r: f.max_loss_r.trim() ? Number(f.max_loss_r) : null,
        premarket_mood: f.premarket_mood,
        premarket_energy: f.premarket_energy,
        notes: f.notes.trim() || null,
        day_review: f.day_review.trim() || null,
        followed_plan: f.followed_plan,
      });
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading />;

  const stats = computeStats(trades);
  const overLimit = f.max_trades.trim() !== '' && trades.length > Number(f.max_trades);
  const overLoss =
    f.max_loss_r.trim() !== '' && stats.netR < -Math.abs(Number(f.max_loss_r));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{formatDate(date, lang)}</h1>
        <Link href="/plans" className="text-sm text-accent hover:underline">
          {t('All plans', '全部计划')}
        </Link>
      </header>

      <form onSubmit={submit} className="space-y-4">
        <Panel
          title={t('Before the session', '盘前')}
          desc={t('Written while the market is still closed.', '在开盘前写好。')}
        >
          <div className="space-y-4">
            <Field label={t('Bias', '方向偏好')}>
              <Segmented<Bias>
                options={localize(BIASES, lang).map((b) => ({
                  ...b,
                  tone:
                    b.value === 'bull' ? 'win' : b.value === 'bear' ? 'loss' : undefined,
                }))}
                value={f.bias}
                onChange={(v) => set('bias', v)}
                allowClear
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Key levels', '关键价位')}>
                <textarea
                  className="field"
                  rows={3}
                  placeholder="21850 resistance, 21700 GEX flip…"
                  value={f.key_levels}
                  onChange={(e) => set('key_levels', e.target.value)}
                />
              </Field>
              <Field label={t('News / events', '新闻 / 事件')}>
                <textarea
                  className="field"
                  rows={3}
                  placeholder="CPI 20:30, FOMC minutes…"
                  value={f.news_events}
                  onChange={(e) => set('news_events', e.target.value)}
                />
              </Field>
            </div>

            <Field label={t('Watchlist', '关注品种')}>
              <input
                className="field"
                placeholder="MNQ, XAUUSD"
                value={f.watchlist}
                onChange={(e) => set('watchlist', e.target.value)}
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={t('Max trades today', '今日最多交易笔数')}
                hint={t('Your own hard stop on trade count.', '给自己的交易次数硬上限。')}
              >
                <input
                  type="number"
                  inputMode="numeric"
                  className="field num"
                  value={f.max_trades}
                  onChange={(e) => set('max_trades', e.target.value)}
                />
              </Field>
              <Field
                label={t('Max loss today (R)', '今日最大亏损 (R)')}
                hint={t('Stop trading when you hit this.', '亏到这里就停止交易。')}
              >
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  className="field num"
                  value={f.max_loss_r}
                  onChange={(e) => set('max_loss_r', e.target.value)}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Mood', '情绪')}>
                <Scale
                  value={f.premarket_mood}
                  onChange={(v) => set('premarket_mood', v)}
                  lowLabel={t('Off', '状态差')}
                  highLabel={t('Sharp', '敏锐')}
                />
              </Field>
              <Field label={t('Energy / sleep', '精力 / 睡眠')}>
                <Scale
                  value={f.premarket_energy}
                  onChange={(v) => set('premarket_energy', v)}
                  lowLabel={t('Drained', '疲惫')}
                  highLabel={t('Rested', '充足')}
                />
              </Field>
            </div>

            <Field label={t('The plan', '交易计划')}>
              <textarea
                className="field"
                rows={4}
                placeholder="盘前规划…"
                value={f.notes}
                onChange={(e) => set('notes', e.target.value)}
              />
            </Field>
          </div>
        </Panel>

        <Panel
          title={t('After the session', '盘后')}
          desc={t(
            'Filled in once the day is done, with the numbers in front of you.',
            '收盘后对着数据填写。',
          )}
        >
          {trades.length > 0 && (
            <div className="mb-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-lg bg-surface-2 px-3 py-2">
                <p className="section-title">{t('Trades', '交易')}</p>
                <p className={`num mt-1 text-lg font-semibold ${overLimit ? 'text-loss' : ''}`}>
                  {trades.length}
                  {f.max_trades && (
                    <span className="text-sm font-normal text-ink-3"> / {f.max_trades}</span>
                  )}
                </p>
              </div>
              <div className="rounded-lg bg-surface-2 px-3 py-2">
                <p className="section-title">{t('Net R', '净 R')}</p>
                <p
                  className={`num mt-1 text-lg font-semibold ${
                    overLoss ? 'text-loss' : stats.netR > 0 ? 'text-win' : 'text-ink'
                  }`}
                >
                  {fmtR(stats.netR, 1)}
                </p>
              </div>
              <div className="rounded-lg bg-surface-2 px-3 py-2">
                <p className="section-title">{t('Win rate', '胜率')}</p>
                <p className="num mt-1 text-lg font-semibold">{fmtPct(stats.winRate)}</p>
              </div>
            </div>
          )}

          {(overLimit || overLoss) && (
            <p className="mb-4 rounded-lg bg-loss-soft px-3.5 py-2.5 text-sm text-loss">
              {overLimit &&
                t(
                  `You went past your ${f.max_trades}-trade limit. `,
                  `你超过了 ${f.max_trades} 笔的交易上限。`,
                )}
              {overLoss &&
                t(
                  `You traded past your ${f.max_loss_r}R daily loss limit.`,
                  `你在亏到 ${f.max_loss_r}R 日亏损上限后还在交易。`,
                )}
            </p>
          )}

          <div className="space-y-4">
            <Field label={t('Did I trade my plan?', '按计划交易了吗?')}>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  className="chip"
                  data-on={f.followed_plan === true}
                  data-tone="win"
                  onClick={() => set('followed_plan', f.followed_plan === true ? null : true)}
                >
                  {t('Yes', '是')}
                </button>
                <button
                  type="button"
                  className="chip"
                  data-on={f.followed_plan === false}
                  data-tone="loss"
                  onClick={() => set('followed_plan', f.followed_plan === false ? null : false)}
                >
                  {t('No', '否')}
                </button>
              </div>
            </Field>

            <Field label={t('Day review', '当日复盘')}>
              <textarea
                className="field"
                rows={4}
                placeholder="今天整体复盘…"
                value={f.day_review}
                onChange={(e) => set('day_review', e.target.value)}
              />
            </Field>
          </div>

          {trades.length > 0 && (
            <ul className="mt-4 divide-y divide-line-soft border-t border-line-soft">
              {trades.map((tr) => (
                <li key={tr.id}>
                  <Link
                    href={`/trades/${tr.id}`}
                    className="flex items-center gap-3 py-2.5 text-sm transition-opacity hover:opacity-75"
                  >
                    <span className="num w-6 text-xs text-ink-3">#{tr.seq_no}</span>
                    <span className="font-medium">{tr.symbol}</span>
                    <span className={tr.direction === 'long' ? 'text-win' : 'text-loss'}>
                      {tr.direction === 'long' ? t('Long', '多') : t('Short', '空')}
                    </span>
                    {!tr.followed_rules && (
                      <span className="rounded bg-loss-soft px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase text-loss">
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
          )}
        </Panel>

        <Panel
          title={t('Observations', '现象观察')}
          desc={t(
            'Phenomena noticed today, traded or not. Saved separately from the plan.',
            '今天发现的现象,有没有交易都算。和计划分开保存。',
          )}
          right={
            <Link href={`/observations/new?date=${date}`} className="btn btn-ghost">
              {t('+ Record', '+ 记录')}
            </Link>
          }
        >
          {observations.length === 0 ? (
            <p className="text-sm text-ink-3">{t('None recorded for this day.', '这天还没有记录。')}</p>
          ) : (
            <ul className="space-y-2">
              {observations.map((o) => (
                <ObservationCard
                  key={o.id}
                  obs={o}
                  phenomenon={ref.phenomena.find((p) => p.id === o.phenomenon_id)}
                  showDate={false}
                />
              ))}
            </ul>
          )}
        </Panel>

        {error != null && <ErrorBox error={error} />}

        <div className="sticky bottom-20 z-20 flex items-center gap-3 md:bottom-4">
          <button type="submit" disabled={busy} className="btn btn-primary flex-1 py-2.5 shadow-lg">
            {busy ? t('Saving…', '保存中…') : t('Save plan', '保存计划')}
          </button>
          {saved && <span className="text-sm text-win">{t('Saved', '已保存')}</span>}
        </div>
      </form>
    </div>
  );
}
