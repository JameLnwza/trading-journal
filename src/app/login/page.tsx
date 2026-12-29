'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LangToggle, useI18n } from '@/components/LangProvider';
import { createClient } from '@/lib/supabase/client';

type Mode = 'signin' | 'signup';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') || '/';
  const { t } = useI18n();

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    const supabase = createClient();

    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        setError(error.message);
        setBusy(false);
        return;
      }
      if (!data.session) {
        setNotice(
          t(
            'Check your email to confirm the account, then sign in.',
            '请到邮箱确认账号,然后再登录。',
          ),
        );
        setMode('signin');
        setBusy(false);
        return;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(error.message);
        setBusy(false);
        return;
      }
    }

    router.replace(next);
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" className="h-8 w-8" aria-hidden="true">
            <rect x="4" y="7" width="4.5" height="10" rx="1" fill="var(--color-loss)" />
            <rect x="9.75" y="10" width="4.5" height="10" rx="1" fill="var(--color-win)" />
            <rect x="15.5" y="4" width="4.5" height="11" rx="1" fill="var(--color-accent)" />
          </svg>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              {t('Trading Journal', '交易日志')}
            </h1>
            <p className="text-xs text-ink-3">
              {t('Plan. Execute. Review. Repeat.', '计划 · 执行 · 复盘 · 重复')}
            </p>
          </div>
          <LangToggle className="ml-auto rounded-lg border border-line px-2.5 py-1 text-sm font-semibold text-ink-2 transition-colors hover:text-ink" />
        </div>

        <form onSubmit={submit} className="card space-y-4 p-5">
          <div>
            <label className="label" htmlFor="email">
              {t('Email', '邮箱')}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className="field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="label" htmlFor="password">
              {t('Password', '密码')}
            </label>
            <input
              id="password"
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              required
              minLength={8}
              className="field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <p className="rounded-lg bg-loss-soft px-3 py-2 text-sm text-loss">{error}</p>
          )}
          {notice && (
            <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{notice}</p>
          )}

          <button type="submit" disabled={busy} className="btn btn-primary w-full">
            {busy
              ? t('Working…', '处理中…')
              : mode === 'signin'
                ? t('Sign in', '登录')
                : t('Create account', '创建账号')}
          </button>

          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError(null);
              setNotice(null);
            }}
            className="w-full text-center text-sm text-ink-3 transition-colors hover:text-ink"
          >
            {mode === 'signin'
              ? t('No account yet? Create one', '还没有账号?创建一个')
              : t('Already have an account? Sign in', '已有账号?登录')}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
