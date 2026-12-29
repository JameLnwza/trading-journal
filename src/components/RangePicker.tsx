'use client';

import { RANGE_KEYS, rangeLabel, type RangeKey } from '@/lib/dates';
import { useI18n } from './LangProvider';

export function RangePicker({
  value,
  onChange,
}: {
  value: RangeKey;
  onChange: (k: RangeKey) => void;
}) {
  const { lang } = useI18n();
  return (
    <div className="scroll-x -mx-4 px-4 [scrollbar-width:none]">
      <div className="segments">
        {RANGE_KEYS.map((k) => {
          const on = k === value;
          return (
            <button
              key={k}
              type="button"
              className="segment"
              data-on={on}
              aria-pressed={on}
              onClick={() => onChange(k)}
            >
              {rangeLabel(k, lang)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
