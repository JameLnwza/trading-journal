'use client';

// Unsaved form work is mirrored to localStorage, so a closed tab, a crash or a
// failed save never costs a long note. Drafts live only in this browser.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

const PREFIX = 'journal.draft.';

export interface Draft<T> {
  savedAt: string;
  data: T;
}

export function readDraft<T>(key: string): Draft<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Draft<T> | null;
    return parsed && typeof parsed.savedAt === 'string' && parsed.data != null ? parsed : null;
  } catch {
    return null;
  }
}

export function writeDraft<T>(key: string, data: T): void {
  try {
    const draft: Draft<T> = { savedAt: new Date().toISOString(), data };
    localStorage.setItem(PREFIX + key, JSON.stringify(draft));
  } catch {
    // Private mode or storage full — the leave-page warning still applies.
  }
}

export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Ignore.
  }
}

/**
 * While `dirty`, guards against leaving the page:
 * - an in-app link click is held back and reported as `leaveTo`, for the page
 *   to show a dialog; `leave()` runs `onLeave` and follows the link, `stay()`
 *   drops it.
 * - closing or reloading the tab gets the browser's own prompt — browsers
 *   don't allow a custom dialog there.
 * The browser back button inside the app can't be intercepted reliably — the
 * saved draft covers that case.
 */
export function useUnsavedChangesGuard(dirty: boolean, onLeave?: () => void) {
  const router = useRouter();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const onLeaveRef = useRef(onLeave);

  useEffect(() => {
    onLeaveRef.current = onLeave;
  });

  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    // Capture phase, so this runs before Next's <Link> handler sees the click.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // opens a new tab
      const link = (e.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return;

      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(url.pathname + url.search + url.hash);
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  const stay = useCallback(() => setLeaveTo(null), []);

  const leave = useCallback(() => {
    if (!leaveTo) return;
    onLeaveRef.current?.();
    setLeaveTo(null);
    router.push(leaveTo);
  }, [leaveTo, router]);

  return { leaveTo, stay, leave };
}
