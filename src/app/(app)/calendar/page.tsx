'use client';

import { useMemo, useState } from 'react';
import { useI18n } from '@/components/LangProvider';
import { MonthCalendar, calendarGridRange, type CalUnit } from '@/components/MonthCalendar';
import { ViewSwitch } from '@/components/ViewSwitch';
import { ErrorBox } from '@/components/ui';
import { monthStart, today } from '@/lib/dates';
import { useLocalState, useTradesBetween } from '@/lib/hooks';

export default function CalendarPage() {
  // The month always opens on the current one; only the unit choice is sticky.
  const [month, setMonth] = useState(() => monthStart(today()));
  const [unit, setUnit] = useLocalState<CalUnit>('journal.cal.unit', '$');

  const { from, to } = useMemo(() => calendarGridRange(month), [month]);
  const { data: trades, loading, error } = useTradesBetween(from, to);
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">{t('Calendar', '日历')}</h1>
        <div className="ml-auto flex items-center gap-2">
          <ViewSwitch current="calendar" />
        </div>
      </header>

      {error != null && <ErrorBox error={error} />}

      <MonthCalendar
        trades={trades}
        month={month}
        onMonthChange={setMonth}
        unit={unit}
        onUnitChange={setUnit}
        loading={loading}
      />
    </div>
  );
}
