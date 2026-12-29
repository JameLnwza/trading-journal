'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LangToggle, useI18n } from './LangProvider';
import { SignOutButton } from './SignOutButton';

const ICONS: Record<string, React.ReactNode> = {
  home: (
    <path d="M3 10.5 12 3l9 7.5M5.5 9.5V20h13V9.5" />
  ),
  list: (
    <>
      <path d="M8 6h12M8 12h12M8 18h12" />
      <circle cx="4" cy="6" r="1" />
      <circle cx="4" cy="12" r="1" />
      <circle cx="4" cy="18" r="1" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  plan: (
    <>
      <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
      <path d="M3.5 9.5h17M8 3v3M16 3v3M7.5 14h4" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <path d="M8 16v-5M12.5 16V7M17 16v-8" />
    </>
  ),
  review: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5" />
    </>
  ),
  cal: (
    <>
      <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
      <path d="M3.5 9.5h17M8 3v3M16 3v3" />
      <rect x="6.75" y="12.5" width="3.5" height="3.5" rx="0.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.75" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v2.2M12 19.3v2.2M21.5 12h-2.2M4.7 12H2.5M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6M18.7 18.7l-1.6-1.6M6.9 6.9 5.3 5.3" />
    </>
  ),
};

function Icon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

interface NavLink {
  href: string;
  label: string;
  zh: string;
  icon: string;
  exact: boolean;
  primary?: boolean;
  /** Kept out of the 5-slot mobile bar; on mobile it's an icon in the top bar instead. */
  mobileTopIcon?: boolean;
}

const LINKS: NavLink[] = [
  { href: '/', label: 'Dashboard', zh: '总览', icon: 'home', exact: true },
  { href: '/trades', label: 'Trades', zh: '交易', icon: 'list', exact: false },
  {
    href: '/calendar',
    label: 'Calendar',
    zh: '日历',
    icon: 'cal',
    exact: false,
    mobileTopIcon: true,
  },
  { href: '/trades/new', label: 'Journal', zh: '记一笔', icon: 'plus', exact: true, primary: true },
  { href: '/plans', label: 'Plan', zh: '计划', icon: 'plan', exact: false },
  { href: '/analytics', label: 'Analytics', zh: '分析', icon: 'chart', exact: false },
  {
    href: '/observations',
    label: 'Observations',
    zh: '现象',
    icon: 'eye',
    exact: false,
    mobileTopIcon: true,
  },
  { href: '/review', label: 'Review', zh: '复盘', icon: 'review', exact: false, mobileTopIcon: true },
];

function isActive(pathname: string, href: string, exact: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(href + '/');
}

export function TopNav({ email }: { email: string | null }) {
  const pathname = usePathname();
  const { lang, t } = useI18n();
  const name = (l: NavLink) => (lang === 'zh' ? l.zh : l.label);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4">
        <Link href="/" className="mr-3 flex items-center gap-1.5 shrink-0">
          <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
            <rect x="4" y="7" width="4.5" height="10" rx="1" fill="var(--color-loss)" />
            <rect x="9.75" y="10" width="4.5" height="10" rx="1" fill="var(--color-win)" />
            <rect x="15.5" y="4" width="4.5" height="11" rx="1" fill="var(--color-accent)" />
          </svg>
          <span className="num text-2xl font-bold leading-none tracking-tight">R</span>
        </Link>

        <nav className="hidden min-w-0 items-center gap-0.5 overflow-x-auto md:flex">
          {LINKS.filter((l) => !l.primary).map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(pathname, l.href, l.exact) ? 'page' : undefined}
              className={`rounded-lg shrink-0 px-2 py-1.5 text-sm font-medium transition-colors lg:px-3 ${
                isActive(pathname, l.href, l.exact)
                  ? 'bg-surface-2 text-ink'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              {name(l)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/trades/new"
            aria-label={t('Journal', '记一笔')}
            className="btn btn-primary hidden md:inline-flex"
          >
            <Icon name="plus" className="h-4 w-4" />
            <span className="hidden lg:inline">{t('Journal', '记一笔')}</span>
          </Link>
          {LINKS.filter((l) => l.mobileTopIcon).map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-label={name(l)}
              aria-current={isActive(pathname, l.href, l.exact) ? 'page' : undefined}
              className={`rounded-lg p-2 transition-colors md:hidden ${
                isActive(pathname, l.href, l.exact)
                  ? 'bg-surface-2 text-ink'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              <Icon name={l.icon} />
            </Link>
          ))}
          <LangToggle className="grid h-9 min-w-9 place-items-center rounded-lg px-1.5 text-sm font-semibold text-ink-2 transition-colors hover:text-ink" />
          <Link
            href="/settings"
            aria-label={t('Settings', '设置')}
            className={`rounded-lg p-2 transition-colors ${
              pathname.startsWith('/settings')
                ? 'bg-surface-2 text-ink'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            <Icon name="gear" />
          </Link>
          <SignOutButton
            title={email ?? undefined}
            className="hidden rounded-lg px-2.5 py-1.5 text-sm text-ink-3 transition-colors hover:text-ink lg:block"
          />
        </div>
      </div>
    </header>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const { lang } = useI18n();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 backdrop-blur md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid grid-cols-5">
        {LINKS.filter((l) => !l.mobileTopIcon).map((l) => {
          const active = isActive(pathname, l.href, l.exact);
          if (l.primary) {
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-label={lang === 'zh' ? l.zh : l.label}
                className="flex items-center justify-center py-2"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-on-accent">
                  <Icon name={l.icon} className="h-5 w-5" />
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[0.625rem] font-medium transition-colors ${
                active ? 'text-accent' : 'text-ink-3'
              }`}
            >
              <Icon name={l.icon} />
              {lang === 'zh' ? l.zh : l.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
