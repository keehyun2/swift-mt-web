import { useEffect, useRef, useState } from 'react';
import { FileCode2, Layers, Moon, Sparkles, Sun, Terminal } from 'lucide-react';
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

type ThemeMode = 'light' | 'dark';
type UiScale = 'compact' | 'normal' | 'large';

const SCALE_OPTIONS: { id: UiScale; label: string }[] = [
  { id: 'compact', label: '작게' },
  { id: 'normal', label: '보통' },
  { id: 'large', label: '크게' },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('swift-mt-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [uiScale, setUiScale] = useState<UiScale>(() => {
    try {
      const saved = localStorage.getItem('swift-mt-scale');
      if (saved === 'compact' || saved === 'normal' || saved === 'large') return saved;
      return 'normal';
    } catch {
      return 'normal';
    }
  });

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
  const skipNextAutoSampleRef = useRef(false);

  const activeUI = MESSAGE_UI_REGISTRY[selectedCode] ?? MESSAGE_UI_REGISTRY.MT300;
  const activeSpec = specs.find((s) => s.code === selectedCode);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('swift-mt-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-ui-scale', uiScale);
    try {
      localStorage.setItem('swift-mt-scale', uiScale);
    } catch {
      // ignore storage errors
    }
  }, [uiScale]);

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

  // Load initial default sample when switching message type (unless populated via FIN parse)
  useEffect(() => {
    if (skipNextAutoSampleRef.current) {
      skipNextAutoSampleRef.current = false;
      return;
    }
    handleLoadSample(activeUI.defaultScenario);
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
      throw new Error(
        `현재 UI는 ${res.code} 편집을 아직 지원하지 않습니다. (지원: ${Object.keys(MESSAGE_UI_REGISTRY).join(', ')})`,
      );
    }
    if (res.code !== selectedCode) {
      skipNextAutoSampleRef.current = true;
      setSelectedCode(res.code);
    }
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
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800/90 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200 dark:bg-indigo-600/20 dark:text-indigo-400 dark:ring-indigo-500/40">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  SWIFT MT Studio
                </h1>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30">
                  SR2023+
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Type-safe SWIFT FIN 전문 생성 · 검증 · 파싱 도구
              </p>
            </div>
          </div>

          {/* Controls: Message Type, Parse, Size Scale, Theme */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
              <Layers className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <select
                value={selectedCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setSelectedCode(code);
                  setPayload(MESSAGE_UI_REGISTRY[code].createDefaultPayload());
                }}
                className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none dark:text-slate-100"
              >
                {Object.values(MESSAGE_UI_REGISTRY).map((item) => (
                  <option
                    key={item.code}
                    value={item.code}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setParseOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileCode2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              FIN 원문 가져오기
            </button>

            {/* UI Scale Control */}
            <div
              className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900"
              role="group"
              aria-label="화면 크기 조절"
            >
              {SCALE_OPTIONS.map((opt) => {
                const active = uiScale === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUiScale(opt.id)}
                    className={`inline-flex h-full items-center whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-white text-indigo-700 shadow-xs dark:bg-indigo-600 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              title={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4 text-amber-400" />
                  <span>라이트</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-indigo-600" />
                  <span>다크</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        {/* Scenario Presets Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none">
          <div>
            <div className="text-base font-bold text-slate-900 dark:text-slate-100">
              {activeUI.label}
            </div>
            <div className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {activeUI.description}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400">
              <Sparkles className="h-4 w-4 text-amber-500 dark:text-amber-400" />
              시나리오 프리셋:
            </span>
            {(activeSpec?.scenarios ?? activeUI.fallbackScenarios).map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleLoadSample(sc.id)}
                disabled={loading}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-600/20 dark:hover:text-indigo-200"
                title={sc.description}
              >
                {sc.name}
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Layout: Form (Left) + FIN Preview (Right) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="@container min-w-0 space-y-5 lg:col-span-8">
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

          <div className="min-w-0 lg:col-span-4">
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
