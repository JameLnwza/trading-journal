'use client';

import { useMemo } from 'react';
import { BreakdownTable } from '@/components/BreakdownTable';
import { useI18n } from '@/components/LangProvider';
import { RangePicker } from '@/components/RangePicker';
import { EmptyState, ErrorBox, Loading, Panel, toneClass } from '@/components/ui';
import { rangeLabel } from '@/lib/dates';
import { useRefData, useStoredRange, useTrades } from '@/lib/hooks';
import {
  breakdownBy,
  breakdownByTags,
  byConfidence,
  byDirection,
  byExitReason,
  byMoodBefore,
  byPrevOutcome,
  bySequence,
  bySession,
  bySymbol,
  byWeekday,
  excursionInsight,
  fmtPct,
  fmtR,
} from '@/lib/metrics';

export default function AnalyticsPage() {
  const [rangeKey, setRangeKey] = useStoredRange();
  const { data: trades, loading, error } = useTrades(rangeKey);
  const { data: ref } = useRefData();
  const { lang, t } = useI18n();

  const strategyRows = useMemo(
    () =>
      breakdownBy(trades, (tr) => {
        const s = ref.strategies.find((x) => x.id === tr.strategy_id);
        return s ? { key: s.id, label: s.name } : { key: 'none', label: t('Untagged', '未标记') };
      }),
    [trades, ref.strategies, t],
  );

  const confluenceRows = useMemo(
    () =>
      breakdownByTags(
        trades,
        (tr) => tr.confluence_ids,
        (id) => ref.confluences.find((c) => c.id === id)?.name,
      ),
    [trades, ref.confluences],
  );

  const ruleBreakRows = useMemo(
    () =>
      breakdownByTags(
        trades,
        (tr) => tr.rule_break_ids,
        (id) => ref.ruleBreaks.find((r) => r.id === id)?.name,
      ),
    [trades, ref.ruleBreaks],
  );

  const excursion = useMemo(() => excursionInsight(trades), [trades]);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('Analytics', '分析')}</h1>
        <span className="text-sm text-ink-3">{rangeLabel(rangeKey, lang)}</span>
      </header>

      <RangePicker value={rangeKey} onChange={setRangeKey} />

      {error != null && <ErrorBox error={error} />}

      {loading ? (
        <Loading />
      ) : trades.length === 0 ? (
        <EmptyState
          title={t('No trades in this period', '这段时间没有交易')}
          hint={t(
            'Every table below needs data before it can say anything useful.',
            '下面的每张表都需要数据才能说明问题。',
          )}
        />
      ) : (
        <>
          <Panel
            title={t('Strategy', '策略')}
            desc={t(
              'Net R per system. The one at the bottom is the one to question.',
              '每套系统的净 R。排在最下面的那套最值得怀疑。',
            )}
          >
            <BreakdownTable rows={strategyRows} nameHeader={t('Strategy', '策略')} />
          </Panel>

          <Panel
            title={t('Confluences', '共振信号')}
            desc={t(
              'A trade with three confluences appears in all three rows, so these will not add up to your totals. The question is which signals show up in your winners.',
              '一笔交易有三个共振信号,就会出现在三行里,所以加起来不等于总数。要看的是哪些信号常出现在赢单里。',
            )}
          >
            <BreakdownTable rows={confluenceRows} nameHeader={t('Confluence', '信号')} />
          </Panel>

          <Panel
            title={t('Rule breaks', '违规')}
            desc={t(
              'What each bad habit has actually cost you, in R.',
              '每个坏习惯实际让你付出了多少 R。',
            )}
          >
            <BreakdownTable
              rows={ruleBreakRows}
              nameHeader={t('Broken rule', '违反的规则')}
              minTrades={3}
              emptyLabel={t(
                'No rule breaks tagged in this period. Good.',
                '这段时间没有违规标记。很好。',
              )}
            />
          </Panel>

          <Panel
            title={t('Trade number of the day', '当天第几笔')}
            desc={t(
              'If the numbers fall off a cliff after trade two or three, that is overtrading with a price tag on it.',
              '如果第二、三笔之后数据断崖下跌,那就是过度交易的代价。',
            )}
          >
            <BreakdownTable
              rows={bySequence(trades, lang)}
              nameHeader={t('Sequence', '顺序')}
              minTrades={3}
            />
          </Panel>

          <Panel
            title={t('What came before', '上一笔之后')}
            desc={t(
              'How you perform right after a loss is your revenge-trading number.',
              '亏损之后紧接着的表现,就是你的报复性交易指标。',
            )}
          >
            <BreakdownTable
              rows={byPrevOutcome(trades, lang)}
              nameHeader={t('Previous trade', '上一笔')}
              minTrades={3}
            />
          </Panel>

          <Panel title={t('Session', '时段')}>
            <BreakdownTable rows={bySession(trades, lang)} nameHeader={t('Session', '时段')} />
          </Panel>

          <Panel title={t('Day of week', '星期')}>
            <BreakdownTable rows={byWeekday(trades, lang)} nameHeader={t('Day', '星期')} />
          </Panel>

          <Panel title={t('Instrument', '品种')}>
            <BreakdownTable rows={bySymbol(trades)} nameHeader={t('Symbol', '品种')} />
          </Panel>

          <Panel title={t('Direction', '方向')}>
            <BreakdownTable rows={byDirection(trades, lang)} nameHeader={t('Direction', '方向')} />
          </Panel>

          <Panel
            title={t('Mood before entry', '入场前情绪')}
            desc={t(
              'Mood is recorded before you know the outcome, so this is predictive rather than descriptive.',
              '情绪是在知道结果之前记录的,所以这张表有预测意义,而不只是事后描述。',
            )}
          >
            <BreakdownTable
              rows={byMoodBefore(trades, lang)}
              nameHeader={t('Mood', '情绪')}
              minTrades={3}
            />
          </Panel>

          <Panel title={t('Confidence before entry', '入场前信心')}>
            <BreakdownTable
              rows={byConfidence(trades, lang)}
              nameHeader={t('Confidence', '信心')}
              minTrades={3}
            />
          </Panel>

          <Panel title={t('How trades ended', '出场方式')}>
            <BreakdownTable
              rows={byExitReason(trades, lang)}
              nameHeader={t('Exit reason', '出场原因')}
              minTrades={3}
            />
          </Panel>

          <ExcursionPanel data={excursion} />
        </>
      )}
    </div>
  );
}

