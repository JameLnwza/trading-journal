'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { EquityPoint } from '@/lib/metrics';
import { useI18n } from './LangProvider';

/** Measures a container so charts can be drawn at real pixel sizes. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setWidth(Math.round(entry.contentRect.width));
    });
    ro.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  return { ref, width };
}

/**
 * Indexes to label along the x-axis: evenly spaced, the last point always
 * included, and any regular tick that would sit on top of it removed.
 */
function tickIndexes(count: number, target = 6): number[] {
  if (count <= 1) return count === 1 ? [0] : [];
  const step = Math.max(1, Math.ceil(count / target));
  const last = count - 1;
  const out: number[] = [];
  for (let i = 0; i < last; i += step) {
    if (last - i >= step * 0.75) out.push(i);
  }
  out.push(last);
  return out;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) return [min];
  const span = max - min;
  const rawStep = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const step = (norm >= 5 ? 5 : norm >= 2 ? 2 : 1) * mag;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

/**
 * Cumulative R over time. The zero line is drawn explicitly because
 * "am I above or below break-even" is the first question being asked, and the
 * curve changes colour where it crosses that line.
 */
export function EquityChart({ points, height = 240 }: { points: EquityPoint[]; height?: number }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const { t } = useI18n();
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);

  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 26;

  const innerW = Math.max(0, width - padL - padR);
  const innerH = height - padT - padB;

  let body: React.ReactNode = null;

  if (width > 0 && points.length > 0) {
    const values = points.map((p) => p.cumulativeR);
    const rawMin = Math.min(0, ...values);
    const rawMax = Math.max(0, ...values);
    const pad = (rawMax - rawMin) * 0.12 || 1;
    const yMin = rawMin - pad;
    const yMax = rawMax + pad;

    const x = (i: number) =>
      padL + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
    const y = (v: number) => padT + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
    const colour = (v: number) => (v >= 0 ? 'var(--color-win)' : 'var(--color-loss)');

    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.cumulativeR)}`).join(' ');
    const zeroY = y(0);
    const area = `${line} L${x(points.length - 1)},${zeroY} L${x(0)},${zeroY} Z`;

    // The same curve is painted twice, each copy clipped to its side of zero.
    const sides = [
      { key: 'above', top: 0, h: zeroY, stroke: 'var(--color-win)' },
      { key: 'below', top: zeroY, h: height - zeroY, stroke: 'var(--color-loss)' },
    ];

    // A selection can outlive its data when the period changes.
    const active = hover != null && hover < points.length ? hover : null;
    const marked = active ?? points.length - 1;

    // Ticks are spaced by available width, so a phone gets fewer labels than a
    // desktop rather than a row of overlapping dates.
    const xTicks = tickIndexes(points.length, Math.max(2, Math.floor(innerW / 95))).map((i) => ({
      p: points[i],
      i,
    }));

    const track = (e: React.PointerEvent<SVGSVGElement>) => {
      const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
      const i = Math.round(((px - padL) / Math.max(1, innerW)) * (points.length - 1));
      setHover(Math.max(0, Math.min(points.length - 1, i)));
    };

    body = (
      <>
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={t('Cumulative R equity curve', '累计 R 资金曲线')}
          style={{ touchAction: 'pan-y' }}
          onPointerMove={track}
          onPointerDown={track}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            {sides.map((s) => (
              <clipPath key={s.key} id={`${id}-${s.key}`}>
                <rect x={0} y={s.top} width={width} height={Math.max(0, s.h)} />
              </clipPath>
            ))}
          </defs>

          {niceTicks(yMin, yMax).map((v) => (
            <g key={v}>
              <line
                x1={padL}
                x2={padL + innerW}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--color-line-soft)"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y(v)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill="var(--color-ink-3)"
                className="num"
              >
                {v > 0 ? `+${v}` : v}
              </text>
            </g>
          ))}

          <line
            x1={padL}
            x2={padL + innerW}
            y1={zeroY}
            y2={zeroY}
            stroke="var(--color-ink-3)"
            strokeWidth="1"
          />

          {sides.map((s) => (
            <g key={s.key} clipPath={`url(#${id}-${s.key})`}>
              <path d={area} fill={s.stroke} opacity="0.12" />
              <path
                d={line}
                fill="none"
                stroke={s.stroke}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
          ))}

          {active != null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={padT}
              y2={padT + innerH}
              stroke="var(--color-ink-3)"
              strokeWidth="1"
            />
          )}
          <circle
            cx={x(marked)}
            cy={y(points[marked].cumulativeR)}
            r="4.5"
            fill={colour(points[marked].cumulativeR)}
            stroke="var(--color-surface)"
            strokeWidth="2"
          />

          {xTicks.map(({ p, i }) => (
            <text
              key={p.key}
              x={x(i)}
              y={height - 7}
              textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
              fontSize="11"
              fill="var(--color-ink-3)"
              className="num"
            >
              {p.label}
            </text>
          ))}
        </svg>

        {active != null && (
          <div
            className="pointer-events-none absolute top-0 whitespace-nowrap rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink-2 shadow-lg"
            style={
              x(active) > width / 2
                ? { right: width - x(active) + 12 }
                : { left: x(active) + 12 }
            }
          >
            <p>{points[active].label}</p>
            <p className="num text-sm font-semibold text-ink">
              {signed(points[active].cumulativeR)}
            </p>
            <p className="num">
              {t(
                `${signed(points[active].periodR)} · ${points[active].trades} trade${points[active].trades === 1 ? '' : 's'}`,
                `本期 ${signed(points[active].periodR)} · ${points[active].trades} 笔`,
              )}
            </p>
          </div>
        )}
      </>
    );
  }

  return (
    <div ref={ref} style={{ height }} className="relative w-full">
      {body}
    </div>
  );
}

