'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from './LangProvider';

/** Used in the desktop top bar and in Settings, which is where it lives on mobile. */
export function SignOutButton({ className, title }: { className?: string; title?: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={() => void signOut()}
      disabled={busy}
      title={title}
      className={className}
    >
      {busy ? t('Signing out…', '正在退出…') : t('Sign out', '退出登录')}
    </button>
  );
}
