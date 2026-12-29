import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { cookies } from 'next/headers';
import { LangProvider } from '@/components/LangProvider';
import { LANG_COOKIE, parseLang } from '@/lib/i18n';
import './globals.css';

// Latin text and figures only; Chinese falls through to the system font.
// Kept in the repo because fetching it from Google fails during Vercel builds.
const plex = localFont({
  src: [
    { path: './fonts/plex-sans-400.woff2', weight: '400' },
    { path: './fonts/plex-sans-500.woff2', weight: '500' },
    { path: './fonts/plex-sans-600.woff2', weight: '600' },
    { path: './fonts/plex-sans-700.woff2', weight: '700' },
  ],
  variable: '--font-plex',
});

export const metadata: Metadata = {
  title: {
    default: 'Jun Trading Journal',
    template: '%s · Jun Trading Journal',
  },
  description:
    'Plan, log and backtest every trade in R-multiples, with discipline tracking.',
  appleWebApp: {
    capable: true,
    title: 'Journal',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#0b0d12',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = parseLang((await cookies()).get(LANG_COOKIE)?.value);

  return (
    <html lang={lang === 'zh' ? 'zh-CN' : 'en'} className={plex.variable}>
      <body>
        <LangProvider initial={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
