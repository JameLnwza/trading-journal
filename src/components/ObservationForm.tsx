'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  deleteObservation,
  loadTrades,
  saveObservation,
  uploadScreenshot,
  type RefData,
} from '@/lib/data';
import { formatTimestamp, today } from '@/lib/dates';
import { clearDraft, readDraft, useUnsavedChangesGuard, writeDraft, type Draft } from '@/lib/draft';
import { localize } from '@/lib/i18n';
import { fmtR } from '@/lib/metrics';
import {
  DIRECTIONS,
  OBSERVATION_RESULTS,
  SESSIONS,
  type Direction,
  type ObservationResult,
  type ObservationWithTrade,
  type Session,
  type TradeWithTags,
} from '@/lib/types';
import { useI18n } from './LangProvider';
import { ScreenshotUploader } from './ScreenshotUploader';
import { TaxonomyPicker } from './TaxonomyPicker';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { ErrorBox, Field, Panel, Segmented } from './ui';

interface FormState {
  phenomenon_id: string;
  observed_on: string;
  observed_time: string;
  symbol: string;
  session: Session | null;
  direction: Direction | null;
  result: ObservationResult | null;
  trade_id: string;
  notes: string;
}

function initialState(
  obs: ObservationWithTrade | null,
  defaults: { date?: string; tradeId?: string; phenomenonId?: string },
): FormState {
  if (obs) {
    return {
      phenomenon_id: obs.phenomenon_id ?? '',
      observed_on: obs.observed_on,
      observed_time: obs.observed_time?.slice(0, 5) ?? '',
      symbol: obs.symbol ?? '',
      session: obs.session,
      direction: obs.direction,
      result: obs.result,
      trade_id: obs.trade_id ?? '',
      notes: obs.notes ?? '',
    };
  }
  return {
    phenomenon_id: defaults.phenomenonId ?? '',
    observed_on: defaults.date ?? today(),
    observed_time: '',
    symbol: '',
    session: null,
    direction: null,
    result: null,
    trade_id: defaults.tradeId ?? '',
    notes: '',
  };
}

/**
 * One sighting of a phenomenon. Built to be filled in mid-session on a phone:
 * only the date is required, and everything else — the phenomenon tag
 * included — can be added later. Linking a trade is what moves it from the
 * "watched" column of the stats to the "traded" one.
 */
