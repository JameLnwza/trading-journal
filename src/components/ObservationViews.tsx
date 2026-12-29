'use client';

import Link from 'next/link';
import { formatDateShort } from '@/lib/dates';
import { labelOf } from '@/lib/i18n';
import { fmtPct, fmtR } from '@/lib/metrics';
import { isTraded, type PhenomenonStats } from '@/lib/observations';
import {
  OBSERVATION_RESULTS,
  SESSIONS,
  type ObservationWithTrade,
  type Phenomenon,
} from '@/lib/types';
import { MiniBar } from './charts';
import { useI18n } from './LangProvider';
import { RBadge, toneClass } from './ui';

const RESULT_CLASS: Record<string, string> = {
  played_out: 'bg-win-soft text-win',
  failed: 'bg-loss-soft text-loss',
  unclear: 'bg-surface-2 text-ink-3',
};

/** A phenomenon name as a coloured tag, or "Untagged". */
export function PhenomenonTag({ phenomenon }: { phenomenon: Phenomenon | undefined }) {
  const { t } = useI18n();
  if (!phenomenon) {
    return (
      <span className="rounded border border-dashed border-line px-1.5 py-0.5 text-[0.6875rem] text-ink-3">
        {t('Untagged', '未归类')}
      </span>
    );
  }
  return (
    <span
      className="rounded px-1.5 py-0.5 text-[0.6875rem] font-semibold"
      style={{
        color: phenomenon.color,
        background: `color-mix(in srgb, ${phenomenon.color} 14%, transparent)`,
      }}
    >
      {phenomenon.name}
    </span>
  );
}

