'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteScreenshot,
  loadScreenshots,
  signedUrl,
  uploadScreenshot,
} from '@/lib/data';
import type { Screenshot } from '@/lib/types';
import { useI18n } from './LangProvider';
import { Lightbox } from './Lightbox';
import { ErrorBox } from './ui';

const MAX_BYTES = 10 * 1024 * 1024;

function isImage(file: File) {
  return file.type.startsWith('image/');
}

/**
 * Chart screenshots, for a trade or an observation.
 *
 * Two modes:
 *  - `tradeId` / `observationId` set: files upload immediately and render from
 *    signed URLs.
 *  - neither set (a record that has not been saved yet): files are held in
 *    memory and handed back through `onPendingChange` so the parent can upload
 *    them once the row exists.
 *
 * Accepts drops, file picks, the phone camera, and a clipboard paste — pasting
 * is how a screenshot usually arrives while you are still looking at the chart.
 *
 * Clicking any thumbnail opens a full-page viewer: ← / → walk the set, Esc (or a
 * click outside / the × button) closes it. That is the view used while
 * backtesting.
 */
export function ScreenshotUploader({
  tradeId = null,
  observationId = null,
  pending,
  onPendingChange,
}: {
  tradeId?: string | null;
  observationId?: string | null;
  pending: File[];
  onPendingChange: (files: File[]) => void;
}) {
  const { t } = useI18n();
  const parentId = tradeId ?? observationId;
  const [saved, setSaved] = useState<Screenshot[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [dragging, setDragging] = useState(false);
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Load already-attached screenshots.
  useEffect(() => {
    if (!parentId) return;
    let cancelled = false;
    loadScreenshots(parentId, tradeId ? 'trade_id' : 'observation_id')
      .then(async (shots) => {
        if (cancelled) return;
        setSaved(shots);
        const entries = await Promise.all(
          shots.map(async (s) => [s.id, (await signedUrl(s.storage_path)) ?? ''] as const),
        );
        if (!cancelled) setUrls(Object.fromEntries(entries));
      })
      .catch((e) => !cancelled && setError(e));
    return () => {
      cancelled = true;
    };
  }, [parentId, tradeId]);

  // Object URLs for the not-yet-uploaded files, shared by the thumbnails and
  // the viewer so each file is only decoded once.
  const [pendingUrls, setPendingUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = pending.map((f) => URL.createObjectURL(f));
    setPendingUrls(made);
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, [pending]);

  const addFiles = useCallback(
    async (files: File[]) => {
      const images = files.filter(isImage);
      const tooBig = images.find((f) => f.size > MAX_BYTES);
      if (tooBig) {
        setError(new Error(t(`"${tooBig.name}" is over the 10 MB limit.`, `「${tooBig.name}」超过 10 MB 上限。`)));
        return;
      }
      if (images.length === 0) return;
      setError(null);

      if (!parentId) {
        onPendingChange([...pending, ...images]);
        return;
      }

      setBusy(true);
      try {
        for (const file of images) {
          const shot = await uploadScreenshot(
            file,
            tradeId ? { tradeId } : { observationId: parentId },
          );
          const url = await signedUrl(shot.storage_path);
          setSaved((prev) => [...prev, shot]);
          setUrls((prev) => ({ ...prev, [shot.id]: url ?? '' }));
        }
      } catch (e) {
        setError(e);
      } finally {
        setBusy(false);
      }
    },
    [tradeId, parentId, pending, onPendingChange, t],
  );

  // Paste anywhere on the page while this form is open.
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.files ?? []).filter(isImage);
      if (files.length > 0) {
        e.preventDefault();
        void addFiles(files);
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  async function removeSaved(shot: Screenshot) {
    setBusy(true);
    try {
      await deleteScreenshot(shot);
      setSaved((prev) => prev.filter((s) => s.id !== shot.id));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  // One flat, ordered list backing the viewer: saved first, then pending.
  const viewerItems = useMemo(
    () => [
      ...saved.map((s) => ({ src: urls[s.id] ?? '', alt: s.caption ?? 'Chart screenshot' })),
      ...pending.map((f, i) => ({ src: pendingUrls[i] ?? '', alt: f.name })),
    ],
    [saved, urls, pending, pendingUrls],
  );

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void addFiles(Array.from(e.dataTransfer.files));
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
          dragging ? 'border-accent bg-accent-soft' : 'border-line hover:border-ink-3'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-6 w-6 text-ink-3"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <circle cx="8.5" cy="10" r="1.5" />
          <path d="m21 16-5-5-6 6-2-2-5 4" />
        </svg>
        <p className="text-sm font-medium text-ink-2">
          {busy ? t('Uploading…', '上传中…') : t('Add chart screenshots', '添加图表截图')}
        </p>
        <p className="text-xs text-ink-3">
          {t('Tap to pick, drag & drop, or paste with Ctrl+V', '点击选择、拖放,或用 Ctrl+V 粘贴')}
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void addFiles(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />

      {error != null && <ErrorBox error={error} />}

      {(saved.length > 0 || pending.length > 0) && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {saved.map((shot, i) => (
            <figure key={shot.id} className="group relative overflow-hidden rounded-lg border border-line">
              {urls[shot.id] ? (
                <button
                  type="button"
                  onClick={() => setViewerAt(i)}
                  className="block w-full cursor-zoom-in"
                  aria-label={t('Open screenshot', '查看截图')}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={urls[shot.id]}
                    alt={shot.caption ?? 'Chart screenshot'}
                    className="aspect-video w-full object-cover"
                  />
                </button>
              ) : (
                <div className="aspect-video w-full bg-surface-2" />
              )}
              <button
                type="button"
                onClick={() => void removeSaved(shot)}
                aria-label={t('Remove screenshot', '删除截图')}
                className="absolute right-1.5 top-1.5 rounded-md bg-canvas/85 px-1.5 py-0.5 text-xs font-semibold text-loss opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
              >
                {t('Remove', '删除')}
              </button>
            </figure>
          ))}

          {pending.map((file, i) => (
            <PendingThumb
              key={`${file.name}-${i}`}
              url={pendingUrls[i]}
              name={file.name}
              onOpen={() => setViewerAt(saved.length + i)}
              onRemove={() => onPendingChange(pending.filter((_, j) => j !== i))}
            />
          ))}
        </div>
      )}

      {!parentId && pending.length > 0 && (
        <p className="text-xs text-ink-3">
          {t(
            `${pending.length} image${pending.length === 1 ? '' : 's'} will upload when you save.`,
            `${pending.length} 张图片会在保存时上传。`,
          )}
        </p>
      )}

      {viewerAt != null && viewerItems[viewerAt]?.src && (
        <Lightbox
          items={viewerItems}
          index={viewerAt}
          onIndex={setViewerAt}
          onClose={() => setViewerAt(null)}
        />
      )}
    </div>
  );
}

function PendingThumb({
  url,
  name,
  onOpen,
  onRemove,
}: {
  url: string | undefined;
  name: string;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  return (
    <figure className="group relative overflow-hidden rounded-lg border border-dashed border-line">
      {url && (
        <button
          type="button"
          onClick={onOpen}
          className="block w-full cursor-zoom-in"
          aria-label={t('Open screenshot', '查看截图')}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={name} className="aspect-video w-full object-cover opacity-80" />
        </button>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('Remove pending screenshot', '移除待上传截图')}
        className="absolute right-1.5 top-1.5 rounded-md bg-canvas/85 px-1.5 py-0.5 text-xs font-semibold text-loss opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
      >
        {t('Remove', '删除')}
      </button>
    </figure>
  );
}

