'use client';

import { useEffect, useRef, useState } from 'react';
import {
  countUsage,
  createRowReturning,
  deleteRow,
  updateRow,
  type TaxonomyTable,
} from '@/lib/data';
import { useI18n } from './LangProvider';
import { ErrorBox } from './ui';

export interface TaxonomyItem {
  id: string;
  name: string;
  color?: string;
  is_active: boolean;
  sort_order: number;
}

/**
 * Chip selector for a user-owned taxonomy (strategies, confluences, rule
 * breaks) that can also edit the taxonomy in place.
 *
 * The point is that you can add a tag in the middle of logging a trade without
 * losing the half-filled form. Removal is deliberately two-tiered: a tag that
 * no trade uses can be deleted outright, but one that is already on a trade is
 * offered as "hide" first, because deleting it rewrites history — a deleted
 * strategy nulls out on old trades and a deleted confluence is cascaded off
 * them, which silently changes every backtest that included them.
 */
export function TaxonomyPicker({
  label,
  hint,
  table,
  items,
  mode,
  selected,
  onChange,
  onItemsChanged,
  tone,
  colorful = false,
  newPlaceholder,
}: {
  label: string;
  hint?: string;
  table: TaxonomyTable;
  items: TaxonomyItem[];
  mode: 'single' | 'multi';
  selected: string[];
  onChange: (ids: string[]) => void;
  onItemsChanged: () => void;
  tone?: 'win' | 'loss' | 'warn';
  colorful?: boolean;
  newPlaceholder?: string;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [managing, setManaging] = useState(false);
  /** id -> trades using it. `null` means the count could not be determined. */
  const [usage, setUsage] = useState<Record<string, number | null>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const addRef = useRef<HTMLInputElement | null>(null);
  const { t } = useI18n();
  // Phenomena are used by observations, everything else by trades.
  const obs = table === 'phenomena';
  const usedOn = (n: number) =>
    obs
      ? t(`${n} observation${n === 1 ? '' : 's'}`, `${n} 条观察`)
      : t(`${n} trade${n === 1 ? '' : 's'}`, `${n} 笔交易`);

  const active = items.filter((i) => i.is_active);

  useEffect(() => {
    if (adding) addRef.current?.focus();
  }, [adding]);

  // Usage counts decide whether deleting is safe, so they are loaded when the
  // manage panel opens rather than on every render. countUsage never rejects;
  // an unknown count comes back as null and is treated as "might be in use".
  useEffect(() => {
    if (!managing) return;
    let cancelled = false;
    Promise.all(items.map(async (i) => [i.id, await countUsage(table, i.id)] as const)).then(
      (entries) => !cancelled && setUsage(Object.fromEntries(entries)),
    );
    return () => {
      cancelled = true;
    };
  }, [managing, items, table]);

  function toggle(id: string) {
    if (mode === 'single') {
      onChange(selected.includes(id) ? [] : [id]);
    } else {
      onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
    }
  }

  async function add() {
    const name = draft.trim();
    if (!name) {
      setAdding(false);
      return;
    }

    if (items.some((i) => i.name.toLowerCase() === name.toLowerCase())) {
      setError(new Error(t(`"${name}" already exists.`, `「${name}」已经存在。`)));
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const sort_order = Math.max(0, ...items.map((i) => i.sort_order)) + 1;
      const fields: Record<string, unknown> = { name, sort_order };
      if (colorful) fields.color = nextColour(items.length);

      const id = await createRowReturning(table, fields);
      onChange(mode === 'single' ? [id] : [...selected, id]);
      setDraft('');
      setAdding(false);
      onItemsChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function rename(item: TaxonomyItem) {
    const next = (names[item.id] ?? item.name).trim();
    if (!next || next === item.name) return;
    setBusy(true);
    setError(null);
    try {
      await updateRow(table, item.id, { name: next });
      onItemsChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function recolour(item: TaxonomyItem, color: string) {
    setBusy(true);
    try {
      await updateRow(table, item.id, { color });
      onItemsChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function setActive(item: TaxonomyItem, is_active: boolean) {
    setBusy(true);
    setError(null);
    try {
      await updateRow(table, item.id, { is_active });
      if (!is_active) onChange(selected.filter((x) => x !== item.id));
      onItemsChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: TaxonomyItem) {
    const used = usage[item.id];

    const records = obs ? t('observations', '观察') : t('trades', '交易');
    let message: string;
    if (used === 0) {
      message = t(
        `Delete "${item.name}"? Nothing uses it, so nothing is lost.`,
        `删除「${item.name}」?没有任何记录在用,不会丢失数据。`,
      );
    } else if (used == null) {
      // Unknown count. Assume the worst rather than let history be rewritten.
      message = t(
        `Could not check how many ${records} use "${item.name}".\n\n` +
          `If any do, deleting it strips the tag off them and quietly changes what your past ` +
          `stats say. Hiding it keeps the history intact.\n\nDelete anyway?`,
        `无法确认有多少${records}用了「${item.name}」。\n\n` +
          `如果有,删除会把这个标签从它们身上去掉,悄悄改变你过去的统计结果。` +
          `隐藏可以保留历史。\n\n仍然删除?`,
      );
    } else {
      message = t(
        `"${item.name}" is on ${usedOn(used)}.\n\n` +
          `Deleting it strips the tag off ${used === 1 ? 'it' : 'them'}, which changes what your ` +
          `past stats say. Hiding it instead keeps the history and just removes it from this ` +
          `picker.\n\nDelete anyway?`,
        `「${item.name}」用在 ${usedOn(used)} 上。\n\n` +
          `删除会把标签从这些记录上去掉,改变你过去的统计结果。隐藏则保留历史,` +
          `只是不在这里显示。\n\n仍然删除?`,
      );
    }

    if (!confirm(message)) return;

    setBusy(true);
    setError(null);
    try {
      await deleteRow(table, item.id);
      onChange(selected.filter((x) => x !== item.id));
      onItemsChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex items-baseline gap-2">
        <span className="label mb-0">{label}</span>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setManaging((m) => !m)}
            className="ml-auto text-xs font-medium text-ink-3 transition-colors hover:text-accent"
          >
            {managing ? t('Done', '完成') : t('Manage', '管理')}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {active.map((item) => {
          const on = selected.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              className="chip"
              data-on={on}
              data-tone={tone}
              aria-pressed={on}
              onClick={() => toggle(item.id)}
              style={
                on && colorful && item.color
                  ? {
                      borderColor: item.color,
                      color: item.color,
                      background: `color-mix(in srgb, ${item.color} 14%, transparent)`,
                    }
                  : undefined
              }
            >
              {item.name}
            </button>
          );
        })}

        {adding ? (
          <span className="inline-flex items-center gap-1">
            <input
              ref={addRef}
              className="field h-[30px] w-40 rounded-full px-3 py-0 text-sm"
              placeholder={newPlaceholder ?? t('Name…', '名称…')}
              value={draft}
              disabled={busy}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void add();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setDraft('');
                  setAdding(false);
                  setError(null);
                }
              }}
              onBlur={() => {
                if (!draft.trim()) {
                  setAdding(false);
                  setError(null);
                }
              }}
            />
            <button
              type="button"
              className="chip"
              data-on={true}
              disabled={busy}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void add()}
            >
              {t('Add', '添加')}
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="chip border-dashed text-ink-3"
          >
            {t('+ New', '+ 新建')}
          </button>
        )}
      </div>

      {hint && !managing && <p className="mt-1 text-xs text-ink-3">{hint}</p>}

      {error != null && (
        <div className="mt-2">
          <ErrorBox error={error} />
        </div>
      )}

      {managing && (
        <div className="mt-3 rounded-lg border border-line bg-surface-2 p-3">
          <p className="mb-2.5 text-xs leading-relaxed text-ink-3">
            {t(
              'Rename in place. Hide keeps a tag on your old records but takes it out of this picker — that is the safe way to retire something. Delete is only offered without a warning when nothing uses it.',
              '直接改名即可。「隐藏」会保留旧记录上的标签,只是不在这里显示 —— 这是安全的停用方式。只有没被使用时,删除才不会弹出警告。',
            )}
          </p>

          <ul className="space-y-1.5">
            {items.map((item) => {
              const used = usage[item.id];
              return (
                <li key={item.id} className="flex items-center gap-1.5">
                  {colorful && (
                    <input
                      type="color"
                      aria-label={t(`Colour for ${item.name}`, `${item.name} 的颜色`)}
                      className="field h-[34px] w-9 shrink-0 p-1"
                      value={item.color ?? '#6366f1'}
                      onChange={(e) => void recolour(item, e.target.value)}
                    />
                  )}
                  <input
                    className={`field h-[34px] flex-1 py-0 text-sm ${
                      item.is_active ? '' : 'text-ink-3 line-through'
                    }`}
                    aria-label={t(`Name of ${item.name}`, `${item.name} 的名称`)}
                    value={names[item.id] ?? item.name}
                    onChange={(e) => setNames((p) => ({ ...p, [item.id]: e.target.value }))}
                    onBlur={() => void rename(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                  />
                  <span
                    className="num w-12 shrink-0 text-right text-[0.6875rem] text-ink-3"
                    title={used === null ? t('Could not check usage', '无法确认使用次数') : undefined}
                  >
                    {used === undefined
                      ? '…'
                      : used === null
                        ? '?'
                        : t(`${used} use${used === 1 ? '' : 's'}`, `用 ${used} 次`)}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void setActive(item, !item.is_active)}
                    className="btn btn-ghost h-[34px] px-2 text-xs"
                  >
                    {item.is_active ? t('Hide', '隐藏') : t('Show', '显示')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(item)}
                    aria-label={t(`Delete ${item.name}`, `删除 ${item.name}`)}
                    className="btn btn-ghost h-[34px] px-2 text-ink-3 hover:text-loss"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    >
                      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

const PALETTE = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#ef4444',
  '#84cc16',
];

function nextColour(index: number): string {
  return PALETTE[index % PALETTE.length];
}
