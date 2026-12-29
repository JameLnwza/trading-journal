'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/components/LangProvider';
import { ObservationCard, PhenomenonTable } from '@/components/ObservationViews';
import { RangePicker } from '@/components/RangePicker';
import { EmptyState, ErrorBox, Loading, Panel } from '@/components/ui';
import { rangeLabel, resolveRange } from '@/lib/dates';
import { useObservations, useRefData, useStoredRange } from '@/lib/hooks';
import { isTraded, phenomenonStats, untagged } from '@/lib/observations';

type SourceFilter = 'all' | 'watched' | 'traded';

export default function ObservationsPage() {
  const { lang, t } = useI18n();
  const [rangeKey, setRangeKey] = useStoredRange('journal.obs.range', 'this_month');
  const range = resolveRange(rangeKey);
  const { data: obs, loading, error } = useObservations(range.from, range.to);
  const { data: ref } = useRefData();

  const [phenomenonId, setPhenomenonId] = useState('');
  const [source, setSource] = useState<SourceFilter>('all');

  const byId = useMemo(() => new Map(ref.phenomena.map((p) => [p.id, p])), [ref.phenomena]);
  const stats = useMemo(() => phenomenonStats(obs, ref.phenomena), [obs, ref.phenomena]);
  const untaggedCount = useMemo(() => untagged(obs, ref.phenomena), [obs, ref.phenomena]);

  const filtered = useMemo(
    () =>
      obs.filter((o) => {
        if (phenomenonId === 'none' && o.phenomenon_id && byId.has(o.phenomenon_id)) return false;
        if (phenomenonId && phenomenonId !== 'none' && o.phenomenon_id !== phenomenonId) return false;
        if (source === 'watched' && isTraded(o)) return false;
        if (source === 'traded' && !isTraded(o)) return false;
        return true;
      }),
    [obs, phenomenonId, source, byId],
  );

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('Observations', '现象观察')}</h1>
        <span className="text-sm text-ink-3">{rangeLabel(rangeKey, lang)}</span>
        <Link href="/observations/new" className="btn btn-primary ml-auto">
          {t('+ Record', '+ 记录')}
        </Link>
      </header>

      <p className="text-sm leading-relaxed text-ink-3">
        {t(
          'Phenomena you notice in the market, traded or not. Kept apart from the trade journal — nothing here changes your trade stats.',
          '在盘面上发现的现象,不管有没有交易都记下来。和交易日志完全分开 —— 这里的记录不会影响交易统计。',
        )}
      </p>

      <RangePicker value={rangeKey} onChange={setRangeKey} />

      {error != null && <ErrorBox error={error} />}

      {loading ? (
        <Loading />
      ) : obs.length === 0 ? (
        <EmptyState
          title={t('No observations in this period', '这段时间没有观察记录')}
          hint={t(
            'Saw something worth tracking? Record it — with or without a trade.',
            '看到值得追踪的现象?记下来 —— 有没有交易都可以。',
          )}
          action={
            <Link href="/observations/new" className="btn btn-primary">
              {t('+ Record', '+ 记录')}
            </Link>
          }
        />
      ) : (
        <>
          <Panel
            title={t('By phenomenon', '按现象统计')}
            desc={t(
              'Hit rate says whether the phenomenon works. Trade net R says whether you make money trading it.',
              '兑现率看现象本身灵不灵;交易净 R 看你做它能不能赚钱。',
            )}
          >
            <PhenomenonTable rows={stats} untagged={untaggedCount} />
          </Panel>

          <div className="flex flex-wrap gap-2">
            <select
              className="field w-auto"
              value={phenomenonId}
              onChange={(e) => setPhenomenonId(e.target.value)}
            >
              <option value="">{t('All phenomena', '全部现象')}</option>
              {ref.phenomena.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="none">{t('Untagged', '未归类')}</option>
            </select>
            <select
              className="field w-auto"
              value={source}
              onChange={(e) => setSource(e.target.value as SourceFilter)}
            >
              <option value="all">{t('Watched + traded', '观察 + 交易')}</option>
              <option value="watched">{t('Watched only', '只观察')}</option>
              <option value="traded">{t('Traded', '真实交易')}</option>
            </select>
            <span className="self-center text-sm text-ink-3">
              {filtered.length} / {obs.length}
            </span>
          </div>

          {filtered.length === 0 ? (
            <p className="px-1 text-sm text-ink-3">{t('Nothing matches these filters.', '没有符合筛选条件的记录。')}</p>
          ) : (
            <ul className="space-y-2">
              {filtered.map((o) => (
                <ObservationCard
                  key={o.id}
                  obs={o}
                  phenomenon={o.phenomenon_id ? byId.get(o.phenomenon_id) : undefined}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
