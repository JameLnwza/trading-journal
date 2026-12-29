'use client';

import { fmtR } from '@/lib/metrics';
import { useI18n } from './LangProvider';

// ---------------------------------------------------------------------------
// Colour helpers
// ---------------------------------------------------------------------------

export function toneFor(value: number | null | undefined): 'win' | 'loss' | 'flat' {
  if (value == null || !Number.isFinite(value) || Math.abs(value) < 1e-9) return 'flat';
  return value > 0 ? 'win' : 'loss';
}

export function toneClass(value: number | null | undefined): string {
  const t = toneFor(value);
  return t === 'win' ? 'text-win' : t === 'loss' ? 'text-loss' : 'text-ink-3';
}

// ---------------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------------

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-sm text-ink-3">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" />
      {label ?? t('Loading…', '加载中…')}
    </div>
  );
}

/**
 * Supabase rejects with a plain `PostgrestError` object rather than an `Error`,
 * so an `instanceof Error` check alone would swallow every database message and
 * leave you staring at "Something went wrong" with no idea which policy or
 * constraint tripped. Read the useful fields off whatever shape arrives.
 */
function describe(error: unknown, fallback: string): string {
  if (error == null) return fallback;
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;

  if (typeof error === 'object') {
    const e = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const parts = [e.message, e.details, e.hint]
      .filter((p): p is string => typeof p === 'string' && p.trim() !== '')
      .filter((p, i, all) => all.indexOf(p) === i);

    if (parts.length > 0) {
      const code = typeof e.code === 'string' ? ` (${e.code})` : '';
      return parts.join(' — ') + code;
    }
  }

  return fallback;
}

export function ErrorBox({ error }: { error: unknown }) {
  const { t } = useI18n();
  return (
    <div className="rounded-lg border border-loss bg-loss-soft px-3.5 py-2.5 text-sm text-loss">
      {describe(error, t('Something went wrong.', '出错了。'))}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
      <p className="text-sm font-medium text-ink-2">{title}</p>
      {hint && <p className="max-w-sm text-sm text-ink-3">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stat display
// ---------------------------------------------------------------------------

export function StatCard({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'neutral' | 'win' | 'loss' | 'accent';
}) {
  const valueClass =
    tone === 'win'
      ? 'text-win'
      : tone === 'loss'
        ? 'text-loss'
        : tone === 'accent'
          ? 'text-accent'
          : 'text-ink';

  return (
    <div className="card px-3.5 py-3">
      <p className="section-title">{label}</p>
      <p className={`num mt-1.5 text-xl font-semibold tracking-tight ${valueClass}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-3">{sub}</p>}
    </div>
  );
}

/** A compact +R / -R badge. */
export function RBadge({ r, digits = 2 }: { r: number | null | undefined; digits?: number }) {
  const tone = toneFor(r);
  const cls =
    tone === 'win'
      ? 'bg-win-soft text-win'
      : tone === 'loss'
        ? 'bg-loss-soft text-loss'
        : 'bg-surface-2 text-ink-3';
  return (
    <span className={`num inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${cls}`}>
      {fmtR(r, digits)}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <span className="label">{label}</span>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-3">{hint}</p>}
    </div>
  );
}

export interface Option<T extends string> {
  value: T;
  label: string;
  tone?: 'win' | 'loss' | 'warn';
}

/** Single-select pill row. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  allowClear = false,
}: {
  options: Option<T>[];
  value: T | null;
  onChange: (v: T | null) => void;
  allowClear?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            className="chip"
            data-on={on}
            data-tone={o.tone}
            aria-pressed={on}
            onClick={() => onChange(on && allowClear ? null : o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Yes / No toggle where "No" is the alarming answer. */
export function YesNo({
  value,
  onChange,
  yesLabel,
  noLabel,
  invert = false,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  yesLabel?: string;
  noLabel?: string;
  /** When true, "No" is highlighted in red rather than "Yes" in green. */
  invert?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="flex gap-1.5">
      <button
        type="button"
        className="chip"
        data-on={value}
        data-tone={invert ? undefined : 'win'}
        aria-pressed={value}
        onClick={() => onChange(true)}
      >
        {yesLabel ?? t('Yes', '是')}
      </button>
      <button
        type="button"
        className="chip"
        data-on={!value}
        data-tone="loss"
        aria-pressed={!value}
        onClick={() => onChange(false)}
      >
        {noLabel ?? t('No', '否')}
      </button>
    </div>
  );
}

/** 1-5 scale used for mood, energy and confidence. */
export function Scale({
  value,
  onChange,
  lowLabel,
  highLabel,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  lowLabel?: string;
  highLabel?: string;
}) {
  return (
    <div>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const on = value === n;
          return (
            <button
              key={n}
              type="button"
              className="chip num w-10 justify-center"
              data-on={on}
              aria-pressed={on}
              onClick={() => onChange(on ? null : n)}
            >
              {n}
            </button>
          );
        })}
      </div>
      {(lowLabel || highLabel) && (
        <div className="mt-1 flex justify-between text-xs text-ink-3">
          <span>{lowLabel}</span>
          <span>{highLabel}</span>
        </div>
      )}
    </div>
  );
}

/** Card section with a title band. */
export function Panel({
  title,
  desc,
  children,
  right,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-start gap-3 px-4 pt-4 md:px-5">
        <div className="min-w-0">
          <h2 className="text-[0.9375rem] font-semibold">{title}</h2>
          {desc && <p className="mt-0.5 text-xs leading-relaxed text-ink-3">{desc}</p>}
        </div>
        {right && <div className="ml-auto shrink-0">{right}</div>}
      </div>
      <div className="px-4 pb-4 pt-3.5 md:px-5 md:pb-5">{children}</div>
    </section>
  );
}
