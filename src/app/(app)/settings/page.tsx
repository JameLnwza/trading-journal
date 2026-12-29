'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/components/LangProvider';
import { SignOutButton } from '@/components/SignOutButton';
import { ErrorBox, Loading, Panel } from '@/components/ui';
import { buildBackup, type Backup } from '@/lib/backup';
import { createRow, deleteRow, updateRow, type TaxonomyTable } from '@/lib/data';
import { formatTimestamp } from '@/lib/dates';
import { downloadFile } from '@/lib/download';
import { useLocalState, useRefData } from '@/lib/hooks';
import { createClient } from '@/lib/supabase/client';

interface FieldSpec {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'color';
  width?: string;
  placeholder?: string;
}

export default function SettingsPage() {
  const { data: ref, loading, error, reload } = useRefData();
  const { t } = useI18n();

  if (loading) return <Loading />;

  const optional = t('optional', '可选');

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">{t('Settings', '设置')}</h1>
        <p className="mt-0.5 text-sm text-ink-3">
          {t(
            'Everything here feeds the dropdowns and the analytics breakdowns. Changes save when you leave a field.',
            '这里的内容会用在下拉选项和分析表里。离开输入框时自动保存。',
          )}
        </p>
      </header>

      {error != null && <ErrorBox error={error} />}

      <LanguagePanel />

      <Editor
        table="strategies"
        title={t('Strategies', '策略')}
        desc={t(
          'Your trading systems. One is picked per trade, so keep this list short — four is plenty.',
          '你的交易系统。每笔交易选一个,所以保持精简 —— 四个就够了。',
        )}
        rows={ref.strategies}
        onChanged={reload}
        fields={[
          { key: 'name', label: t('Name', '名称'), width: 'flex-1', placeholder: 'e.g. TCISD Reversal' },
          { key: 'description', label: t('Note', '备注'), width: 'flex-1', placeholder: optional },
          { key: 'color', label: t('Colour', '颜色'), type: 'color', width: 'w-16' },
        ]}
        blank={{ name: t('New strategy', '新策略'), color: '#6366f1', sort_order: 99 }}
      />

      <Editor
        table="confluences"
        title={t('Confluences', '共振信号')}
        desc={t(
          'Signals you stack behind an entry. Tagged as many per trade as apply.',
          '支撑入场的信号。每笔交易可以选多个。',
        )}
        rows={ref.confluences}
        onChanged={reload}
        fields={[
          { key: 'name', label: t('Name', '名称'), width: 'flex-1', placeholder: 'e.g. Absorption' },
          { key: 'category', label: t('Group', '分组'), width: 'w-32', placeholder: optional },
        ]}
        blank={{ name: t('New confluence', '新信号'), sort_order: 99 }}
      />

      <Editor
        table="rule_breaks"
        title={t('Rule breaks', '违规类型')}
        desc={t(
          'Your personal list of ways to lose money that have nothing to do with the market.',
          '你自己那些和市场无关的亏钱方式。',
        )}
        rows={ref.ruleBreaks}
        onChanged={reload}
        fields={[
          { key: 'name', label: t('Name', '名称'), width: 'flex-1', placeholder: 'e.g. Revenge Trade' },
          { key: 'description', label: t('Note', '备注'), width: 'flex-1', placeholder: optional },
          { key: 'severity', label: t('Sev', '严重度'), type: 'number', width: 'w-16' },
        ]}
        blank={{ name: t('New rule', '新规则'), severity: 2, sort_order: 99 }}
      />

      <Editor
        table="phenomena"
        title={t('Phenomena', '现象')}
        desc={t(
          'Patterns you want to measure on the Observations page. Each sighting is counted, traded or not.',
          '想在「现象观察」里统计的规律。每次看到都会计数,不管有没有交易。',
        )}
        rows={ref.phenomena}
        onChanged={reload}
        fields={[
          { key: 'name', label: t('Name', '名称'), width: 'flex-1', placeholder: '例:开盘扫低点后收回 VWAP' },
          { key: 'description', label: t('Note', '备注'), width: 'flex-1', placeholder: optional },
          { key: 'color', label: t('Colour', '颜色'), type: 'color', width: 'w-16' },
        ]}
        blank={{ name: t('New phenomenon', '新现象'), color: '#06b6d4', sort_order: 99 }}
      />

      <Editor
        table="accounts"
        title={t('Accounts', '账户')}
        desc={t('Separate brokers keep their own equity curve.', '不同券商各自有资金曲线。')}
        rows={ref.accounts}
        onChanged={reload}
        fields={[
          { key: 'name', label: t('Name', '名称'), width: 'flex-1', placeholder: 'e.g. Main' },
          { key: 'broker', label: t('Broker', '券商'), width: 'w-32', placeholder: optional },
          { key: 'default_risk', label: t('Risk $', '风险 $'), type: 'number', width: 'w-24' },
        ]}
        blank={{ name: t('New account', '新账户'), currency: 'USD', sort_order: 99 }}
      />

      <Editor
        table="instruments"
        title={t('Instruments', '品种')}
        desc={t(
          'Tick size + tick value let the trade form work out Risk $ from your entry, stop and size. Default size is the position you normally take — useful for spotting when you oversized.',
          '最小跳动 + 跳动价值让交易表单能根据入场、止损和仓位算出风险 $。默认仓位是你平常的仓位 —— 方便发现超仓。',
        )}
        rows={ref.instruments}
        onChanged={reload}
        fields={[
          { key: 'symbol', label: t('Symbol', '代码'), width: 'w-28', placeholder: 'MNQ' },
          { key: 'display_name', label: t('Name', '名称'), width: 'flex-1', placeholder: optional },
          { key: 'tick_size', label: t('Tick', '跳动'), type: 'number', width: 'w-24' },
          { key: 'tick_value', label: t('Tick $', '跳动 $'), type: 'number', width: 'w-24' },
          { key: 'default_size', label: t('Size', '仓位'), type: 'number', width: 'w-20' },
        ]}
        blank={{ symbol: 'NEW', sort_order: 99 }}
      />

      <BackupPanel />

      <AccountPanel />
    </div>
  );
}