export function ObservationForm({
  ref: refData,
  observation,
  defaults = {},
  onRefChanged,
}: {
  ref: RefData;
  observation: ObservationWithTrade | null;
  defaults?: { date?: string; tradeId?: string; phenomenonId?: string };
  onRefChanged: () => void;
}) {
  const router = useRouter();
  const { lang, t } = useI18n();
  const [f, setF] = useState<FormState>(() => initialState(observation, defaults));
  const [pendingShots, setPendingShots] = useState<File[]>([]);
  const [dayTrades, setDayTrades] = useState<TradeWithTags[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Set once the row exists, so a retry after a failed upload doesn't insert twice.
  const [savedId, setSavedId] = useState<string | null>(observation?.id ?? null);

  const draftKey = observation ? `observation.${observation.id}` : 'observation.new';
  const [dirty, setDirty] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<Draft<FormState> | null>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setDirty(true);
    setF((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    setPendingDraft(readDraft<FormState>(draftKey));
  }, [draftKey]);

  useEffect(() => {
    if (!dirty || pendingDraft) return;
    const timer = setTimeout(() => writeDraft<FormState>(draftKey, f), 400);
    return () => clearTimeout(timer);
  }, [dirty, pendingDraft, draftKey, f]);

  const leaveGuard = useUnsavedChangesGuard(dirty, () => writeDraft<FormState>(draftKey, f));

  // The trades of the chosen day are the ones it can be linked to.
  useEffect(() => {
    let cancelled = false;
    loadTrades(f.observed_on, f.observed_on)
      .then((rows) => !cancelled && setDayTrades([...rows].sort((a, b) => a.seq_no - b.seq_no)))
      .catch(() => !cancelled && setDayTrades([]));
    return () => {
      cancelled = true;
    };
  }, [f.observed_on]);

  // Linking a trade fills in what the trade already knows.
  function linkTrade(id: string) {
    const trade = dayTrades.find((x) => x.id === id);
    setDirty(true);
    setF((prev) => ({
      ...prev,
      trade_id: id,
      symbol: prev.symbol || trade?.symbol || '',
      session: prev.session ?? trade?.session ?? null,
      direction: prev.direction ?? trade?.direction ?? null,
    }));
  }

  const symbols = useMemo(
    () => refData.instruments.filter((i) => i.is_active).map((i) => i.symbol),
    [refData.instruments],
  );

  // A linked trade from another day stays selectable, so changing the date
  // doesn't silently drop it.
  const linkedElsewhere =
    observation?.trade &&
    observation.trade.id === f.trade_id &&
    !dayTrades.some((x) => x.id === f.trade_id)
      ? observation.trade
      : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const id = await saveObservation(savedId, {
        phenomenon_id: f.phenomenon_id || null,
        trade_id: f.trade_id || null,
        observed_on: f.observed_on,
        observed_time: f.observed_time.trim() || null,
        symbol: f.symbol.trim() || null,
        session: f.session,
        direction: f.direction,
        result: f.result,
        notes: f.notes.trim() || null,
      });
      setSavedId(id);

      for (const file of pendingShots) {
        await uploadScreenshot(file, { observationId: id });
        setPendingShots((prev) => prev.filter((p) => p !== file));
      }

      clearDraft(draftKey);
      setDirty(false);
      router.push('/observations');
      router.refresh();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  async function remove() {
    if (!observation) return;
    if (!confirm(t('Delete this observation permanently?', '永久删除这条观察?'))) return;
    setBusy(true);
    try {
      await deleteObservation(observation.id);
      clearDraft(draftKey);
      setDirty(false);
      router.push('/observations');
      router.refresh();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const tradeLabel = (x: {
    symbol: string;
    direction: Direction;
    r_multiple: number | null;
    seq_no?: number;
  }) =>
    [
      x.seq_no != null ? `#${x.seq_no}` : null,
      x.symbol,
      x.direction === 'long' ? t('Long', '多') : t('Short', '空'),
      x.r_multiple != null ? fmtR(x.r_multiple) : null,
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <form onSubmit={submit} className="space-y-4">
      {pendingDraft && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
          <span className="min-w-0 flex-1">
            {t(
              `Unsaved draft from ${formatTimestamp(pendingDraft.savedAt, lang)}. Restore it?`,
              `有一份 ${formatTimestamp(pendingDraft.savedAt, lang)} 的未保存草稿,要恢复吗?`,
            )}
          </span>
          <button
            type="button"
            onClick={() => {
              setF({ ...initialState(observation, defaults), ...pendingDraft.data });
              setPendingDraft(null);
              setDirty(true);
            }}
            className="btn btn-primary"
          >
            {t('Restore', '恢复')}
          </button>
          <button
            type="button"
            onClick={() => {
              clearDraft(draftKey);
              setPendingDraft(null);
            }}
            className="btn btn-ghost bg-canvas"
          >
            {t('Discard', '丢弃')}
          </button>
        </div>
      )}

      <Panel
        title={t('What you saw', '看到了什么')}
        desc={t(
          'Only the date is required. Tag the phenomenon now or later — untagged notes stay out of the stats.',
          '只有日期必填。现象可以现在选,也可以之后再归类 —— 没归类的记录不进统计。',
        )}
      >
        <div className="space-y-4">
          <TaxonomyPicker
            label={t('Phenomenon', '现象')}
            table="phenomena"
            items={refData.phenomena}
            mode="single"
            selected={f.phenomenon_id ? [f.phenomenon_id] : []}
            onChange={(ids) => set('phenomenon_id', ids[0] ?? '')}
            onItemsChanged={onRefChanged}
            colorful
            newPlaceholder="例:开盘扫低点后收回 VWAP"
          />

          <Field label={t('Notes', '笔记')}>
            <textarea
              className="field"
              rows={4}
              placeholder="看到的现象、背景、价格怎么走的…"
              value={f.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </Field>

          <Field
            label={t('Did it play out?', '兑现了吗?')}
            hint={t(
              'Leave empty while it is still unfolding. Unclear is left out of the hit rate.',
              '还在走的时候先留空。「不明确」不计入兑现率。',
            )}
          >
            <Segmented<ObservationResult>
              options={OBSERVATION_RESULTS.map((o) => ({
                value: o.value,
                label: lang === 'zh' ? o.zh : o.label,
                tone: o.value === 'played_out' ? 'win' : o.value === 'failed' ? 'loss' : undefined,
              }))}
              value={f.result}
              onChange={(v) => set('result', v)}
              allowClear
            />
          </Field>
        </div>
      </Panel>

      <Panel title={t('Context', '背景')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Date', '日期')}>
            <input
              type="date"
              required
              className="field"
              value={f.observed_on}
              onChange={(e) => set('observed_on', e.target.value)}
            />
          </Field>
          <Field label={t('Time', '时间')}>
            <input
              type="time"
              className="field num"
              value={f.observed_time}
              onChange={(e) => set('observed_time', e.target.value)}
            />
          </Field>

          <Field label={t('Symbol', '品种')} className="sm:col-span-2">
            <Segmented<string>
              options={(f.symbol && !symbols.includes(f.symbol)
                ? [f.symbol, ...symbols]
                : symbols
              ).map((s) => ({ value: s, label: s }))}
              value={f.symbol || null}
              onChange={(v) => set('symbol', v ?? '')}
              allowClear
            />
          </Field>

          <Field
            label={t('Pointed to', '指向方向')}
            hint={t('The direction the phenomenon suggested.', '这个现象暗示的方向。')}
          >
            <Segmented<Direction>
              options={localize(DIRECTIONS, lang).map((d) => ({
                ...d,
                tone: d.value === 'long' ? 'win' : 'loss',
              }))}
              value={f.direction}
              onChange={(v) => set('direction', v)}
              allowClear
            />
          </Field>

          <Field label={t('Session', '时段')}>
            <Segmented<Session>
              options={localize(SESSIONS, lang)}
              value={f.session}
              onChange={(v) => set('session', v)}
              allowClear
            />
          </Field>
        </div>
      </Panel>

      <Panel
        title={t('Did you trade it?', '有真实交易吗?')}
        desc={t(
          'Link the trade if you took one. Its R then counts toward this phenomenon; otherwise it is a watch-only observation.',
          '如果做了这笔,就关联交易,它的 R 会计入这个现象;不关联就是纯观察。',
        )}
      >
        <select
          className="field"
          value={f.trade_id}
          onChange={(e) => linkTrade(e.target.value)}
        >
          <option value="">{t('No — watched only', '没有 —— 只观察')}</option>
          {linkedElsewhere && (
            <option value={linkedElsewhere.id}>
              {linkedElsewhere.trade_date} · {tradeLabel(linkedElsewhere)}
            </option>
          )}
          {dayTrades.map((x) => (
            <option key={x.id} value={x.id}>
              {tradeLabel(x)}
            </option>
          ))}
        </select>
        {dayTrades.length === 0 && !linkedElsewhere && (
          <p className="mt-1.5 text-xs text-ink-3">
            {t(
              'No trades journaled on this date yet. Journal the trade first, then link it here.',
              '这天还没有记录交易。先记一笔交易,再回来关联。',
            )}
          </p>
        )}
      </Panel>

      <Panel title={t('Charts', '图表')}>
        <ScreenshotUploader
          observationId={observation?.id ?? null}
          pending={pendingShots}
          onPendingChange={(files) => {
            setDirty(true);
            setPendingShots(files);
          }}
        />
      </Panel>

      {error != null && <ErrorBox error={error} />}

      <div className="sticky bottom-20 z-20 flex gap-2 md:bottom-4">
        <button type="submit" disabled={busy} className="btn btn-primary flex-1 py-2.5 shadow-lg">
          {busy
            ? t('Saving…', '保存中…')
            : observation
              ? t('Save changes', '保存修改')
              : t('Save observation', '保存观察')}
        </button>
        {observation && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="btn btn-danger bg-canvas"
          >
            {t('Delete', '删除')}
          </button>
        )}
      </div>

      <UnsavedChangesDialog
        open={leaveGuard.leaveTo != null}
        onStay={leaveGuard.stay}
        onLeave={leaveGuard.leave}
        subject="observation"
      />
    </form>
  );
}
