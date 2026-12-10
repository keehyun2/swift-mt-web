import { useEffect, useRef, useState } from 'react';
import { FileCode2, Layers, Moon, Sparkles, Sun, Terminal } from 'lucide-react';
import { ApiRequestError, swiftApi } from './api/client';
import { FinPreviewPanel } from './components/swift/FinPreviewPanel';
import { HeaderForm } from './components/swift/HeaderForm';
import { ParseModal } from './components/swift/ParseModal';
import { useI18n } from './i18n/I18nContext';
import type { Locale } from './i18n/translations';
import { MESSAGE_UI_REGISTRY } from './messages/registry';
import type {
  MessageSpec,
  SwiftMessagePayload,
  ValidationSummary,
} from './types/swift';

type ThemeMode = 'light' | 'dark';
type UiScale = 'compact' | 'normal' | 'large';

const LANG_OPTIONS: { id: Locale; short: string; name: string }[] = [
  { id: 'ko', short: 'KO', name: '한국어' },
  { id: 'en', short: 'EN', name: 'English' },
  { id: 'zh', short: '中文', name: '中文' },
  { id: 'vi', short: 'VI', name: 'Tiếng Việt' },
];

function readStoredTheme(): ThemeMode | null {
  try {
    const saved = localStorage.getItem('swift-mt-theme');
    return saved === 'light' || saved === 'dark' ? saved : null;
  } catch {
    return null;
  }
}

function readStoredScale(): UiScale {
  try {
    const saved = localStorage.getItem('swift-mt-scale');
    if (saved === 'compact' || saved === 'normal' || saved === 'large') return saved;
    return 'normal';
  } catch {
    return 'normal';
  }
}

export default function App() {
  const { lang, setLang, t } = useI18n();
  const [themeOverride, setThemeOverride] = useState<ThemeMode | null>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<ThemeMode>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  );
  const resolvedTheme: ThemeMode = themeOverride ?? systemTheme;

  const [uiScale, setUiScale] = useState<UiScale>(readStoredScale);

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

  const scaleOptions: { id: UiScale; label: string }[] = [
    { id: 'compact', label: t.app.scaleCompact },
    { id: 'normal', label: t.app.scaleNormal },
    { id: 'large', label: t.app.scaleLarge },
  ];

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', themeOverride ?? 'light dark');
    }
  }, [themeOverride]);

  useEffect(() => {
    document.documentElement.setAttribute('data-ui-scale', uiScale);
    try {
      localStorage.setItem('swift-mt-scale', uiScale);
    } catch {
      // ignore storage errors
    }
  }, [uiScale]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'swift-mt-theme') {
        setThemeOverride(e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null);
      } else if (e.key === 'swift-mt-scale') {
        if (e.newValue === 'compact' || e.newValue === 'normal' || e.newValue === 'large') {
          setUiScale(e.newValue);
        } else {
          setUiScale('normal');
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    document.title = `${activeUI.label} | SWIFT MT Studio`;
  }, [activeUI.label]);

  const handleToggleTheme = () => {
    const target: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    if (target === systemTheme) {
      setThemeOverride(null);
      try {
        localStorage.removeItem('swift-mt-theme');
      } catch {
        // ignore storage errors
      }
    } else {
      setThemeOverride(target);
      try {
        localStorage.setItem('swift-mt-theme', target);
      } catch {
        // ignore storage errors
      }
    }
  };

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
          message: err instanceof Error ? err.message : t.app.sampleLoadFailed,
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
          message: err instanceof Error ? err.message : t.app.generateFailed,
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
        t.app.unsupportedMessageType(res.code, Object.keys(MESSAGE_UI_REGISTRY).join(', ')),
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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {t.app.skipToContent}
      </a>

      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800/90 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200 dark:bg-indigo-600/20 dark:text-indigo-400 dark:ring-indigo-500/40">
              <Terminal aria-hidden="true" className="h-5 w-5" />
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
                {t.app.subtitle}
              </p>
            </div>
          </div>

          {/* Controls: Message Type, Parse, Language, Size Scale, Theme */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:focus-within:outline-indigo-400">
              <Layers aria-hidden="true" className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <select
                aria-label={t.app.selectMessageType}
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
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:outline-indigo-400"
            >
              <FileCode2 aria-hidden="true" className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              {t.app.importFin}
            </button>

            {/* Language Switcher */}
            <div
              className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900"
              role="group"
              aria-label={t.app.languageGroup}
            >
              {LANG_OPTIONS.map((opt) => {
                const active = lang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    lang={opt.id}
                    aria-label={opt.name}
                    aria-pressed={active}
                    onClick={() => setLang(opt.id)}
                    className={`inline-flex h-full items-center whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400 ${
                      active
                        ? 'bg-white text-indigo-700 shadow-xs dark:bg-indigo-600 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.short}
                  </button>
                );
              })}
            </div>

            {/* UI Scale Control */}
            <div
              className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900"
              role="group"
              aria-label={t.app.uiScaleGroup}
            >
              {scaleOptions.map((opt) => {
                const active = uiScale === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setUiScale(opt.id)}
                    className={`inline-flex h-full items-center whitespace-nowrap rounded-md px-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400 ${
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
              onClick={handleToggleTheme}
              aria-label={resolvedTheme === 'dark' ? t.app.switchToLight : t.app.switchToDark}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:outline-indigo-400"
              title={resolvedTheme === 'dark' ? t.app.switchToLight : t.app.switchToDark}
            >
              {resolvedTheme === 'dark' ? (
                <>
                  <Sun aria-hidden="true" className="h-4 w-4 text-amber-400" />
                  <span>{t.app.light}</span>
                </>
              ) : (
                <>
                  <Moon aria-hidden="true" className="h-4 w-4 text-indigo-600" />
                  <span>{t.app.dark}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        {/* Scenario Presets Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none">
          <div>
            <div className="text-base font-bold text-slate-900 dark:text-slate-100">
              {activeUI.label}
            </div>
            <div className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {activeUI.description[lang]}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400">
              <Sparkles aria-hidden="true" className="h-4 w-4 text-amber-500 dark:text-amber-400" />
              {t.app.scenarioPresets}
            </span>
            {(activeSpec?.scenarios ?? activeUI.fallbackScenarios).map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleLoadSample(sc.id)}
                disabled={loading}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-600/20 dark:hover:text-indigo-200 dark:focus-visible:outline-indigo-400"
                title={sc.description}
              >
                {sc.name}
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Layout: Form (Left) + FIN Preview (Right) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            id="swift-message-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleGenerate();
            }}
            className="@container min-w-0 space-y-5 lg:col-span-8"
          >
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
          </form>

          <div className="min-w-0 lg:col-span-4">
            <FinPreviewPanel
              messageCode={selectedCode}
              fin={fin}
              validation={validation}
              apiError={apiError}
              loading={loading}
              formId="swift-message-form"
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
