// UI language. Labels live next to the code that shows them as an English /
// Chinese pair — `t('Net R', '净 R')` — rather than in a key table, so a label
// is never more than one glance away from where it renders. Free-text notes and
// input placeholders are Chinese in both modes; only the chrome switches.

export type Lang = 'en' | 'zh';

/** Read by the root layout so the first paint is already in the right language. */
export const LANG_COOKIE = 'journal_lang';

export function parseLang(value: string | null | undefined): Lang {
  return value === 'zh' ? 'zh' : 'en';
}

export function pick(lang: Lang, en: string, zh: string): string {
  return lang === 'zh' ? zh : en;
}

/** An option list entry that carries both languages. */
export interface Bilingual<T extends string> {
  value: T;
  label: string;
  zh: string;
}

/** Resolve a bilingual option list to plain `{ value, label }` for one language. */
export function localize<T extends string>(
  options: Bilingual<T>[],
  lang: Lang,
): { value: T; label: string }[] {
  return options.map((o) => ({ value: o.value, label: lang === 'zh' ? o.zh : o.label }));
}

/** The label for one value of a bilingual option list, or the raw value. */
export function labelOf<T extends string>(
  options: Bilingual<T>[],
  value: T | null | undefined,
  lang: Lang,
): string {
  if (value == null) return '';
  const o = options.find((x) => x.value === value);
  if (!o) return value;
  return lang === 'zh' ? o.zh : o.label;
}

/** English plural for a count: plural(3, 'trade') → "3 trades". */
export function plural(n: number, noun: string, many = `${noun}s`): string {
  return `${n} ${n === 1 ? noun : many}`;
}
