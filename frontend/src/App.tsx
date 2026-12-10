import { useEffect, useState } from 'react';
import { FileCode2, Layers, Sparkles, Terminal } from 'lucide-react';
import { ApiRequestError, swiftApi } from './api/client';
import { FinPreviewPanel } from './components/swift/FinPreviewPanel';
import { HeaderForm } from './components/swift/HeaderForm';
import { ParseModal } from './components/swift/ParseModal';
import { MESSAGE_UI_REGISTRY } from './messages/registry';
import type {
  MessageSpec,
  SwiftMessagePayload,
  ValidationSummary,
} from './types/swift';

export default function App() {
  const [specs, setSpecs] = useState<MessageSpec[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('MT300');
  const [payload, setPayload] = useState<SwiftMessagePayload>(() =>
    MESSAGE_UI_REGISTRY.MT300.createDefaultPayload(),
  );
  const [fin, setFin] = useState<string>('');
  const [validation, setValidation] = useState<ValidationSummary | null>(null);
  const [apiError, setApiError] = useState<{ message: string; fieldPath?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [parseOpen, setParseOpen] = useState(false);

  const activeUI = MESSAGE_UI_REGISTRY[selectedCode] ?? MESSAGE_UI_REGISTRY.MT300;
  const activeSpec = specs.find((s) => s.code === selectedCode);

  useEffect(() => {
    swiftApi
      .listMessages()
      .then((list) => {
        setSpecs(list);
      })
      .catch(() => {
        // Fallback silently if backend is not yet running
      });
  }, []);

  // Load initial standard sample on mount
  useEffect(() => {
    handleLoadSample('standard');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCode]);

  const handleLoadSample = async (scenarioId: string) => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await swiftApi.getSample(selectedCode, scenarioId);
      setPayload(res.data);
      setFin(res.fin);
      setValidation(res.validation);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setApiError({ message: err.message, fieldPath: err.fieldPath });
      } else {
        setApiError({
          message: err instanceof Error ? err.message : '샘플 로드에 실패했습니다.',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await swiftApi.generate(selectedCode, payload);
      setFin(res.fin);
      setValidation(res.validation);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setApiError({ message: err.message, fieldPath: err.fieldPath });
      } else {
        setApiError({
          message: err instanceof Error ? err.message : '전문 생성 중 오류가 발생했습니다.',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleParseFin = async (raw: string) => {
    const res = await swiftApi.parse(raw);
    if (!MESSAGE_UI_REGISTRY[res.code]) {
      throw new Error(`현재 UI는 ${res.code} 편집을 아직 지원하지 않습니다. (지원: ${Object.keys(MESSAGE_UI_REGISTRY).join(', ')})`);
    }
    setSelectedCode(res.code);
    setPayload(res.data);
    setValidation(res.validation);
    // Re-generate normalized FIN preview
    const gen = await swiftApi.generate(res.code, res.data);
    setFin(gen.fin);
    setValidation(gen.validation);
    setApiError(null);
  };

  const FormComponent = activeUI.FormComponent;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 ring-1 ring-indigo-500/40">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-100">
                  SWIFT MT Studio
                </h1>
                <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300 ring-1 ring-indigo-500/30">
                  SR2023+
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Type-safe SWIFT FIN 전문 생성 · 검증 · 파싱 도구
              </p>
            </div>
          </div>

          {/* Message Type Selector & Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5">
              <Layers className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={selectedCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setSelectedCode(code);
                  setPayload(MESSAGE_UI_REGISTRY[code].createDefaultPayload());
                }}
                className="bg-transparent text-xs font-semibold text-slate-100 focus:outline-none"
              >
                {Object.values(MESSAGE_UI_REGISTRY).map((item) => (
                  <option key={item.code} value={item.code} className="bg-slate-900">
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setParseOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
            >
              <FileCode2 className="h-3.5 w-3.5 text-indigo-400" />
              FIN 원문 가져오기
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {/* Scenario Presets Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-slate-100">{activeUI.label}</div>
            <div className="text-xs text-slate-400">{activeUI.description}</div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 text-xs text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              시나리오 프리셋:
            </span>
            {(
              activeSpec?.scenarios ?? [
                { id: 'standard', name: 'Standard FX', description: '' },
                { id: 'broker', name: 'Brokered FX', description: '' },
                { id: 'ndf_open', name: 'NDF Open', description: '' },
                { id: 'split_settlement', name: 'Split Settlement', description: '' },
              ]
            ).map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleLoadSample(sc.id)}
                disabled={loading}
                className="rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:bg-indigo-600/20 hover:text-indigo-200 disabled:opacity-50"
                title={sc.description}
              >
                {sc.name}
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Layout: Form (Left) + FIN Preview (Right) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7 xl:col-span-8">
            <HeaderForm
              basicHeader={payload.basic_header}
              applicationHeader={payload.application_header}
              onChangeBasic={(basic_header) => setPayload((p) => ({ ...p, basic_header }))}
              onChangeApp={(application_header) =>
                setPayload((p) => ({ ...p, application_header }))
              }
            />

            <FormComponent
              fields={payload.fields}
              onChangeFields={(fields) => setPayload((p) => ({ ...p, fields }))}
            />
          </div>

          <div className="lg:col-span-5 xl:col-span-4">
            <FinPreviewPanel
              messageCode={selectedCode}
              fin={fin}
              validation={validation}
              apiError={apiError}
              loading={loading}
              onGenerate={handleGenerate}
            />
          </div>
        </div>
      </main>

      <ParseModal
        open={parseOpen}
        onClose={() => setParseOpen(false)}
        onParse={handleParseFin}
      />
    </div>
  );
}
