'use client';

import Link from 'next/link';
import { useI18n } from './LangProvider';

/**
 * The List / Calendar toggle shared by /trades and /calendar. Rendered as two
 * links rather than a stateful control so each view stays a real, bookmarkable
 * page.
 */
export function ViewSwitch({ current }: { current: 'list' | 'calendar' }) {
  const { t } = useI18n();
  return (
    <div className="segments">
      <Tab href="/trades" active={current === 'list'}>
        {t('List', '列表')}
      </Tab>
      <Tab href="/calendar" active={current === 'calendar'}>
        {t('Calendar', '日历')}
      </Tab>
    </div>
  );
}

function Tab({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      data-on={active}
      className="segment"
    >
      {children}
    </Link>
  );
}
