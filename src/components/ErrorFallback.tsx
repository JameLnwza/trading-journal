'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useI18n } from './LangProvider';

/** Shared body for the error.tsx boundaries: say what broke, offer a way out. */
export function ErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="text-sm font-medium text-ink-2">{t('This page hit an error', '页面出错了')}</p>
      <p className="text-sm text-ink-3">
        {t(
          'Anything already saved is safe. Unsaved trade edits are kept as a draft in this browser.',
          '已保存的内容不受影响。未保存的交易修改已作为草稿保存在这个浏览器里。',
        )}
      </p>
      {error.message && (
        <p className="mt-1 max-w-full break-words rounded bg-surface-2 px-2 py-1 font-mono text-xs text-ink-3">
          {error.message}
        </p>
      )}
      {error.digest && (
        <p className="text-xs text-ink-3">
          {t('Ref', '编号')} {error.digest}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={reset} className="btn btn-primary">
          {t('Try again', '重试')}
        </button>
        <Link href="/" className="btn btn-ghost">
          {t('Dashboard', '总览')}
        </Link>
      </div>
    </div>
  );
}
