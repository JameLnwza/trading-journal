'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  deleteTrade,
  loadPlanByDate,
  saveTrade,
  uploadScreenshot,
  type RefData,
} from '@/lib/data';
import { formatTimestamp, today } from '@/lib/dates';
import { clearDraft, readDraft, useUnsavedChangesGuard, writeDraft, type Draft } from '@/lib/draft';
import { localize } from '@/lib/i18n';
import { fmtR, inferOutcome } from '@/lib/metrics';
import {
  EXIT_REASONS,
  OUTCOMES,
  SESSIONS,
  type Direction,
  type ExitReason,
  type Outcome,
  type Session,
  type TradeWithTags,
} from '@/lib/types';
import { useI18n } from './LangProvider';
import { ScreenshotUploader } from './ScreenshotUploader';
import { TaxonomyPicker } from './TaxonomyPicker';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { ErrorBox, Field, Panel, Scale, Segmented, YesNo, toneClass } from './ui';

// --- helpers ---------------------------------------------------------------

function num(s: string): number | null {
  if (s == null) return null;
  const t = s.trim();
  if (t === '') return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

function str(s: string): string | null {
  const t = s.trim();
  return t === '' ? null : t;
}

/** Combines the trade date with an HH:MM time into an ISO timestamp. */
function toTimestamp(date: string, time: string): string | null {
  if (!time.trim()) return null;
  const d = new Date(`${date}T${time}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function timeOf(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Mirrors the r_multiple generated column in Postgres. */
function realisedR(
  direction: Direction,
  entry: number | null,
  stop: number | null,
  exit: number | null,
): number | null {
  if (entry == null || stop == null || exit == null || entry === stop) return null;
  const move = direction === 'long' ? exit - entry : entry - exit;
  return move / Math.abs(entry - stop);
}

function plannedRR(
  entry: number | null,
  stop: number | null,
  target: number | null,
): number | null {
  if (entry == null || stop == null || target == null || entry === stop) return null;
  return Math.abs(target - entry) / Math.abs(entry - stop);
}

function excursionR(
  direction: Direction,
  entry: number | null,
  stop: number | null,
  price: number | null,
): number | null {
  if (entry == null || stop == null || price == null || entry === stop) return null;
  const move = direction === 'long' ? price - entry : entry - price;
  return move / Math.abs(entry - stop);
}

/**
 * Dollar risk from the stop distance, the instrument's contract spec and size:
 * (|entry - stop| / tick_size) ticks * tick_value per tick * size.
 * Needs both tick_size and tick_value on the instrument — null otherwise.
 */
function dollarRisk(
  entry: number | null,
  stop: number | null,
  size: number | null,
  tickSize: number | null | undefined,
  tickValue: number | null | undefined,
): number | null {
  if (entry == null || stop == null || size == null) return null;
  if (tickSize == null || tickValue == null || tickSize <= 0 || size <= 0) return null;
  if (entry === stop) return null;
  const ticks = Math.abs(entry - stop) / tickSize;
  return ticks * tickValue * size;
}

/**
 * Realised dollar P&L from the exit distance, contract spec and size, net of
 * fees. Direction sets the sign: a long profits when exit > entry, a short when
 * exit < entry. Needs both tick_size and tick_value on the instrument.
 */
function dollarPnl(
  direction: Direction,
  entry: number | null,
  exit: number | null,
  size: number | null,
  tickSize: number | null | undefined,
  tickValue: number | null | undefined,
  fees: number,
): number | null {
  if (entry == null || exit == null || size == null) return null;
  if (tickSize == null || tickValue == null || tickSize <= 0 || size <= 0) return null;
  const move = direction === 'long' ? exit - entry : entry - exit;
  return (move / tickSize) * tickValue * size - fees;
}

/** Round a dollar figure to cents, dropping a trailing ".00". */
function money(n: number): string {
  return n
    .toFixed(2)
    .replace(/\.00$/, '')
    .replace(/(\.\d)0$/, '$1');
}

// --- form state ------------------------------------------------------------

interface FormState {
  trade_date: string;
  account_id: string;
  instrument_id: string;
  symbol: string;
  strategy_id: string;
  direction: Direction;
  session: Session | null;

  entry_price: string;
  stop_price: string;
  target_price: string;
  size: string;
  planned_risk: string;

  entry_time: string;
  exit_time: string;
  exit_price: string;
  pnl: string;
  fees: string;
  mae_price: string;
  mfe_price: string;

  outcome: Outcome | null;
  exit_reason: ExitReason | null;

  in_plan: boolean;
  followed_rules: boolean;

  mood_before: number | null;
  confidence_before: number | null;
  mood_after: number | null;

  setup_notes: string;
  execution_notes: string;
  lesson: string;
  improvement: string;
}

/** What goes into the local draft. Pending chart files can't be stored. */
interface TradeDraft {
  f: FormState;
  confluenceIds: string[];
  ruleBreakIds: string[];
  riskEdited: boolean;
  pnlEdited: boolean;
  outcomeEdited: boolean;
}

function initialState(trade: TradeWithTags | null, ref: RefData): FormState {
  if (trade) {
    return {
      trade_date: trade.trade_date,
      account_id: trade.account_id ?? '',
      instrument_id: trade.instrument_id ?? '',
      symbol: trade.symbol,
      strategy_id: trade.strategy_id ?? '',
      direction: trade.direction,
      session: trade.session,
      entry_price: trade.entry_price?.toString() ?? '',
      stop_price: trade.stop_price?.toString() ?? '',
      target_price: trade.target_price?.toString() ?? '',
      size: trade.size?.toString() ?? '',
      planned_risk: trade.planned_risk?.toString() ?? '',
      entry_time: timeOf(trade.entry_time),
      exit_time: timeOf(trade.exit_time),
      exit_price: trade.exit_price?.toString() ?? '',
      pnl: trade.pnl?.toString() ?? '',
      fees: trade.fees?.toString() ?? '',
      mae_price: trade.mae_price?.toString() ?? '',
      mfe_price: trade.mfe_price?.toString() ?? '',
      outcome: trade.outcome,
      exit_reason: trade.exit_reason,
      in_plan: trade.in_plan,
      followed_rules: trade.followed_rules,
      mood_before: trade.mood_before,
      confidence_before: trade.confidence_before,
      mood_after: trade.mood_after,
      setup_notes: trade.setup_notes ?? '',
      execution_notes: trade.execution_notes ?? '',
      lesson: trade.lesson ?? '',
      improvement: trade.improvement ?? '',
    };
  }

  const firstInstrument = ref.instruments[0];
  return {
    trade_date: today(),
    account_id: ref.accounts[0]?.id ?? '',
    instrument_id: firstInstrument?.id ?? '',
    symbol: firstInstrument?.symbol ?? '',
    strategy_id: '',
    direction: 'long',
    session: null,
    entry_price: '',
    stop_price: '',
    target_price: '',
    size: firstInstrument?.default_size?.toString() ?? '',
    planned_risk: ref.accounts[0]?.default_risk?.toString() ?? '',
    entry_time: '',
    exit_time: '',
    exit_price: '',
    pnl: '',
    fees: '',
    mae_price: '',
    mfe_price: '',
    outcome: null,
    exit_reason: null,
    in_plan: true,
    followed_rules: true,
    mood_before: null,
    confidence_before: null,
    mood_after: null,
    setup_notes: '',
    execution_notes: '',
    lesson: '',
    improvement: '',
  };
}

// --- component -------------------------------------------------------------

export function TradeForm({
  ref: refData,
  trade,
  onRefChanged,
}: {
  ref: RefData;
  trade: TradeWithTags | null;
  /** Called after a strategy / confluence / rule break is edited in place. */
  onRefChanged: () => void;
}) {
  const router = useRouter();
  const { lang, t } = useI18n();
  const [f, setF] = useState<FormState>(() => initialState(trade, refData));
  const [confluenceIds, setConfluenceIds] = useState<string[]>(trade?.confluence_ids ?? []);
  const [ruleBreakIds, setRuleBreakIds] = useState<string[]>(trade?.rule_break_ids ?? []);
  const [pendingShots, setPendingShots] = useState<File[]>([]);
  // Risk $ / P&L $ auto-fill from the prices + instrument until the owner types over them.
  const [riskEdited, setRiskEdited] = useState<boolean>(() => trade?.planned_risk != null);
  const [pnlEdited, setPnlEdited] = useState<boolean>(() => trade?.pnl != null);
  // Outcome tracks realised R until the owner picks one by hand.
  const [outcomeEdited, setOutcomeEdited] = useState<boolean>(() => trade?.outcome != null);
  const [planId, setPlanId] = useState<string | null>(trade?.plan_id ?? null);
  const [planExists, setPlanExists] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Set once the trade row exists, so a retry after a failed chart upload
  // updates that row instead of inserting a duplicate.
  const [savedId, setSavedId] = useState<string | null>(trade?.id ?? null);

  // Unsaved-work protection: anything the owner changes is mirrored to a local
  // draft, and leaving the page asks first.
  const draftKey = trade ? `trade.${trade.id}` : 'trade.new';
  const [dirty, setDirty] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<Draft<TradeDraft> | null>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setDirty(true);
    setF((prev) => ({ ...prev, [key]: value }));
  };

  // Offer back work left behind by a closed tab or a failed save.
  useEffect(() => {
    setPendingDraft(readDraft<TradeDraft>(draftKey));
  }, [draftKey]);

  const draftData = useMemo<TradeDraft>(
    () => ({ f, confluenceIds, ruleBreakIds, riskEdited, pnlEdited, outcomeEdited }),
    [f, confluenceIds, ruleBreakIds, riskEdited, pnlEdited, outcomeEdited],
  );

  // Held back while an older draft is still on offer, so it isn't overwritten.
  useEffect(() => {
    if (!dirty || pendingDraft) return;
    const timer = setTimeout(() => writeDraft<TradeDraft>(draftKey, draftData), 400);
    return () => clearTimeout(timer);
  }, [dirty, pendingDraft, draftKey, draftData]);

  // Leaving writes the draft at once, so keystrokes inside the autosave delay survive.
  const leaveGuard = useUnsavedChangesGuard(dirty, () =>
    writeDraft<TradeDraft>(draftKey, draftData),
  );

  function restoreDraft() {
    if (!pendingDraft) return;
    const d = pendingDraft.data;
    // Spread over a fresh state so a draft from an older form version still fits.
    setF({ ...initialState(trade, refData), ...d.f });
    setConfluenceIds(d.confluenceIds ?? []);
    setRuleBreakIds(d.ruleBreakIds ?? []);
    setRiskEdited(Boolean(d.riskEdited));
    setPnlEdited(Boolean(d.pnlEdited));
    setOutcomeEdited(Boolean(d.outcomeEdited));
    setPendingDraft(null);
    setDirty(true);
  }

  function discardDraft() {
    clearDraft(draftKey);
    setPendingDraft(null);
  }

  // Attach the trade to that day's plan, if one has been written.
  useEffect(() => {
    let cancelled = false;
    loadPlanByDate(f.trade_date)
      .then((plan) => {
        if (cancelled) return;
        setPlanExists(plan != null);
        setPlanId(plan?.id ?? null);
      })
      .catch(() => !cancelled && setPlanExists(null));
    return () => {
      cancelled = true;
    };
  }, [f.trade_date]);

  const entry = num(f.entry_price);
  const stop = num(f.stop_price);
  const target = num(f.target_price);
  const exit = num(f.exit_price);

  const rr = plannedRR(entry, stop, target);
  const r = realisedR(f.direction, entry, stop, exit);
  const maeR = excursionR(f.direction, entry, stop, num(f.mae_price));
  const mfeR = excursionR(f.direction, entry, stop, num(f.mfe_price));

  const instrument = useMemo(
    () => refData.instruments.find((i) => i.id === f.instrument_id) ?? null,
    [refData.instruments, f.instrument_id],
  );
  const autoRisk = dollarRisk(
    entry,
    stop,
    num(f.size),
    instrument?.tick_size,
    instrument?.tick_value,
  );

  const autoPnl = dollarPnl(
    f.direction,
    entry,
    exit,
    num(f.size),
    instrument?.tick_size,
    instrument?.tick_value,
    num(f.fees) ?? 0,
  );

  // Keep Risk $ in sync with the levels unless the owner has overridden it.
  useEffect(() => {
    if (riskEdited || autoRisk == null) return;
    const next = money(autoRisk);
    setF((prev) => (prev.planned_risk === next ? prev : { ...prev, planned_risk: next }));
  }, [autoRisk, riskEdited]);

  // Same for P&L $ — direction fixes the sign, fees are netted out.
  useEffect(() => {
    if (pnlEdited || autoPnl == null) return;
    const next = money(autoPnl);
    setF((prev) => (prev.pnl === next ? prev : { ...prev, pnl: next }));
  }, [autoPnl, pnlEdited]);

  // Follow realised R unless the owner has picked an outcome by hand.
  useEffect(() => {
    if (outcomeEdited) return;
    const next = inferOutcome(r);
    setF((prev) => (prev.outcome === next ? prev : { ...prev, outcome: next }));
  }, [r, outcomeEdited]);

  const instrumentOptions = useMemo(
    () => refData.instruments.filter((i) => i.is_active),
    [refData.instruments],
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const fields = {
        plan_id: planId,
        account_id: f.account_id || null,
        instrument_id: f.instrument_id || null,
        strategy_id: f.strategy_id || null,
        trade_date: f.trade_date,
        symbol: f.symbol.trim() || 'UNKNOWN',
        direction: f.direction,
        session: f.session,
        entry_price: num(f.entry_price),
        stop_price: num(f.stop_price),
        target_price: num(f.target_price),
        size: num(f.size),
        planned_risk: num(f.planned_risk),
        entry_time: toTimestamp(f.trade_date, f.entry_time),
        exit_time: toTimestamp(f.trade_date, f.exit_time),
        exit_price: num(f.exit_price),
        pnl: num(f.pnl),
        fees: num(f.fees) ?? 0,
        mae_price: num(f.mae_price),
        mfe_price: num(f.mfe_price),
        outcome: f.outcome,
        exit_reason: f.exit_reason,
        in_plan: f.in_plan,
        followed_rules: f.followed_rules,
        mood_before: f.mood_before,
        confidence_before: f.confidence_before,
        mood_after: f.mood_after,
        setup_notes: str(f.setup_notes),
        execution_notes: str(f.execution_notes),
        lesson: str(f.lesson),
        improvement: str(f.improvement),
      };

      const id = await saveTrade(savedId, fields, confluenceIds, ruleBreakIds);
      setSavedId(id);

      // Drop each file once uploaded, so a retry doesn't upload it twice.
      for (const file of pendingShots) {
        await uploadScreenshot(file, { tradeId: id });
        setPendingShots((prev) => prev.filter((p) => p !== file));
      }

      clearDraft(draftKey);
      setDirty(false);
      router.push(`/trades/${id}`);
      router.refresh();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  async function remove() {
    if (!trade) return;
    if (
      !confirm(
        t('Delete this trade permanently? This cannot be undone.', '永久删除这笔交易?无法撤销。'),
      )
    )
      return;
    setBusy(true);
    try {
      await deleteTrade(trade.id);
      clearDraft(draftKey);
      setDirty(false);
      router.push('/trades');
      router.refresh();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  // Rule breaks and the "followed rules" flag should agree with each other.
  function toggleRuleBreaks(ids: string[]) {
    setDirty(true);
    setRuleBreakIds(ids);
    if (ids.length > 0 && f.followed_rules) set('followed_rules', false);
    if (ids.length === 0 && !f.followed_rules) set('followed_rules', true);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {pendingDraft && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
          <span className="min-w-0 flex-1">
            {t(
              `Unsaved draft from ${formatTimestamp(pendingDraft.savedAt, lang)}. Restore it? Chart images are not kept in drafts.`,
              `有一份 ${formatTimestamp(pendingDraft.savedAt, lang)} 的未保存草稿,要恢复吗?草稿不保存图表截图。`,
            )}
          </span>
          <button type="button" onClick={restoreDraft} className="btn btn-primary">
            {t('Restore', '恢复')}
          </button>
          <button type="button" onClick={discardDraft} className="btn btn-ghost bg-canvas">
            {t('Discard', '丢弃')}
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      <Panel
        title={t('1 · Context', '1 · 背景')}
        desc={t('Where and when. The plan link is automatic.', '在哪、什么时候。会自动关联当天的计划。')}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Date', '日期')}>
            <input
              type="date"
              required
              className="field"
              value={f.trade_date}
              onChange={(e) => set('trade_date', e.target.value)}
            />
          </Field>

          <Field label={t('Account', '账户')}>
            <select
              className="field"
              value={f.account_id}
              onChange={(e) => set('account_id', e.target.value)}
            >
              <option value="">—</option>
              {refData.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('Instrument', '品种')}>
            <select
              className="field"
              value={f.instrument_id}
              onChange={(e) => {
                const inst = instrumentOptions.find((i) => i.id === e.target.value);
                setDirty(true);
                setF((prev) => ({
                  ...prev,
                  instrument_id: e.target.value,
                  symbol: inst?.symbol ?? prev.symbol,
                  size: prev.size || inst?.default_size?.toString() || '',
                }));
              }}
            >
              <option value="">—</option>
              {instrumentOptions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.symbol}
                  {i.display_name ? ` · ${i.display_name}` : ''}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('Direction', '方向')}>
            <Segmented<Direction>
              options={[
                { value: 'long', label: t('Long', '多'), tone: 'win' },
                { value: 'short', label: t('Short', '空'), tone: 'loss' },
              ]}
              value={f.direction}
              onChange={(v) => v && set('direction', v)}
            />
          </Field>

          <Field label={t('Session', '时段')} className="sm:col-span-2">
            <Segmented<Session>
              options={localize(SESSIONS, lang)}
              value={f.session}
              onChange={(v) => set('session', v)}
              allowClear
            />
          </Field>
        </div>

        {planExists === false && (
          <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">
            {t(
              `No pre-market plan exists for ${f.trade_date}. This trade will be recorded as unplanned — write the plan first if you had one.`,
              `${f.trade_date} 没有盘前计划,这笔交易会被记为无计划 —— 如果你有计划,请先写好。`,
            )}
          </p>
        )}
      </Panel>

      {/* ---------------------------------------------------------------- */}
      <Panel
        title={t('2 · Setup', '2 · 交易设置')}
        desc={t(
          'Which system produced this trade, and what stacked up behind it.',
          '这笔交易来自哪套系统,背后有哪些共振。',
        )}
      >
        <div className="space-y-4">
          <TaxonomyPicker
            label={t('Strategy', '策略')}
            hint={t(
              'One per trade. Add or rename yours with the controls above.',
              '每笔一个。可以用上面的按钮新增或改名。',
            )}
            table="strategies"
            items={refData.strategies}
            mode="single"
            selected={f.strategy_id ? [f.strategy_id] : []}
            onChange={(ids) => set('strategy_id', ids[0] ?? '')}
            onItemsChanged={onRefChanged}
            colorful
            newPlaceholder="e.g. TCISD Reversal"
          />

          <TaxonomyPicker
            label={t('Confluences', '共振信号')}
            hint={t('Everything you saw that supported the entry.', '支持这次入场的所有信号。')}
            table="confluences"
            items={refData.confluences}
            mode="multi"
            selected={confluenceIds}
            onChange={(ids) => {
              setDirty(true);
              setConfluenceIds(ids);
            }}
            onItemsChanged={onRefChanged}
            newPlaceholder="e.g. Order Block"
          />

          <Field label={t('Why I took it', '为什么做这笔')}>
            <textarea
              className="field"
              rows={3}
              placeholder="出单理由…"
              value={f.setup_notes}
              onChange={(e) => set('setup_notes', e.target.value)}
            />
          </Field>
        </div>
      </Panel>

      {/* ---------------------------------------------------------------- */}
      <Panel
        title={t('3 · Levels', '3 · 价位')}
        desc={t(
          'Entry, stop and target define 1R. Without a stop price nothing can be scored.',
          '入场、止损和目标定义 1R。没有止损价就算不出 R。',
        )}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label={t('Entry', '入场')}>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              className="field num"
              value={f.entry_price}
              onChange={(e) => set('entry_price', e.target.value)}
            />
          </Field>
          <Field label={t('Stop', '止损')}>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              className="field num"
              value={f.stop_price}
              onChange={(e) => set('stop_price', e.target.value)}
            />
          </Field>
          <Field label={t('Target', '目标')}>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              className="field num"
              value={f.target_price}
              onChange={(e) => set('target_price', e.target.value)}
            />
          </Field>
          <Field label={t('Size', '仓位')}>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              className="field num"
              value={f.size}
              onChange={(e) => set('size', e.target.value)}
            />
          </Field>
          <Field
            label={t('Risk ($)', '风险 ($)')}
            className="col-span-2 sm:col-span-1"
            hint={
              riskEdited
                ? autoRisk != null
                  ? t(`Manual · auto = $${money(autoRisk)}`, `手动 · 自动 = $${money(autoRisk)}`)
                  : t('Manual', '手动')
                : autoRisk != null
                  ? t('Auto from entry · stop · size · tick value', '由入场 · 止损 · 仓位 · 跳动价值自动计算')
                  : instrument
                    ? t(
                        `Set tick value for ${instrument.symbol} in Settings to auto-calc`,
                        `在设置里填写 ${instrument.symbol} 的跳动价值即可自动计算`,
                      )
                    : undefined
            }
          >
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="any"
                inputMode="decimal"
                className="field num"
                value={f.planned_risk}
                onChange={(e) => {
                  setRiskEdited(true);
                  set('planned_risk', e.target.value);
                }}
              />
              {riskEdited && autoRisk != null && (
                <button
                  type="button"
                  title={t('Recalculate from the levels', '按价位重新计算')}
                  className="shrink-0 text-ink-3 hover:text-ink"
                  onClick={() => {
                    setRiskEdited(false);
                    set('planned_risk', money(autoRisk));
                  }}
                >
                  ↻
                </button>
              )}
            </div>
          </Field>
          <Field label={t('Entry time', '入场时间')}>
            <input
              type="time"
              className="field num"
              value={f.entry_time}
              onChange={(e) => set('entry_time', e.target.value)}
            />
          </Field>
          <Field label={t('Exit time', '出场时间')}>
            <input
              type="time"
              className="field num"
              value={f.exit_time}
              onChange={(e) => set('exit_time', e.target.value)}
            />
          </Field>
        </div>

        <div className="mt-3 flex flex-wrap gap-4 rounded-lg bg-surface-2 px-3.5 py-2.5 text-sm">
          <span className="text-ink-3">
            {t('Planned R:R', '计划盈亏比')}{' '}
            <b className="num text-ink">{rr != null ? `${rr.toFixed(2)} : 1` : '--'}</b>
          </span>
          {stop != null && entry != null && (
            <span className="text-ink-3">
              1R ={' '}
              <b className="num text-ink">{Math.abs(entry - stop).toFixed(5).replace(/0+$/, '')}</b>{' '}
              {t('per unit', '每单位')}
            </span>
          )}
          {autoRisk != null && (
            <span className="text-ink-3">
              {t('Risk', '风险')} ≈ <b className="num text-ink">${money(autoRisk)}</b>
            </span>
          )}
        </div>
      </Panel>

      {/* ---------------------------------------------------------------- */}
      <Panel
        title={t('4 · Result', '4 · 结果')}
        desc={t(
          'MAE and MFE are optional, but they are what tells you whether your stop is too tight or your target too early.',
          'MAE 和 MFE 可以不填,但它们能告诉你止损是否太紧、目标是否太早。',
        )}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label={t('Exit price', '出场价')}>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              className="field num"
              value={f.exit_price}
              onChange={(e) => set('exit_price', e.target.value)}
            />
          </Field>
          <Field
            label={t('P&L ($)', '盈亏 ($)')}
            hint={
              pnlEdited
                ? autoPnl != null
                  ? t(`Manual · auto = $${money(autoPnl)}`, `手动 · 自动 = $${money(autoPnl)}`)
                  : t('Manual', '手动')
                : autoPnl != null
                  ? t(
                      'Auto from entry · exit · size · tick value, net of fees',
                      '由入场 · 出场 · 仓位 · 跳动价值自动计算,已扣手续费',
                    )
                  : instrument && exit != null
                    ? t(
                        `Set tick value for ${instrument.symbol} in Settings to auto-calc`,
                        `在设置里填写 ${instrument.symbol} 的跳动价值即可自动计算`,
                      )
                    : undefined
            }
          >
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="any"
                inputMode="decimal"
                className="field num"
                value={f.pnl}
                onChange={(e) => {
                  setPnlEdited(true);
                  set('pnl', e.target.value);
                }}
              />
              {pnlEdited && autoPnl != null && (
                <button
                  type="button"
                  title={t('Recalculate from exit price', '按出场价重新计算')}
                  className="shrink-0 text-ink-3 hover:text-ink"
                  onClick={() => {
                    setPnlEdited(false);
                    set('pnl', money(autoPnl));
                  }}
                >
                  ↻
                </button>
              )}
            </div>
          </Field>
          <Field label={t('MAE price', 'MAE 价格')} hint={t('Worst price while in', '持仓期间最差价格')}>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              className="field num"
              value={f.mae_price}
              onChange={(e) => set('mae_price', e.target.value)}
            />
          </Field>
          <Field label={t('MFE price', 'MFE 价格')} hint={t('Best price while in', '持仓期间最好价格')}>
            <input
              type="number"
              step="any"
              inputMode="decimal"
              className="field num"
              value={f.mfe_price}
              onChange={(e) => set('mfe_price', e.target.value)}
            />
          </Field>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label={t('Outcome', '结果')}>
            <Segmented<Outcome>
              options={localize(OUTCOMES, lang).map((o) => ({
                ...o,
                tone: o.value === 'win' ? 'win' : o.value === 'loss' ? 'loss' : undefined,
              }))}
              value={f.outcome}
              onChange={(v) => {
                // A hand-picked outcome sticks; clearing hands it back to R.
                setOutcomeEdited(v != null);
                set('outcome', v);
              }}
              allowClear
            />
          </Field>
          <Field label={t('How it ended', '出场方式')}>
            <select
              className="field"
              value={f.exit_reason ?? ''}
              onChange={(e) => set('exit_reason', (e.target.value || null) as ExitReason | null)}
            >
              <option value="">—</option>
              {localize(EXIT_REASONS, lang).map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-3 flex flex-wrap gap-4 rounded-lg bg-surface-2 px-3.5 py-2.5 text-sm">
          <span className="text-ink-3">
            {t('Realised', '实际')} <b className={`num ${toneClass(r)}`}>{fmtR(r)}</b>
          </span>
          <span className="text-ink-3">
            MAE <b className={`num ${toneClass(maeR)}`}>{fmtR(maeR)}</b>
          </span>
          <span className="text-ink-3">
            MFE <b className={`num ${toneClass(mfeR)}`}>{fmtR(mfeR)}</b>
          </span>
          {autoPnl != null && (
            <span className="text-ink-3">
              {t('P&L', '盈亏')} ≈ <b className={`num ${toneClass(autoPnl)}`}>${money(autoPnl)}</b>
            </span>
          )}
        </div>
      </Panel>

      {/* ---------------------------------------------------------------- */}
      <Panel
        title={t('5 · Discipline', '5 · 纪律')}
        desc={t(
          'The single most valuable field in this journal. Be honest here and the stats will tell you whether your system loses money or your habits do.',
          '这是整个日志里最有价值的一栏。如实填写,统计才能告诉你亏钱的是系统还是习惯。',
        )}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Was this in my plan?', '在计划内吗?')}>
            <YesNo value={f.in_plan} onChange={(v) => set('in_plan', v)} />
          </Field>
          <Field label={t('Did I follow my rules?', '守规则了吗?')}>
            <YesNo
              value={f.followed_rules}
              onChange={(v) => {
                set('followed_rules', v);
                if (v) setRuleBreakIds([]);
              }}
            />
          </Field>
        </div>

        <div className="mt-4">
          <TaxonomyPicker
            label={t('What I broke', '违反了什么')}
            hint={t(
              'Tagging one of these automatically marks the trade as a rule break.',
              '选中任何一项,这笔交易会自动标记为违规。',
            )}
            table="rule_breaks"
            items={refData.ruleBreaks}
            mode="multi"
            selected={ruleBreakIds}
            onChange={toggleRuleBreaks}
            onItemsChanged={onRefChanged}
            tone="loss"
            newPlaceholder="e.g. Traded through news"
          />
        </div>
      </Panel>

      {/* ---------------------------------------------------------------- */}
      <Panel
        title={t('6 · State of mind', '6 · 心态')}
        desc={t('Recorded before the entry, and again after the exit.', '入场前记一次,出场后再记一次。')}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Mood before', '入场前情绪')}>
            <Scale
              value={f.mood_before}
              onChange={(v) => set('mood_before', v)}
              lowLabel={t('Tilted', '失衡')}
              highLabel={t('Calm', '平静')}
            />
          </Field>
          <Field label={t('Confidence', '信心')}>
            <Scale
              value={f.confidence_before}
              onChange={(v) => set('confidence_before', v)}
              lowLabel={t('Unsure', '不确定')}
              highLabel={t('Certain', '很确定')}
            />
          </Field>
          <Field label={t('Mood after', '出场后情绪')}>
            <Scale
              value={f.mood_after}
              onChange={(v) => set('mood_after', v)}
              lowLabel={t('Awful', '很糟')}
              highLabel={t('Great', '很好')}
            />
          </Field>
        </div>
      </Panel>

      {/* ---------------------------------------------------------------- */}
      <Panel
        title={t('7 · Review', '7 · 复盘')}
        desc={t('Write these in whatever language you think in.', '用你思考时的语言写。')}
      >
        <div className="space-y-3">
          <Field label={t('What happened / how I felt', '发生了什么 / 感受')}>
            <textarea
              className="field"
              rows={3}
              placeholder="当下心情、过程…"
              value={f.execution_notes}
              onChange={(e) => set('execution_notes', e.target.value)}
            />
          </Field>
          <Field label={t('What I learned', '学到了什么')}>
            <textarea
              className="field"
              rows={2}
              placeholder="学到的事情…"
              value={f.lesson}
              onChange={(e) => set('lesson', e.target.value)}
            />
          </Field>
          <Field label={t('What I can improve', '可以改进什么')}>
            <textarea
              className="field"
              rows={2}
              placeholder="能提高的事情…"
              value={f.improvement}
              onChange={(e) => set('improvement', e.target.value)}
            />
          </Field>
        </div>
      </Panel>

      {/* ---------------------------------------------------------------- */}
      <Panel title={t('8 · Charts', '8 · 图表')}>
        <ScreenshotUploader
          tradeId={trade?.id ?? null}
          pending={pendingShots}
          onPendingChange={(files) => {
            setDirty(true);
            setPendingShots(files);
          }}
        />
      </Panel>

      {error != null && (
        <div className="space-y-1">
          <ErrorBox error={error} />
          <p className="text-xs text-ink-3">
            {t(
              'Your entries are still here, and kept as a draft in this browser. Try saving again.',
              '填写的内容还在,并已作为草稿保存在这个浏览器里。请再试一次保存。',
            )}
          </p>
        </div>
      )}

      <div className="sticky bottom-20 z-20 flex gap-2 md:bottom-4">
        <button type="submit" disabled={busy} className="btn btn-primary flex-1 py-2.5 shadow-lg">
          {busy
            ? t('Saving…', '保存中…')
            : trade
              ? t('Save changes', '保存修改')
              : t('Save trade', '保存交易')}
        </button>
        {trade && (
          <button type="button" onClick={remove} disabled={busy} className="btn btn-danger bg-canvas">
            {t('Delete', '删除')}
          </button>
        )}
      </div>

      <UnsavedChangesDialog
        open={leaveGuard.leaveTo != null}
        onStay={leaveGuard.stay}
        onLeave={leaveGuard.leave}
      />
    </form>
  );
}
