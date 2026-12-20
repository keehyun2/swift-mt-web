import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  Search,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { MxFieldMapping, ToMxResponse } from '../../types/swift';
import {
  highlightFin,
  highlightXml,
  scrollFinToTag,
  scrollXmlToElement,
} from './messageHighlight';

interface MtMxCompareModalProps {
  open: boolean;
  onClose: () => void;
  mxResult: ToMxResponse | null;
  finFallback: string;
}

type StatusFilter = 'all' | 'mapped' | 'derived' | 'lossy';

const STATUS_BADGE: Record<string, string> = {
  mapped:
    'bg-emerald-100 text-emerald-800 ring-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  derived:
    'bg-sky-100 text-sky-800 ring-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
  lossy:
    'bg-amber-100 text-amber-800 ring-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
};

export function MtMxCompareModal({
  open,
  onClose,
  mxResult,
  finFallback,
}: MtMxCompareModalProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const finPaneRef = useRef<HTMLPreElement>(null);
  const xmlPaneRef = useRef<HTMLPreElement>(null);
  const titleId = useId();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [copiedTarget, setCopiedTarget] = useState<'fin' | 'xml' | null>(null);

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
      return (
        e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
      );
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

  // Reset transient selection when modal closes or message changes
  useEffect(() => {
    if (!open) {
      setSelectedId(null);
      setHoveredId(null);
      setFilter('all');
      setQuery('');
    }
  }, [open, mxResult?.mt_code, mxResult?.mx_definition]);

  const mappings = mxResult?.mappings ?? [];

  const counts = useMemo(() => {
    let mapped = 0;
    let derived = 0;
    let lossy = 0;
    for (const m of mappings) {
      if (m.status === 'mapped') mapped += 1;
      else if (m.status === 'derived') derived += 1;
      else if (m.status === 'lossy') lossy += 1;
    }
    return { total: mappings.length, mapped, derived, lossy };
  }, [mappings]);

  const filteredMappings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mappings.filter((m) => {
      if (filter !== 'all' && m.status !== filter) return false;
      if (!q) return true;
      return (
        m.mt_tag.toLowerCase().includes(q) ||
        m.mt_label.toLowerCase().includes(q) ||
        m.mx_path.toLowerCase().includes(q) ||
        m.mx_element.toLowerCase().includes(q) ||
        m.mt_value.toLowerCase().includes(q) ||
        m.mx_value.toLowerCase().includes(q) ||
        (m.note?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [mappings, filter, query]);

  const activeMapping: MxFieldMapping | null = useMemo(() => {
    const id = hoveredId ?? selectedId;
    if (!id) return null;
    return mappings.find((m) => m.id === id) ?? null;
  }, [hoveredId, selectedId, mappings]);

  const finText = mxResult?.fin || finFallback;
  const xmlText = mxResult?.xml || '';

  const highlightedFin = useMemo(
    () => (finText ? highlightFin(finText, activeMapping?.mt_tag) : null),
    [finText, activeMapping?.mt_tag],
  );
  const highlightedXml = useMemo(
    () =>
      xmlText
        ? highlightXml(xmlText, activeMapping?.mx_element, activeMapping?.mx_value)
        : null,
    [xmlText, activeMapping?.mx_element, activeMapping?.mx_value],
  );

  const handleRowClick = (m: MxFieldMapping) => {
    const nextId = selectedId === m.id ? null : m.id;
    setSelectedId(nextId);
    if (nextId) {
      scrollFinToTag(finPaneRef.current, m.mt_tag);
      scrollXmlToElement(xmlPaneRef.current, m.mx_element, m.mx_value);
    }
  };

  const handleCopy = async (target: 'fin' | 'xml') => {
    const text = target === 'fin' ? finText : xmlText;
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedTarget(target);
    window.setTimeout(() => setCopiedTarget((cur) => (cur === target ? null : cur)), 1800);
  };

  const handleDownloadXml = () => {
    if (!xmlText || !mxResult) return;
    const blob = new Blob([xmlText], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${mxResult.mx_type.replace(/\./g, '_')}_${new Date().toISOString().slice(0, 10)}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusLabel = (status: string) => {
    if (status === 'mapped') return t.mxCompare.statusMapped;
    if (status === 'derived') return t.mxCompare.statusDerived;
    if (status === 'lossy') return t.mxCompare.statusLossy;
    return status;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-label={t.mxCompare.dialogAria}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, unknown>)}
      className="m-auto h-[min(90vh,58rem)] w-[min(92rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/65 backdrop:backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:backdrop:bg-black/75"
    >
      <div className="flex h-full flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200 dark:bg-indigo-600/20 dark:text-indigo-400 dark:ring-indigo-500/40">
              <ArrowLeftRight aria-hidden="true" className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 id={titleId} className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {mxResult ? `${mxResult.mt_code} ↔ ${mxResult.mx_definition}` : t.mxCompare.dialogAria}
                </h1>
                {mxResult && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                    {mxResult.app_hdr_definition}
                  </span>
                )}
              </div>
              {mxResult && (
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>
                    {t.mxCompare.total}: <strong>{counts.total}</strong>
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {t.mxCompare.statusMapped}: <strong>{counts.mapped}</strong>
                  </span>
                  {counts.derived > 0 && (
                    <span className="text-sky-700 dark:text-sky-400">
                      {t.mxCompare.statusDerived}: <strong>{counts.derived}</strong>
                    </span>
                  )}
                  {counts.lossy > 0 && (
                    <span className="text-amber-700 dark:text-amber-400">
                      {t.mxCompare.statusLossy}: <strong>{counts.lossy}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy('fin')}
              disabled={!finText}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedTarget === 'fin' ? (
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
              )}
              {copiedTarget === 'fin' ? t.preview.copied : t.mxCompare.copyFin}
            </button>
            <button
              type="button"
              onClick={() => handleCopy('xml')}
              disabled={!xmlText}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedTarget === 'xml' ? (
                <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
              )}
              {copiedTarget === 'xml' ? t.preview.copied : t.mxCompare.copyXml}
            </button>
            <button
              type="button"
              onClick={handleDownloadXml}
              disabled={!xmlText}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-40"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
              {t.mxCompare.downloadXml}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.mxCompare.closeAria}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        </div>

        {!mxResult ? (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500 dark:text-slate-400">
            {t.mxCompare.empty}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
            {/* Top Split Panes: FIN (Left) vs MX XML (Right) */}
            <div className="grid min-h-0 flex-[1.15] grid-cols-1 gap-3 lg:grid-cols-2">
              <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-800">
                <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3.5 py-2">
                  <span className="text-xs font-bold tracking-wide text-slate-200">
                    {t.mxCompare.finPaneTitle(mxResult.mt_code)}
                  </span>
                  {activeMapping && (
                    <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/40">
                      :{activeMapping.mt_tag}:
                    </span>
                  )}
                </div>
                <pre
                  ref={finPaneRef}
                  className="[color-scheme:dark] relative min-h-0 flex-1 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-emerald-300 whitespace-pre-wrap break-all"
                >
                  {highlightedFin}
                </pre>
              </section>

              <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-800">
                <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3.5 py-2">
                  <span className="text-xs font-bold tracking-wide text-slate-200">
                    {t.mxCompare.mxPaneTitle(mxResult.mx_definition)}
                  </span>
                  {activeMapping && (
                    <span className="truncate rounded bg-indigo-500/20 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/40">
                      &lt;{activeMapping.mx_element}&gt;
                    </span>
                  )}
                </div>
                <pre
                  ref={xmlPaneRef}
                  className="[color-scheme:dark] relative min-h-0 flex-1 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre"
                >
                  {highlightedXml}
                </pre>
              </section>
            </div>

            {/* Conversion Warnings (if any) */}
            {mxResult.warnings.length > 0 && (
              <div className="max-h-24 shrink-0 overflow-y-auto rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{t.preview.mxWarnings(mxResult.warnings.length)}</span>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {mxResult.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Bottom Interactive Field Mapping Table */}
            <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900/80">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `${t.mxCompare.filterAll} (${counts.total})` },
                      { id: 'mapped', label: `${t.mxCompare.statusMapped} (${counts.mapped})` },
                      { id: 'derived', label: `${t.mxCompare.statusDerived} (${counts.derived})` },
                      { id: 'lossy', label: `${t.mxCompare.statusLossy} (${counts.lossy})` },
                    ] as { id: StatusFilter; label: string }[]
                  ).map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setFilter(btn.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        filter === btn.id
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                  <span className="ml-1 hidden text-xs text-slate-500 xl:inline dark:text-slate-400">
                    {t.mxCompare.rowHint}
                  </span>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.mxCompare.searchPlaceholder}
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500"
                  />
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-auto">
                {filteredMappings.length === 0 ? (
                  <div className="flex h-28 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                    {t.mxCompare.noResults}
                  </div>
                ) : (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                      <tr>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold">{t.mxCompare.colMtTag}</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold">{t.mxCompare.colField}</th>
                        <th className="px-3 py-2 font-semibold">{t.mxCompare.colXPath}</th>
                        <th className="px-3 py-2 font-semibold">{t.mxCompare.colValue}</th>
                        <th className="whitespace-nowrap px-3 py-2 font-semibold">{t.mxCompare.colStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                      {filteredMappings.map((m) => {
                        const isSelected = selectedId === m.id;
                        const isActive = activeMapping?.id === m.id;
                        return (
                          <tr
                            key={m.id}
                            onClick={() => handleRowClick(m)}
                            onMouseEnter={() => setHoveredId(m.id)}
                            onMouseLeave={() => setHoveredId((cur) => (cur === m.id ? null : cur))}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-indigo-50 dark:bg-indigo-500/20'
                                : isActive
                                  ? 'bg-slate-100/80 dark:bg-slate-800/60'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                            }`}
                          >
                            <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-amber-700 dark:text-amber-300">
                              :{m.mt_tag}:
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                              {m.mt_label}
                            </td>
                            <td className="px-3 py-2 font-mono text-sky-700 dark:text-sky-300">
                              <span className="break-all">{m.mx_path}</span>
                            </td>
                            <td className="max-w-xs px-3 py-2 font-mono text-slate-700 dark:text-slate-300">
                              <div className="truncate" title={m.mx_value || m.mt_value}>
                                {m.mx_value || m.mt_value}
                              </div>
                              {m.note && (
                                <div className="mt-0.5 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                                  {m.note}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
                                  STATUS_BADGE[m.status] ??
                                  'bg-slate-100 text-slate-700 ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
                                }`}
                              >
                                {statusLabel(m.status)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </dialog>
  );
}
