import { useState } from 'react';
import { FileCode2, X } from 'lucide-react';

interface ParseModalProps {
  open: boolean;
  onClose: () => void;
  onParse: (raw: string) => Promise<void>;
}

export function ParseModal({ open, onClose, onParse }: ParseModalProps) {
  const [raw, setRaw] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async () => {
    if (!raw.trim()) {
      setError('SWIFT FIN 전문 원문을 입력하세요.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onParse(raw);
      setRaw('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '파싱 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-5 w-5 text-indigo-400" />
            <div>
              <h3 className="text-sm font-semibold text-slate-100">SWIFT FIN 전문 가져오기 (Parse)</h3>
              <p className="text-xs text-slate-400">
                기존 MT 전문 원문을 붙여넣으면 자동으로 파싱해 입력 폼에 채워 넣습니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="{1:F01BANKDEFFAXXX0001000001}{2:I300CHASUS33XXXXN}{4:&#10;:15A:&#10;:20:FX123456&#10;...&#10;-}"
            className="h-64 w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
          />

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-800 bg-slate-900/90 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {loading ? '파싱 중...' : '파싱 후 폼에 반영'}
          </button>
        </div>
      </div>
    </div>
  );
}