function ExcursionPanel({ data }: { data: ReturnType<typeof excursionInsight> }) {
  const hasMfe = data.mfeCount >= 3;
  const hasMae = data.maeCount >= 3;
  const { t } = useI18n();

  return (
    <Panel
      title={t('Stop and target quality', '止损与目标质量')}
      desc={t(
        'Built from the MAE and MFE prices you record. Fill those in on a few trades and this becomes the most actionable panel here.',
        '基于你记录的 MAE 和 MFE 价格。多填几笔,这会是这页最有用的一块。',
      )}
    >
      {!hasMfe && !hasMae ? (
        <p className="text-sm text-ink-3">
          {t(
            'Not enough MAE/MFE data yet. Add the best and worst price each trade reached while you were in it.',
            'MAE/MFE 数据还不够。填上每笔交易持仓期间到过的最好和最差价格。',
          )}
        </p>
      ) : (
        <div className="space-y-3">
          {hasMfe && (
            <div className="rounded-lg bg-surface-2 px-3.5 py-3">
              <p className="section-title">{t('Target', '目标')}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                {t(
                  `Across ${data.mfeCount} trades, price ran to an average of `,
                  `在 ${data.mfeCount} 笔交易中,价格平均朝有利方向走到 `,
                )}
                <b className="num text-ink">{fmtR(data.avgMfeR)}</b>
                {t(' in your favour, and you realised ', ',而你实际拿到 ')}
                <b className={`num ${toneClass(data.avgRealisedR)}`}>{fmtR(data.avgRealisedR)}</b>
                {t('.', '。')}
                {data.leftOnTableR > 0.15 ? (
                  <>
                    {t(' That is ', '平均每笔少拿了 ')}
                    <b className="num text-warn">{data.leftOnTableR.toFixed(2)}R</b>
                    {t(
                      ' per trade left on the table — your exits may be early.',
                      ' —— 你可能出场太早了。',
                    )}
                  </>
                ) : (
                  <>
                    {t(
                      ' Your exits are close to the move you actually get.',
                      '你的出场和实际走势很接近。',
                    )}
                  </>
                )}
              </p>
            </div>
          )}

          {hasMae && (
            <div className="rounded-lg bg-surface-2 px-3.5 py-3">
              <p className="section-title">{t('Stop', '止损')}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                {t('Winning trades dipped to an average of ', '赢单在走出来之前,平均先逆向到 ')}
                <b className="num text-ink">{fmtR(data.avgMaeOnWinnersR)}</b>
                {t(' against you before working.', '。')}
                {data.avgMaeOnWinnersR < -0.7 ? (
                  <>
                    {t(
                      ' Your winners run close to the stop — a slightly wider stop may survive more of them.',
                      '你的赢单离止损很近 —— 稍微放宽止损可能会保住更多赢单。',
                    )}
                  </>
                ) : (
                  <>
                    {t(
                      ' Your winners tend to work quickly, so the stop has room.',
                      '你的赢单通常很快走出来,止损还有空间。',
                    )}
                  </>
                )}
              </p>
            </div>
          )}

          {data.losersThatWereUp1R > 0 && (
            <div className="rounded-lg bg-warn-soft px-3.5 py-3">
              <p className="section-title">{t('Give-backs', '盈利回吐')}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-warn">
                <b className="num">{fmtPct(data.losersThatWereUp1R)}</b>
                {t(
                  ' of your losing trades had been up 1R or more before reversing. Moving a stop to breakeven at 1R would have changed those.',
                  ' 的亏损单曾经浮盈 1R 以上才反转。到 1R 时把止损移到保本,结果就会不同。',
                )}
              </p>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
