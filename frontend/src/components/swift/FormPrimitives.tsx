import React, { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';

interface FieldWrapperProps {
  tag?: string;
  label: string;
  required?: boolean;
  hint?: string;
  action?: React.ReactNode;
  htmlFor?: string;
  children: React.ReactNode;
}

export function FieldWrapper({
  tag,
  label,
  required,
  hint,
  action,
  htmlFor,
  children,
}: FieldWrapperProps) {
  const generatedId = useId();
  const isNativeControl =
    React.isValidElement(children) &&
    typeof children.type === 'string' &&
    (children.type === 'input' || children.type === 'select' || children.type === 'textarea');

  const childProps = isNativeControl ? (children.props as Record<string, unknown>) : null;
  const controlId =
    htmlFor ?? (typeof childProps?.id === 'string' ? childProps.id : generatedId);
  const hintId = hint ? `${controlId}-hint` : undefined;

  let renderedChild = children;
  if (isNativeControl && React.isValidElement<Record<string, unknown>>(children)) {
    const existingDescribedBy =
      typeof childProps?.['aria-describedby'] === 'string'
        ? childProps['aria-describedby']
        : undefined;
    const describedBy = [existingDescribedBy, hintId].filter(Boolean).join(' ') || undefined;
    const isTextLike =
      children.type === 'textarea' ||
      (children.type === 'input' &&
        childProps?.type !== 'checkbox' &&
        childProps?.type !== 'radio');

    const extraProps: Record<string, unknown> = {
      id: controlId,
      'aria-describedby': describedBy,
      required: childProps?.required ?? required,
    };
    if (isTextLike) {
      extraProps.spellCheck = childProps?.spellCheck ?? false;
      extraProps.autoCorrect = childProps?.autoCorrect ?? 'off';
    }
    renderedChild = React.cloneElement(children, extraProps);
  }

  const labelContent = (
    <>
      {tag && (
        <span className="inline-flex shrink-0 items-center rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30">
          :{tag}:
        </span>
      )}
      <span className="truncate" title={label}>
        {label}
      </span>
      {required && (
        <span aria-hidden="true" className="shrink-0 text-rose-500 dark:text-rose-400">
          *
        </span>
      )}
    </>
  );

  const labelClassName =
    'flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-snug text-slate-700 dark:text-slate-200';

  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-swift-tag={tag}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        {isNativeControl || htmlFor ? (
          <label htmlFor={controlId} className={labelClassName}>
            {labelContent}
          </label>
        ) : (
          <div className={labelClassName}>{labelContent}</div>
        )}
        {action && <div className="flex shrink-0 items-center">{action}</div>}
      </div>
      {renderedChild}
      {hint && (
        <p id={hintId} className="text-xs leading-snug text-slate-500 dark:text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
}

export const inputClass =
  'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] text-slate-900 placeholder-slate-400 shadow-xs transition focus:border-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:shadow-none dark:focus-visible:outline-indigo-400';

export const selectClass =
  'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] text-slate-900 shadow-xs transition focus:border-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:shadow-none dark:focus-visible:outline-indigo-400';

interface SectionCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  enabled?: boolean;
  onToggle?: (enabled: boolean) => void;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export function SectionCard({
  title,
  subtitle,
  badge,
  enabled = true,
  onToggle,
  defaultOpen = true,
  children,
}: SectionCardProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();
  const toggleId = useId();
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.hidden = open ? false : ('until-found' as unknown as boolean);
  }, [enabled, open]);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const handleBeforeMatch = () => setOpen(true);
    el.addEventListener('beforematch', handleBeforeMatch);
    return () => el.removeEventListener('beforematch', handleBeforeMatch);
  }, [enabled]);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => enabled && setOpen((v) => !v)}
            aria-expanded={enabled ? open : false}
            aria-controls={contentId}
            disabled={!enabled}
            className="flex w-full min-w-0 items-center gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-default dark:focus-visible:outline-indigo-400"
          >
            <span aria-hidden="true" className="shrink-0 text-xs text-slate-400 dark:text-slate-500">
              {enabled ? (open ? '▼' : '▶') : '—'}
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {title}
                </span>
                {badge && (
                  <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {badge}
                  </span>
                )}
              </span>
              {subtitle && (
                <span className="mt-0.5 block text-sm font-normal text-slate-600 dark:text-slate-400">
                  {subtitle}
                </span>
              )}
            </span>
          </button>
        </h3>

        {onToggle && (
          <div className="flex min-w-[4.75rem] shrink-0 items-center justify-end gap-2 whitespace-nowrap text-sm font-medium text-slate-700 dark:text-slate-200">
            <label htmlFor={toggleId} className="cursor-pointer">
              {enabled ? t.common.enabled : t.common.disabled}
            </label>
            <input
              id={toggleId}
              type="checkbox"
              checked={enabled}
              onChange={(e) => {
                onToggle(e.target.checked);
                if (e.target.checked) setOpen(true);
              }}
              className="h-4 w-4 cursor-pointer rounded border-slate-300 bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-600 dark:bg-slate-800 dark:focus-visible:outline-indigo-400"
            />
          </div>
        )}
      </div>

      {enabled && (
        <div ref={contentRef} id={contentId} className="p-5">
          {children}
        </div>
      )}
    </section>
  );
}