function signed(r: number): string {
  return `${r > 0 ? '+' : ''}${r.toFixed(2)}R`;
}

/** R gained or lost per bucket, as up/down bars. */
export function PeriodBars({ points, height = 150 }: { points: EquityPoint[]; height?: number }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const { t } = useI18n();

  const padL = 42;
  const padR = 12;
  const padT = 10;
  const padB = 24;
  const innerW = Math.max(0, width - padL - padR);
  const innerH = height - padT - padB;

  let body: React.ReactNode = null;

  if (width > 0 && points.length > 0) {
    const values = points.map((p) => p.periodR);
    const maxAbs = Math.max(1e-6, ...values.map(Math.abs));
    const yMin = -maxAbs * 1.1;
    const yMax = maxAbs * 1.1;

    const slot = innerW / points.length;
    const barW = Math.max(3, Math.min(28, slot * 0.6));
    const y = (v: number) => padT + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
    const zeroY = y(0);

    const labelled = new Set(tickIndexes(points.length, Math.max(2, Math.floor(innerW / 95))));

    body = (
      <svg width={width} height={height} role="img" aria-label={t('R per period', '每期 R')}>
        {[yMax, 0, yMin].map((t, i) => (
          <text
            key={i}
            x={padL - 8}
            y={y(t)}
            textAnchor="end"
            dominantBaseline="middle"
            fontSize="11"
            fill="var(--color-ink-3)"
            className="num"
          >
            {t > 0 ? `+${t.toFixed(1)}` : t.toFixed(1)}
          </text>
        ))}

        <line
          x1={padL}
          x2={padL + innerW}
          y1={zeroY}
          y2={zeroY}
          stroke="var(--color-line)"
          strokeWidth="1"
        />

        {points.map((p, i) => {
          const cx = padL + slot * i + slot / 2;
          const yv = y(p.periodR);
          const top = Math.min(yv, zeroY);
          const h = Math.max(1, Math.abs(yv - zeroY));
          return (
            <rect
              key={p.key}
              x={cx - barW / 2}
              y={top}
              width={barW}
              height={h}
              rx="2"
              fill={p.periodR >= 0 ? 'var(--color-win)' : 'var(--color-loss)'}
              opacity="0.85"
            >
              <title>
                {`${p.label}: ${p.periodR >= 0 ? '+' : ''}${p.periodR.toFixed(2)}R · ${t(
                  `${p.trades} trade${p.trades === 1 ? '' : 's'}`,
                  `${p.trades} 笔`,
                )}`}
              </title>
            </rect>
          );
        })}

        {points.map((p, i) =>
          labelled.has(i) ? (
            <text
              key={`l-${p.key}`}
              x={padL + slot * i + slot / 2}
              y={height - 7}
              textAnchor="middle"
              fontSize="11"
              fill="var(--color-ink-3)"
            >
              {p.label}
            </text>
          ) : null,
        )}
      </svg>
    );
  }

  return (
    <div ref={ref} style={{ height }} className="w-full">
      {body}
    </div>
  );
}

/** Inline bar used inside breakdown tables to compare net R at a glance. */
export function MiniBar({ value, max }: { value: number; max: number }) {
  const scale = max > 0 ? Math.min(1, Math.abs(value) / max) : 0;
  const positive = value >= 0;
  return (
    <div className="flex h-1.5 w-full items-center overflow-hidden rounded-full bg-surface-2">
      <div className="flex h-full w-1/2 justify-end">
        {!positive && (
          <div
            className="h-full rounded-l-full bg-loss"
            style={{ width: `${scale * 100}%` }}
          />
        )}
      </div>
      <div className="flex h-full w-1/2">
        {positive && (
          <div
            className="h-full rounded-r-full bg-win"
            style={{ width: `${scale * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}
