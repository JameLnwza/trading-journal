'use client';

import { useEffect, useRef } from 'react';
import { useI18n } from './LangProvider';

/**
 * Blocking "unsaved changes" prompt. It can only be answered with a button:
 * Escape and clicks on the backdrop do nothing.
 */
export function UnsavedChangesDialog({
  open,
  onStay,
  onLeave,
  subject = 'trade',
}: {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
  /** What the form is editing, for the message. */
  subject?: 'trade' | 'observation';
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const stayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // React's autoFocus only fires on mount, and this mounts hidden — so
      // showModal() would focus the first button, "Leave page". Enter must stay.
      stayRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="unsaved-changes-title"
      // Escape must not dismiss it — the owner picks a button.
      onCancel={(e) => e.preventDefault()}
      // Some browsers still force-close on a repeated Escape; treat that as staying.
      onClose={() => {
        if (open) onStay();
      }}
      className="fixed inset-0 m-auto h-fit w-[calc(100%-2rem)] max-w-sm rounded-xl border border-line bg-surface p-5 text-ink shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <h2 id="unsaved-changes-title" className="text-base font-semibold tracking-tight">
        {t('Unsaved changes', '有未保存的修改')}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-3">
        {subject === 'trade'
          ? t(
              "This trade hasn't been saved. If you leave, what you've entered is kept as a draft in this browser and offered back the next time you open the form.",
              '这笔交易还没保存。离开的话,已填写的内容会作为草稿保存在这个浏览器里,下次打开表单时可以恢复。',
            )
          : t(
              "This observation hasn't been saved. If you leave, what you've entered is kept as a draft in this browser and offered back the next time you open the form.",
              '这条观察还没保存。离开的话,已填写的内容会作为草稿保存在这个浏览器里,下次打开表单时可以恢复。',
            )}
      </p>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onLeave} className="btn btn-ghost">
          {t('Leave page', '离开页面')}
        </button>
        <button ref={stayRef} type="button" onClick={onStay} className="btn btn-primary">
          {t('Keep editing', '继续编辑')}
        </button>
      </div>
    </dialog>
  );
}
