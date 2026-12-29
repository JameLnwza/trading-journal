'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { LANG_COOKIE, pick, type Lang } from '@/lib/i18n';

interface LangContext {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** `t('English', '中文')` — the string for the current language. */
  t: (en: string, zh: string) => string;
}

const Ctx = createContext<LangContext>({
  lang: 'en',
  setLang: () => {},
  t: (en) => en,
});

/**
 * The choice is kept in a cookie rather than localStorage so the server can
 * render the first paint in the right language — no flash of English.
 */
export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
  }, []);

  const value = useMemo<LangContext>(
    () => ({ lang, setLang, t: (en, zh) => pick(lang, en, zh) }),
    [lang, setLang],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): LangContext {
  return useContext(Ctx);
}

/** A compact EN / 中 switch. */
export function LangToggle({ className = '' }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
      aria-label={lang === 'zh' ? 'Switch to English' : '切换到中文'}
      title={lang === 'zh' ? 'Switch to English' : '切换到中文'}
      className={className}
    >
      {lang === 'zh' ? 'EN' : '中'}
    </button>
  );
}
