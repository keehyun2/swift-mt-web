import React from 'react';

interface FieldWrapperProps {
  tag?: string;
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}

export function FieldWrapper({ tag, label, required, hint, children }: FieldWrapperProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
          {tag && (
            <span className="inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30">
              :{tag}:
            </span>
          )}
          <span>{label}</span>
          {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
        </label>
        {hint && <span className="text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[0.9375rem] text-slate-900 placeholder-slate-400 shadow-xs transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:shadow-none dark:focus:ring-indigo-500/25';

export const selectClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[0.9375rem] text-slate-900 shadow-xs transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:shadow-none dark:focus:ring-indigo-500/25';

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
  const [open, setOpen] = React.useState(defaultOpen);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => enabled && setOpen((v) => !v)}
          className="flex flex-1 items-center gap-3 text-left"
        >
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {enabled ? (open ? '▼' : '▶') : '—'}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h3>
              {badge && (
                <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
        </button>

        {onToggle && (
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            <span>{enabled ? '사용 중' : '비활성'}</span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => {
                onToggle(e.target.checked);
                if (e.target.checked) setOpen(true);
              }}
              className="h-4 w-4 rounded border-slate-300 bg-white text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-indigo-500"
            />
          </label>
        )}
      </div>

      {enabled && open && <div className="p-5">{children}</div>}
    </section>
  );
}
