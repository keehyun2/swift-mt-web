import { useEffect, useId, useRef, useState } from 'react';
import { FileCode2, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

interface ParseModalProps {
  open: boolean;
  onClose: () => void;
  onParse: (raw: string) => Promise<void>;
}

export function ParseModal({ open, onClose, onParse }: ParseModalProps) {
  const { t } = useI18n();
  const [raw, setRaw] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textareaId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleSubmit = async () => {
    if (!raw.trim()) {
      setError(t.parseModal.emptyError);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onParse(raw);
      setRaw('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.parseModal.parseFailed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, unknown>)}
      className="m-auto w-[min(42rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/60 backdrop:backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <FileCode2 aria-hidden="true" className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h1 id={titleId} className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t.parseModal.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.parseModal.subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.parseModal.closeAria}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:outline-indigo-400"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-3 p-6">
        <label htmlFor={textareaId} className="sr-only">
          {t.parseModal.textareaLabel}
        </label>
        <textarea
          id={textareaId}
          autoFocus
          spellCheck={false}
          autoCorrect="off"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="{1:F01BANKDEFFAXXX0001000001}{2:I300CHASUS33XXXXN}{4:&#10;:15A:&#10;:20:FX123456&#10;...&#10;-}"
          className="h-64 w-full rounded-xl border border-slate-300 bg-slate-50 p-4 font-mono text-sm leading-relaxed text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-600 dark:focus-visible:outline-indigo-400"
        />

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800 dark:focus-visible:outline-indigo-400"
        >
          {t.common.cancel}
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={loading}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:focus-visible:outline-indigo-400"
        >
          {loading ? t.parseModal.parsing : t.parseModal.applyToForm}
        </button>
      </div>
    </dialog>
  );
}
