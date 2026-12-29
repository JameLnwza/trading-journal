import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans } from 'next/font/google';
import { cookies } from 'next/headers';
import { LangProvider } from '@/components/LangProvider';
import { LANG_COOKIE, parseLang } from '@/lib/i18n';
import './globals.css';

// Latin text and figures only; Chinese falls through to the system font.
const plex = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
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
