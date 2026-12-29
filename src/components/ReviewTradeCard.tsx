'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadScreenshots, signedUrl, updateTradeFields } from '@/lib/data';
import { formatDateShort } from '@/lib/dates';
import { labelOf } from '@/lib/i18n';
import { fmtR } from '@/lib/metrics';
import { SESSIONS, type TradeWithTags } from '@/lib/types';
import { useI18n } from './LangProvider';
import { Lightbox } from './Lightbox';
import { RBadge, toneClass } from './ui';

function fmtNum(n: number | null): string {
  if (n == null) return '—';
  return n.toFixed(5).replace(/\.?0+$/, '');
}

/**
 * Read-only view of one trade for the Review page. The plan facts (levels, R,
 * discipline, screenshots) are fixed; the four written fields can be opened for
 * an inline edit if a weekend thought lands, saved straight to the row.
 */
export function ReviewTradeCard({
  trade,
  strategyName,
  confluenceNames,
  ruleBreakNames,
}: {
  trade: TradeWithTags;
  strategyName?: string;
  confluenceNames: string[];
  ruleBreakNames: string[];
}) {
  const [shots, setShots] = useState<{ src: string; alt: string }[]>([]);
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const { lang, t } = useI18n();

  useEffect(() => {
    let cancelled = false;
    loadScreenshots(trade.id)
      .then(async (rows) => {
        const signed = await Promise.all(
          rows.map(async (s) => ({
            src: (await signedUrl(s.storage_path)) ?? '',
            alt: s.caption ?? 'Chart screenshot',
          })),
        );
        if (!cancelled) setShots(signed.filter((s) => s.src));
      })
      .catch(() => {
        /* a missing screenshot is not worth interrupting a review for */
      });
    return () => {
      cancelled = true;
    };
  }, [trade.id]);

  const notes: { key: keyof TradeWithTags; label: string }[] = [
    { key: 'setup_notes', label: t('Why I took it', '为什么做这笔') },
    { key: 'execution_notes', label: t('What happened / how I felt', '发生了什么 / 感受') },
    { key: 'lesson', label: t('What I learned', '学到了什么') },
    { key: 'improvement', label: t('What I can improve', '可以改进什么') },
  ];
  const hasNotes = notes.some((n) => (trade[n.key] as string | null)?.trim());

  return (
    <div className="card space-y-2.5 p-3.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="num text-xs text-ink-3">
          {formatDateShort(trade.trade_date, lang)} · #{trade.seq_no}
        </span>
        <span className="font-semibold">{trade.symbol}</span>
        <span className={trade.direction === 'long' ? 'text-win' : 'text-loss'}>
          {trade.direction === 'long' ? t('Long', '多') : t('Short', '空')}
        </span>
        {trade.session && (
          <span className="text-xs text-ink-3">{labelOf(SESSIONS, trade.session, lang)}</span>
        )}
        {strategyName && <span className="text-xs text-ink-3">· {strategyName}</span>}
        {!trade.followed_rules && (
          <span className="rounded bg-loss-soft px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-loss">
            {t('Rule break', '违规')}
          </span>
        )}
        {!trade.in_plan && (
          <span className="rounded bg-warn-soft px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-warn">
            {t('Off plan', '计划外')}
          </span>
        )}
        <span className="ml-auto flex items-center gap-2">
          <RBadge r={trade.r_multiple} />
          <Link href={`/trades/${trade.id}`} className="text-xs text-accent hover:underline">
            {t('Edit', '编辑')}
          </Link>
        </span>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-surface-2 px-3 py-2 text-xs text-ink-3">
        <span>
          {t('Entry', '入场')} <b className="num text-ink">{fmtNum(trade.entry_price)}</b>
        </span>
        <span>
          {t('Stop', '止损')} <b className="num text-ink">{fmtNum(trade.stop_price)}</b>
        </span>
        <span>
          {t('Target', '目标')} <b className="num text-ink">{fmtNum(trade.target_price)}</b>
        </span>
        <span>
          {t('Exit', '出场')} <b className="num text-ink">{fmtNum(trade.exit_price)}</b>
        </span>
        <span>
          {t('Size', '仓位')} <b className="num text-ink">{fmtNum(trade.size)}</b>
        </span>
        {trade.planned_rr != null && (
          <span>
            RR <b className="num text-ink">{trade.planned_rr.toFixed(2)} : 1</b>
          </span>
        )}
        {trade.mae_r != null && (
          <span>
            MAE <b className={`num ${toneClass(trade.mae_r)}`}>{fmtR(trade.mae_r)}</b>
          </span>
        )}
        {trade.mfe_r != null && (
          <span>
            MFE <b className={`num ${toneClass(trade.mfe_r)}`}>{fmtR(trade.mfe_r)}</b>
          </span>
        )}
      </div>

      {(confluenceNames.length > 0 || ruleBreakNames.length > 0) && (
        <div className="flex flex-wrap gap-1">
          {confluenceNames.map((n) => (
            <span key={n} className="rounded bg-surface-2 px-1.5 py-0.5 text-[0.6875rem] text-ink-2">
              {n}
            </span>
          ))}
          {ruleBreakNames.map((n) => (
            <span key={n} className="rounded bg-loss-soft px-1.5 py-0.5 text-[0.6875rem] text-loss">
              {n}
            </span>
          ))}
        </div>
      )}

      {(trade.mood_before || trade.confidence_before || trade.mood_after) && (
        <p className="text-xs text-ink-3">
          {[
            trade.mood_before && `${t('mood', '情绪')} ${trade.mood_before}/5`,
            trade.confidence_before && `${t('conf', '信心')} ${trade.confidence_before}/5`,
            trade.mood_after && `${t('after', '出场后')} ${trade.mood_after}/5`,
          ]
            .filter(Boolean)
            .join('  ·  ')}
        </p>
      )}

      {editing ? (
        <div className="space-y-2.5">
          {notes.map((n) => (
            <NoteField
              key={n.key as string}
              tradeId={trade.id}
              field={n.key as string}
              label={n.label}
              initial={(trade[n.key] as string | null) ?? ''}
            />
          ))}
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="text-xs text-ink-3 hover:text-ink"
          >
            {t('Done', '完成')}
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          {notes.map((n) => {
            const v = (trade[n.key] as string | null)?.trim();
            if (!v) return null;
            return (
              <p key={n.key as string} className="text-sm leading-relaxed text-ink-2">
                <span className="text-ink-3">{n.label}: </span>
                {v}
              </p>
            );
          })}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-xs text-accent hover:underline"
          >
            {hasNotes ? t('Edit notes', '编辑笔记') : t('Add notes', '添加笔记')}
          </button>
        </div>
      )}

      {shots.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {shots.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setViewerAt(i)}
              className="shrink-0 cursor-zoom-in"
              aria-label={t('Open screenshot', '查看截图')}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.src}
                alt={s.alt}
                className="h-20 rounded border border-line object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {viewerAt != null && (
        <Lightbox
          items={shots}
          index={viewerAt}
          onIndex={setViewerAt}
          onClose={() => setViewerAt(null)}
        />
      )}
    </div>
  );
}

function NoteField({
  tradeId,
  field,
  label,
  initial,
}: {
  tradeId: string;
  field: string;
  label: string;
  initial: string;
}) {
  const [value, setValue] = useState(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const { t } = useI18n();

  async function commit() {
    if (value === initial) return;
    setState('saving');
    try {
      await updateTradeFields(tradeId, { [field]: value.trim() || null });
      setState('saved');
      setTimeout(() => setState('idle'), 1500);
    } catch {
      setState('idle');
    }
  }

  return (
    <label className="block">
      <span className="label flex items-center gap-2">
        {label}
        {state === 'saving' && <span className="text-ink-3">{t('saving…', '保存中…')}</span>}
        {state === 'saved' && <span className="text-win">{t('saved', '已保存')}</span>}
      </span>
      <textarea
        className="field"
        rows={2}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
      />
    </label>
  );
}
