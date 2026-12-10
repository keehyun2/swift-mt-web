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
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
          {tag && (
            <span className="inline-flex items-center rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
              :{tag}:
            </span>
          )}
          <span>{label}</span>
          {required && <span className="text-rose-400">*</span>}
        </label>
        {hint && <span className="text-[11px] text-slate-500">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export const inputClass =
  'w-full rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 font-mono';

export const selectClass =
  'w-full rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25';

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
    <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/90 px-4 py-3">
        <button
          type="button"
          onClick={() => enabled && setOpen((v) => !v)}
          className="flex flex-1 items-center gap-2.5 text-left"
        >
          <span className="text-xs text-slate-500">{enabled ? (open ? '▼' : '▶') : '—'}</span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
              {badge && (
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                  {badge}
                </span>
              )}
            </div>
            {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
          </div>
        </button>

        {onToggle && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <span>{enabled ? '사용 중' : '비활성'}</span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => {
                onToggle(e.target.checked);
                if (e.target.checked) setOpen(true);
              }}
              className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-indigo-500 focus:ring-indigo-500"
            />
          </label>
        )}
      </div>

      {enabled && open && <div className="p-4">{children}</div>}
    </section>
  );
}
