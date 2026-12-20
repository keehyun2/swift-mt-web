import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  RefreshCw,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type {
  MxEquivalentSpec,
  SwiftMessagePayload,
  ToMxResponse,
  ValidationSummary,
} from '../../types/swift';
import { highlightFin, highlightXml } from './messageHighlight';

type OutputTab = 'fin' | 'mx' | 'json';

interface FinPreviewPanelProps {
  messageCode: string;
  fin: string;
  normalized: SwiftMessagePayload | null;
  validation: ValidationSummary | null;
  apiError: { message: string; fieldPath?: string } | null;
  loading: boolean;
  isDirty: boolean;
  autoPreview: boolean;
  onToggleAutoPreview: (next: boolean) => void;
  formId?: string;
  onGenerate: () => void;
  mxEquivalent?: MxEquivalentSpec;
  mxResult: ToMxResponse | null;
  mxLoading: boolean;
  mxError: string | null;
  onOpenCompare: () => void;
}

export function FinPreviewPanel({
  messageCode,
  fin,
  normalized,
  validation,
  apiError,
  loading,
  isDirty,
  autoPreview,
  onToggleAutoPreview,
  formId,
  onGenerate,
  mxEquivalent,
  mxResult,
  mxLoading,
  mxError,
  onOpenCompare,
}: FinPreviewPanelProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<OutputTab>('fin');

  // Fall back to FIN tab when switching to an MT without an MX equivalent (e.g. MT300/MT320)
  useEffect(() => {
    if (!mxEquivalent && tab === 'mx') {
      setTab('fin');
    }
  }, [mxEquivalent, tab]);

  const jsonString = useMemo(
    () => (normalized ? JSON.stringify(normalized, null, 2) : ''),
    [normalized],
  );
  const xmlString = mxResult?.xml ?? '';

  const activeText = tab === 'fin' ? fin : tab === 'mx' ? xmlString : jsonString;

  const handleCopy = async () => {
    if (!activeText) return;
    await navigator.clipboard.writeText(activeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!activeText) return;
    const date = new Date().toISOString().slice(0, 10);
    let mime = 'text/plain;charset=utf-8';
    let filename = `${messageCode.toLowerCase()}_${date}.mt`;
    if (tab === 'mx') {
      mime = 'application/xml;charset=utf-8';
      const prefix = (mxResult?.mx_type ?? mxEquivalent?.code ?? 'mx').replace(/\./g, '_');
      filename = `${prefix}_${date}.xml`;
    } else if (tab === 'json') {
      mime = 'application/json;charset=utf-8';
      filename = `${messageCode.toLowerCase()}_${date}.json`;
    }
    const blob = new Blob([activeText], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const jumpToField = (tag: string) => {
    const root = formId ? document.getElementById(formId) : null;
    if (!root) return;
    const target = root.querySelector<HTMLElement>(`[data-swift-tag="${CSS.escape(tag)}"]`);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const control = target.querySelector<HTMLElement>('input, select, textarea');
    if (control) control.focus({ preventScroll: true });
    target.classList.remove('swift-field-flash');
    void target.offsetWidth;
    target.classList.add('swift-field-flash');
    window.setTimeout(() => target.classList.remove('swift-field-flash'), 2000);
  };

  const tabs: OutputTab[] = mxEquivalent ? ['fin', 'mx', 'json'] : ['fin', 'json'];

  const downloadTitle =
    tab === 'fin'
      ? t.preview.downloadTitle
      : tab === 'mx'
        ? t.preview.downloadXmlTitle
        : t.preview.downloadJsonTitle;

  const generateButton = formId ? (
    <button
      type="submit"
      form={formId}
      disabled={loading}
      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:focus-visible:outline-indigo-400"
    >
      <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
      {t.preview.generate}
    </button>
  ) : (
    <button
      type="button"
      onClick={onGenerate}
      disabled={loading}
      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:focus-visible:outline-indigo-400"
    >
      <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
      {t.preview.generate}
    </button>
  );

  return (
    <div className="flex flex-col gap-4 lg:sticky lg:top-24">
      {/* Action & Preview Card */}
      <div className="@container overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-lg">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5 @[28rem]:flex-row @[28rem]:items-center @[28rem]:justify-between dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              {tab === 'mx' ? 'ISO 20022 MX Output' : 'SWIFT FIN Output'}
              {isDirty && (
                <span
                  title={t.preview.modifiedTitle}
                  className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
                >
                  {t.preview.modified}
                </span>
              )}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {tab === 'mx' && mxEquivalent
                ? `${mxResult?.mx_definition ?? mxEquivalent.message_definition} · ${mxResult?.app_hdr_definition ?? 'head.001.001.02'}`
                : t.preview.subtitle(messageCode)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {generateButton}
            <button
              type="button"
              onClick={handleCopy}
              disabled={!activeText}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:outline-indigo-400"
              title={t.preview.copyTitle}
            >
              {copied ? (
                <Check aria-hidden="true" className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy aria-hidden="true" className="h-4 w-4" />
              )}
              {copied ? t.preview.copied : t.preview.copy}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!activeText}
              aria-label={downloadTitle}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:outline-indigo-400"
              title={downloadTitle}
            >
              <Download aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
          <span role="status" aria-live="polite" className="sr-only">
            {copied
              ? tab === 'mx'
                ? t.preview.copiedXmlAnnouncement
                : t.preview.copiedAnnouncement
              : ''}
          </span>
        </div>

        {/* FIN / MX (XML) / JSON Tab Switcher + Compare Button + Auto-preview */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-5 py-2 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900"
              role="tablist"
              aria-label={t.preview.subtitle(messageCode)}
            >
              {tabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`inline-flex h-7 items-center whitespace-nowrap rounded-md px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400 ${
                    tab === id
                      ? 'bg-white text-indigo-700 shadow-xs dark:bg-indigo-600 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {id === 'fin'
                    ? t.preview.tabFin
                    : id === 'mx'
                      ? t.preview.tabMx
                      : t.preview.tabJson}
                </button>
              ))}
            </div>

            {mxEquivalent && (
              <button
                type="button"
                onClick={onOpenCompare}
                disabled={!mxResult && !mxLoading}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25 dark:focus-visible:outline-indigo-400"
              >
                <ArrowLeftRight aria-hidden="true" className="h-3.5 w-3.5" />
                {t.preview.compare}
              </button>
            )}
          </div>

          <label
            title={t.preview.autoPreviewTitle}
            className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <input
              type="checkbox"
              checked={autoPreview}
              onChange={(e) => onToggleAutoPreview(e.target.checked)}
              className="h-4 w-4 cursor-pointer rounded border-slate-300 bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-600 dark:bg-slate-800 dark:focus-visible:outline-indigo-400"
            />
            {t.preview.autoPreview}
          </label>
        </div>

        <div className="p-5">
          {tab === 'mx' && mxLoading && !xmlString ? (
            <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              {t.preview.mxLoading}
            </div>
          ) : activeText ? (
            <pre
              className={`[color-scheme:dark] max-h-[480px] overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono text-sm leading-relaxed dark:border-slate-800 dark:bg-slate-950 ${
                tab === 'mx'
                  ? 'text-slate-200 whitespace-pre'
                  : 'text-emerald-300 whitespace-pre-wrap break-all'
              }`}
            >
              {tab === 'fin'
                ? highlightFin(fin)
                : tab === 'mx'
                  ? highlightXml(xmlString)
                  : jsonString}
            </pre>
          ) : (
            <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              {tab === 'mx' ? t.preview.mxEmpty : t.preview.emptyState}
            </div>
          )}

          {/* Compact MX conversion warnings when viewing the MX tab */}
          {tab === 'mx' && mxResult && mxResult.warnings.length > 0 && (
            <details className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
              <summary className="flex cursor-pointer items-center gap-1.5 font-bold">
                <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>{t.preview.mxWarnings(mxResult.warnings.length)}</span>
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {mxResult.warnings.map((w, idx) => (
                  <li key={idx} className="break-words">
                    {w}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>

      {/* MX Conversion Error */}
      {tab === 'mx' && mxError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1">
              <div className="font-bold text-rose-900 dark:text-rose-300">
                {t.preview.mxErrorTitle}
              </div>
              <div className="break-words text-rose-800 dark:text-rose-100/90">{mxError}</div>
            </div>
          </div>
        </div>
      )}

      {/* API / Schema Deserialization Error */}
      {apiError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1">
              <div className="font-bold text-rose-900 dark:text-rose-300">
                {t.preview.inputErrorTitle}
              </div>
              {apiError.fieldPath && (
                <div className="font-mono text-xs text-rose-700 dark:text-rose-300/90">
                  {t.preview.errorPath(apiError.fieldPath)}
                </div>
              )}
              <div className="break-words text-rose-800 dark:text-rose-100/90">
                {apiError.message}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SWIFT Network Validation Result */}
      {validation && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border p-4 text-sm ${
            validation.is_valid
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-200'
              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            {validation.is_valid ? (
              <>
                <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <span>{t.preview.validationPassed}</span>
              </>
            ) : (
              <>
                <AlertTriangle aria-hidden="true" className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                <span>{t.preview.validationErrors(validation.errors.length)}</span>
              </>
            )}
          </div>

          {!validation.is_valid && (
            <ul className="mt-3 space-y-2">
              {validation.errors.map((err, idx) => (
                <li
                  key={`${err.code}-${idx}`}
                  className="rounded-lg border border-amber-200 bg-white/90 p-3 dark:border-amber-500/20 dark:bg-slate-950/60"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                      {err.code}
                    </span>
                    {err.field && (
                      <button
                        type="button"
                        onClick={() => jumpToField(err.field!)}
                        title={t.preview.jumpToField(err.field!)}
                        className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-700 transition hover:bg-indigo-100 hover:text-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-indigo-600/30 dark:hover:text-indigo-200 dark:focus-visible:outline-indigo-400"
                      >
                        :{err.field}:
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 text-slate-800 dark:text-slate-200">{err.message}</p>
                </li>
              ))}
            </ul>
          )}

          {validation.warnings.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/20 dark:bg-amber-500/10">
              <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                <span>{t.preview.warnings(validation.warnings.length)}</span>
              </div>
              <ul className="mt-1.5 space-y-1">
                {validation.warnings.map((warning, idx) => (
                  <li key={`warning-${idx}`} className="break-words text-amber-900 dark:text-amber-200/90">
                    {warning}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