export function ResultBadge({ result }: { result: ObservationWithTrade['result'] }) {
  const { lang, t } = useI18n();
  if (!result) {
    return (
      <span className="rounded border border-dashed border-line px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-ink-3">
        {t('Pending', '待定')}
      </span>
    );
  }
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide ${RESULT_CLASS[result]}`}
    >
      {labelOf(OBSERVATION_RESULTS, result, lang)}
    </span>
  );
}

/** One observation as a list row, linking to its edit page. */
export function ObservationCard({
  obs,
  phenomenon,
  showDate = true,
}: {
  obs: ObservationWithTrade;
  phenomenon: Phenomenon | undefined;
  showDate?: boolean;
}) {
  const { lang, t } = useI18n();
  const traded = isTraded(obs);

  return (
    <li>
      <Link
        href={`/observations/${obs.id}`}
        className="card block px-3.5 py-3 transition-colors hover:border-ink-3"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {(showDate || obs.observed_time) && (
            <span className="num text-xs text-ink-3">
              {showDate && formatDateShort(obs.observed_on, lang)}
              {showDate && obs.observed_time && ' '}
              {obs.observed_time?.slice(0, 5)}
            </span>
          )}
          <PhenomenonTag phenomenon={phenomenon} />
          {obs.symbol && <span className="text-sm font-semibold">{obs.symbol}</span>}
          {obs.direction && (
            <span className={`text-xs ${obs.direction === 'long' ? 'text-win' : 'text-loss'}`}>
              {obs.direction === 'long' ? t('↑ Long', '↑ 多') : t('↓ Short', '↓ 空')}
            </span>
          )}
          {obs.session && (
            <span className="text-xs text-ink-3">{labelOf(SESSIONS, obs.session, lang)}</span>
          )}
          <span className="ml-auto flex items-center gap-1.5">
            <ResultBadge result={obs.result} />
            {traded ? (
              <>
                <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-accent">
                  {t('Traded', '已交易')}
                </span>
                <RBadge r={obs.trade!.r_multiple} />
              </>
            ) : (
              <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-ink-3">
                {t('Watched', '观察')}
              </span>
            )}
          </span>
        </div>
        {obs.notes && (
          <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs leading-relaxed text-ink-3">
            {obs.notes}
          </p>
        )}
      </Link>
    </li>
  );
}

/**
 * The phenomenon scoreboard. "Hit rate" is about the phenomenon; "trade net R"
 * is about you. A phenomenon with a high hit rate and a negative net R points at
 * execution, not at the idea.
 */
export function PhenomenonTable({
  rows,
  untagged = 0,
  minSeen = 5,
}: {
  rows: PhenomenonStats[];
  untagged?: number;
  minSeen?: number;
}) {
  const { t } = useI18n();

  if (rows.length === 0) {
    return (
      <p className="py-3 text-sm text-ink-3">
        {untagged > 0
          ? t(
              `${untagged} observation${untagged === 1 ? '' : 's'} not tagged with a phenomenon yet — tag them to see stats.`,
              `有 ${untagged} 条观察还没归类到现象 —— 归类后才会出现统计。`,
            )
          : t('No observations in this period.', '这段时间没有观察记录。')}
      </p>
    );
  }

  const maxAbsR = Math.max(...rows.map((r) => Math.abs(r.trades.netR)), 1e-6);
  const hit = (n: number, of: number, rate: number) =>
    of > 0 ? (
      <>
        {fmtPct(rate)}
        <span className="ml-1 text-[0.6875rem] text-ink-3">
          {n}/{of}
        </span>
      </>
    ) : (
      <span className="text-ink-3">--</span>
    );

  // Worth saying out loud: the phenomenon works, your trades on it don't.
  const leaks = rows.filter(
    (r) => r.all.playedOut + r.all.failed >= 3 && r.all.hitRate >= 0.6 && r.trades.scored >= 2 && r.trades.netR < 0,
  );

  return (
    <div className="space-y-3">
      <div className="scroll-x -mx-1">
        <table className="w-full min-w-[600px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line-soft text-left whitespace-nowrap">
              <th className="px-1 pb-2 font-medium text-ink-3">{t('Phenomenon', '现象')}</th>
              <th className="px-1 pb-2 text-right font-medium text-ink-3">{t('Seen', '次数')}</th>
              <th className="px-1 pb-2 text-right font-medium text-ink-3">
                {t('Hit rate', '兑现率')}
              </th>
              <th className="px-1 pb-2 text-right font-medium text-ink-3">
                {t('Watched', '只观察')}
              </th>
              <th className="px-1 pb-2 text-right font-medium text-ink-3">
                {t('Traded', '真实交易')}
              </th>
              <th className="px-1 pb-2 text-right font-medium text-ink-3">
                {t('Trade net R', '交易净 R')}
              </th>
              <th className="px-1 pb-2 text-right font-medium text-ink-3">
                {t('Trade win%', '交易胜率')}
              </th>
              <th className="w-20 px-1 pb-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const thin = row.all.total < minSeen;
              const decided = (h: PhenomenonStats['all']) => h.playedOut + h.failed;
              return (
                <tr
                  key={row.key}
                  className={`border-b border-line-soft last:border-0 ${thin ? 'opacity-45' : ''}`}
                >
                  <td className="px-1 py-2 font-medium">
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: row.color ?? undefined }} />
                    {row.label}
                    {thin && (
                      <span className="ml-1.5 text-xs font-normal text-ink-3">
                        {t('thin', '样本少')}
                      </span>
                    )}
                  </td>
                  <td className="num px-1 py-2 text-right text-ink-2">{row.all.total}</td>
                  <td className="num px-1 py-2 text-right font-semibold">
                    {hit(row.all.playedOut, decided(row.all), row.all.hitRate)}
                  </td>
                  <td className="num px-1 py-2 text-right text-ink-2">
                    {row.watched.total > 0 ? (
                      <>
                        {row.watched.total}
                        <span className="text-ink-3"> · </span>
                        {decided(row.watched) > 0 ? fmtPct(row.watched.hitRate) : '--'}
                      </>
                    ) : (
                      <span className="text-ink-3">0</span>
                    )}
                  </td>
                  <td className="num px-1 py-2 text-right text-ink-2">
                    {row.traded.total > 0 ? (
                      <>
                        {row.traded.total}
                        <span className="text-ink-3"> · </span>
                        {decided(row.traded) > 0 ? fmtPct(row.traded.hitRate) : '--'}
                      </>
                    ) : (
                      <span className="text-ink-3">0</span>
                    )}
                  </td>
                  <td
                    className={`num px-1 py-2 text-right font-semibold ${
                      row.trades.scored > 0 ? toneClass(row.trades.netR) : 'text-ink-3'
                    }`}
                  >
                    {row.trades.scored > 0 ? fmtR(row.trades.netR, 1) : '--'}
                  </td>
                  <td className="num px-1 py-2 text-right text-ink-2">
                    {row.trades.wins + row.trades.losses > 0 ? fmtPct(row.trades.winRate) : '--'}
                  </td>
                  <td className="px-1 py-2">
                    {row.trades.scored > 0 && <MiniBar value={row.trades.netR} max={maxAbsR} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {leaks.map((r) => (
        <p key={r.key} className="rounded-lg bg-warn-soft px-3.5 py-2.5 text-sm leading-relaxed text-warn">
          {t(
            `"${r.label}" played out ${fmtPct(r.all.hitRate)} of the time, but your trades on it came to ${fmtR(r.trades.netR, 1)}. The phenomenon works — the leak is in how it is traded.`,
            `「${r.label}」兑现率 ${fmtPct(r.all.hitRate)},但你做它的交易净 R 是 ${fmtR(r.trades.netR, 1)}。现象本身有效 —— 问题出在执行上。`,
          )}
        </p>
      ))}

      {untagged > 0 && (
        <p className="text-xs text-ink-3">
          {t(
            `+ ${untagged} untagged observation${untagged === 1 ? '' : 's'}, not counted above.`,
            `另有 ${untagged} 条未归类的观察,未计入上表。`,
          )}
        </p>
      )}
      <p className="text-xs leading-relaxed text-ink-3">
        {t(
          'Hit rate = played out ÷ (played out + failed); unclear and pending are left out. Trade net R uses each linked trade once.',
          '兑现率 = 兑现 ÷ (兑现 + 失败),「不明确」和「待定」不计入。交易净 R 每笔关联交易只算一次。',
        )}
      </p>
    </div>
  );
}
