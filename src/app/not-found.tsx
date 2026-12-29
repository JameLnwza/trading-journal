import Link from 'next/link';
import { cookies } from 'next/headers';
import { LANG_COOKIE, parseLang, pick } from '@/lib/i18n';

export default async function NotFound() {
  const lang = parseLang((await cookies()).get(LANG_COOKIE)?.value);
  const t = (en: string, zh: string) => pick(lang, en, zh);

  return (
    <main className="px-4">
      <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-2 px-6 py-12 text-center">
        <p className="text-sm font-medium text-ink-2">{t('Page not found', '找不到页面')}</p>
        <p className="text-sm text-ink-3">
          {t(
            'The link may be wrong, or what it pointed to was deleted.',
            '链接可能有误,或者指向的内容已被删除。',
          )}
        </p>
        <div className="mt-3 flex gap-2">
          <Link href="/" className="btn btn-primary">
            {t('Dashboard', '总览')}
          </Link>
          <Link href="/trades" className="btn btn-ghost">
            {t('Trades', '交易')}
          </Link>
        </div>
      </div>
    </main>
  );
}