function LanguagePanel() {
  const { lang, setLang, t } = useI18n();
  return (
    <Panel
      title={t('Language', '语言')}
      desc={t(
        'Interface language. Your notes stay as you wrote them. Remembered on this device.',
        '界面语言。笔记内容保持你写的原样。在这台设备上记住选择。',
      )}
    >
      <div className="flex gap-1.5">
        {(
          [
            ['en', 'English'],
            ['zh', '中文'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="chip"
            data-on={lang === value}
            aria-pressed={lang === value}
            onClick={() => setLang(value)}
          >
            {label}
          </button>
        ))}
      </div>
    </Panel>
  );
}

/** The only sign-out on mobile — the top bar has no room for it there. */
function AccountPanel() {
  const [email, setEmail] = useState<string | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const {
        data: { user },
      } = await createClient().auth.getUser();
      if (!cancelled) setEmail(user?.email ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Panel title={t('Account', '账号')} right={<SignOutButton className="btn btn-ghost" />}>
      <p className="text-sm text-ink-3">
        {t('Signed in as ', '当前登录:')}
        <b className="text-ink">{email ?? '…'}</b>
      </p>
    </Panel>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

function BackupPanel() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [counts, setCounts] = useState<Backup['counts'] | null>(null);
  // Per device: it records when this browser last saved a copy.
  const [lastAt, setLastAt] = useLocalState<string>('journal.lastBackupAt', '');
  const { lang, t } = useI18n();

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const backup = await buildBackup();
      downloadFile(
        `journal-backup_${backup.exported_at.slice(0, 10)}.json`,
        JSON.stringify(backup, null, 2),
        'application/json',
      );
      setCounts(backup.counts);
      setLastAt(backup.exported_at);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const daysSince = lastAt ? Math.floor((Date.now() - new Date(lastAt).getTime()) / DAY_MS) : null;

  return (
    <Panel
      title={t('Backup', '备份')}
      desc={t(
        'Downloads every trade, plan, review, observation, tag and setting as one JSON file. Keep a copy somewhere safe — the free Supabase tier has no point-in-time restore. Chart images stay in storage; the file lists their paths only.',
        '把所有交易、计划、复盘、观察、标签和设置下载成一个 JSON 文件。请存到安全的地方 —— Supabase 免费版不能按时间点恢复。图表截图留在存储里,文件里只记录路径。',
      )}
      right={
        <button onClick={() => void download()} disabled={busy} className="btn btn-primary">
          {busy ? t('Exporting…', '导出中…') : t('Download backup', '下载备份')}
        </button>
      }
    >
      {error != null && (
        <div className="mb-3">
          <ErrorBox error={error} />
        </div>
      )}

      <p className="text-sm text-ink-3">
        {lastAt ? (
          <>
            {t('Last downloaded on this device: ', '这台设备上次下载:')}
            <b className="text-ink">{formatTimestamp(lastAt, lang, true)}</b>
            {daysSince != null && daysSince >= 30 && (
              <span className="text-warn">
                {t(
                  ` · ${daysSince} days ago — time for a fresh copy`,
                  ` · ${daysSince} 天前 —— 该重新备份了`,
                )}
              </span>
            )}
          </>
        ) : (
          t('No backup downloaded from this device yet.', '这台设备还没下载过备份。')
        )}
      </p>

      {counts && (
        <p className="num mt-2 text-xs text-ink-3">
          {Object.entries(counts)
            .map(([table, n]) => `${table} ${n}`)
            .join(' · ')}
        </p>
      )}
    </Panel>
  );
}

interface HasId {
  id: string;
}

/** Reads an arbitrary column off a typed row without widening the row type. */
function cellOf<T extends HasId>(row: T, key: string): unknown {
  return (row as unknown as Record<string, unknown>)[key];
}

function Editor<T extends HasId>({
  table,
  title,
  desc,
  rows,
  fields,
  blank,
  onChanged,
}: {
  table: TaxonomyTable;
  title: string;
  desc: string;
  rows: T[];
  fields: FieldSpec[];
  blank: Record<string, unknown>;
  onChanged: () => void;
}) {
  const [local, setLocal] = useState<Record<string, Record<string, unknown>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { t } = useI18n();

  const valueOf = (row: T, key: string) => {
    const override = local[row.id]?.[key];
    const raw = override !== undefined ? override : cellOf(row, key);
    return raw == null ? '' : String(raw);
  };

  function edit(id: string, key: string, value: string) {
    setLocal((prev) => ({ ...prev, [id]: { ...prev[id], [key]: value } }));
  }

  async function commit(row: T, spec: FieldSpec) {
    const pending = local[row.id]?.[spec.key];
    if (pending === undefined) return;

    const raw = String(pending);
    const value =
      spec.type === 'number' ? (raw.trim() === '' ? null : Number(raw)) : raw.trim() || null;

    if (value === cellOf(row, spec.key)) return;

    setBusy(true);
    setError(null);
    try {
      await updateRow(table, row.id, { [spec.key]: value });
      setLocal((prev) => {
        const next = { ...prev };
        if (next[row.id]) {
          const { [spec.key]: _dropped, ...rest } = next[row.id];
          void _dropped;
          next[row.id] = rest;
        }
        return next;
      });
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    setBusy(true);
    setError(null);
    try {
      await createRow(table, blank);
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: T) {
    const name = String(cellOf(row, 'name') ?? cellOf(row, 'symbol') ?? t('this item', '这一项'));
    if (
      !confirm(
        t(
          `Delete "${name}"? Records already tagged with it keep their history, but the tag is removed from them.`,
          `删除「${name}」?已打上这个标签的记录会保留,但标签会被去掉。`,
        ),
      )
    )
      return;
    setBusy(true);
    setError(null);
    try {
      await deleteRow(table, row.id);
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title={title}
      desc={desc}
      right={
        <button onClick={add} disabled={busy} className="btn btn-ghost">
          {t('Add', '添加')}
        </button>
      }
    >
      {error != null && (
        <div className="mb-3">
          <ErrorBox error={error} />
        </div>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-ink-3">{t('Nothing here yet.', '还没有内容。')}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-end gap-2">
              {fields.map((spec) => (
                <div key={spec.key} className={spec.width ?? 'flex-1'}>
                  <label className="label" htmlFor={`${row.id}-${spec.key}`}>
                    {spec.label}
                  </label>
                  <input
                    id={`${row.id}-${spec.key}`}
                    type={spec.type ?? 'text'}
                    className={`field ${spec.type === 'color' ? 'h-[38px] p-1' : ''}`}
                    placeholder={spec.placeholder}
                    value={valueOf(row, spec.key)}
                    onChange={(e) => edit(row.id, spec.key, e.target.value)}
                    onBlur={() => void commit(row, spec)}
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => void remove(row)}
                disabled={busy}
                aria-label={t('Delete', '删除')}
                className="btn btn-ghost h-[38px] px-2.5 text-ink-3 hover:text-loss"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
