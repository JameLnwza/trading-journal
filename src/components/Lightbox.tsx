'use client';

import { useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from './LangProvider';

/**
 * Full-page image viewer. ← / → step through `items` (wrapping), Esc / a click
 * on the backdrop / the × button close it. Rendered into <body> so the fixed
 * overlay is never clipped by a positioned ancestor.
 */
export function Lightbox({
  items,
  index,
  onIndex,
  onClose,
}: {
  items: { src: string; alt: string }[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const count = items.length;
  const go = useCallback(
    (delta: number) => onIndex((index + delta + count) % count),
    [index, count, onIndex],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(1);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  // Hold the page still behind the overlay.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const item = items[index];
  if (!item?.src) return null;

  const navBtn =
    'absolute top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-2xl text-white transition-colors hover:bg-white/20';

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('Screenshot viewer', '截图查看器')}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t('Close viewer', '关闭')}
        className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-xl text-white transition-colors hover:bg-white/20"
      >
        ✕
      </button>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label={t('Previous screenshot', '上一张')}
            className={`${navBtn} left-3`}
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label={t('Next screenshot', '下一张')}
            className={`${navBtn} right-3`}
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
          >
            ›
          </button>
        </>
      )}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.src}
        alt={item.alt}
        className="max-h-[92vh] max-w-[92vw] object-contain"
        onClick={(e) => e.stopPropagation()}
      />

      {count > 1 && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80">
          {index + 1} / {count}
        </div>
      )}
    </div>,
    document.body,
  );
}
