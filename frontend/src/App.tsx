import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, FileCode2, Layers, Moon, Sparkles, Sun, Terminal } from 'lucide-react';
import { ApiRequestError, swiftApi } from './api/client';
import { FinPreviewPanel } from './components/swift/FinPreviewPanel';
import { HeaderForm } from './components/swift/HeaderForm';
import { MtMxCompareModal } from './components/swift/MtMxCompareModal';
import { ParseModal } from './components/swift/ParseModal';
import { useI18n } from './i18n/I18nContext';
import type { Locale } from './i18n/translations';
import { MESSAGE_UI_REGISTRY } from './messages/registry';
import type {
  MessageSpec,
  SwiftMessagePayload,
  ToMxResponse,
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

function readStoredAutoPreview(): boolean {
  try {
    return localStorage.getItem('swift-mt-autopreview') === 'true';
  } catch {
    return false;
  }
}

function readMtCodeFromUrl(): string {
  try {
    const mt = new URLSearchParams(window.location.search).get('mt');
    if (mt) {
      const code = mt.trim().toUpperCase();
      if (MESSAGE_UI_REGISTRY[code]) return code;
    }
  } catch {
    // ignore URL parsing errors
  }
  return 'MT300';
}

function readScenarioFromUrl(code: string): string | undefined {
  try {
    const scenario = new URLSearchParams(window.location.search).get('scenario');
    if (scenario && MESSAGE_UI_REGISTRY[code]?.fallbackScenarios.some((sc) => sc.id === scenario)) {
      return scenario;
    }
  } catch {
    // ignore URL parsing errors
  }
  return undefined;
}

function syncUrl(code: string, scenario?: string) {
  try {
    const params = new URLSearchParams();
    params.set('mt', code);
    if (scenario) params.set('scenario', scenario);
    const search = `?${params.toString()}`;
    if (window.location.search !== search) {
      window.history.pushState(null, '', `${window.location.pathname}${search}`);
    }
  } catch {
    // ignore history errors
  }
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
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

  const initialRoute = useMemo(() => {
    const code = readMtCodeFromUrl();
    return {
      code,
      scenario: readScenarioFromUrl(code) ?? MESSAGE_UI_REGISTRY[code].defaultScenario,
    };
  }, []);

  const [specs, setSpecs] = useState<MessageSpec[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>(initialRoute.code);
  const [payload, setPayload] = useState<SwiftMessagePayload>(() =>
    MESSAGE_UI_REGISTRY[initialRoute.code].createDefaultPayload(),
  );
  const [normalized, setNormalized] = useState<SwiftMessagePayload | null>(null);
  const [fin, setFin] = useState<string>('');
  const [validation, setValidation] = useState<ValidationSummary | null>(null);
  const [apiError, setApiError] = useState<{ message: string; fieldPath?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [parseOpen, setParseOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [autoPreview, setAutoPreview] = useState<boolean>(readStoredAutoPreview);
  const [mxResult, setMxResult] = useState<ToMxResponse | null>(null);
  const [mxLoading, setMxLoading] = useState(false);
  const [mxError, setMxError] = useState<string | null>(null);

  const skipNextAutoSampleRef = useRef(false);
  const pendingScenarioRef = useRef<string | null>(initialRoute.scenario);

  // Dirty tracking: dirtyTick increments on every form edit; syncTick catches up
  // when a FIN is generated/sampled/parsed from that state.
  const dirtyRef = useRef(0);
  const [dirtyTick, setDirtyTick] = useState(0);
  const [syncTick, setSyncTick] = useState(0);
  const isDirty = dirtyTick !== syncTick;

  const previewAbortRef = useRef<AbortController | null>(null);
  const mxAbortRef = useRef<AbortController | null>(null);

  const activeUI = MESSAGE_UI_REGISTRY[selectedCode] ?? MESSAGE_UI_REGISTRY.MT300;
  const activeSpec = specs.find((s) => s.code === selectedCode);
  const activeMxEquivalent = activeSpec?.mx_equivalent ?? activeUI.mxEquivalent;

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
    try {
      localStorage.setItem('swift-mt-autopreview', autoPreview ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [autoPreview]);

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

  const updatePayload = (updater: (prev: SwiftMessagePayload) => SwiftMessagePayload) => {
    dirtyRef.current += 1;
    setDirtyTick(dirtyRef.current);
    setPayload(updater);
  };

  const fetchMxPreview = async (code: string, data: SwiftMessagePayload) => {
    mxAbortRef.current?.abort();
    if (!MESSAGE_UI_REGISTRY[code]?.mxEquivalent) {
      setMxResult(null);
      setMxError(null);
      setMxLoading(false);
      return;
    }
    const controller = new AbortController();
    mxAbortRef.current = controller;
    setMxLoading(true);
    setMxError(null);
    try {
      const mx = await swiftApi.toMx(code, data, controller.signal);
      if (controller.signal.aborted) return;
      setMxResult(mx);
    } catch (err) {
      if (isAbortError(err)) return;
      setMxResult(null);
      setMxError(err instanceof Error ? err.message : t.preview.mxErrorTitle);
    } finally {
      if (mxAbortRef.current === controller) {
        setMxLoading(false);
      }
    }
  };

  const handleLoadSample = async (code: string, scenarioId: string) => {
    previewAbortRef.current?.abort();
    mxAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    setLoading(true);
    setApiError(null);
    if (!MESSAGE_UI_REGISTRY[code]?.mxEquivalent) {
      setMxResult(null);
      setMxError(null);
    }
    try {
      const res = await swiftApi.getSample(code, scenarioId, controller.signal);
      if (controller.signal.aborted) return;
      setPayload(res.data);
      setNormalized(res.data);
      setFin(res.fin);
      setValidation(res.validation);
      setSyncTick(dirtyRef.current);
      void fetchMxPreview(code, res.data);
    } catch (err) {
      if (isAbortError(err)) return;
      if (err instanceof ApiRequestError) {
        setApiError({ message: err.message, fieldPath: err.fieldPath });
      } else {
        setApiError({
          message: err instanceof Error ? err.message : t.app.sampleLoadFailed,
        });
      }
    } finally {
      if (previewAbortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  // Load the default (or URL-requested) sample when switching message type
  // (unless populated via FIN / MX parse)
  useEffect(() => {
    if (skipNextAutoSampleRef.current) {
      skipNextAutoSampleRef.current = false;
      return;
    }
    const scenario = pendingScenarioRef.current ?? activeUI.defaultScenario;
    pendingScenarioRef.current = null;
    handleLoadSample(selectedCode, scenario);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCode]);

  const handleGenerate = async () => {
    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    const editSnapshot = dirtyRef.current;
    setLoading(true);
    setApiError(null);
    try {
      const res = await swiftApi.generate(selectedCode, payload, controller.signal);
      if (controller.signal.aborted) return;
      setFin(res.fin);
      setNormalized(res.normalized);
      setValidation(res.validation);
      // Edits made while the request was in flight keep the form dirty.
      setSyncTick(editSnapshot);
      void fetchMxPreview(selectedCode, res.normalized);
    } catch (err) {
      if (isAbortError(err)) return;
      if (err instanceof ApiRequestError) {
        setApiError({ message: err.message, fieldPath: err.fieldPath });
      } else {
        setApiError({
          message: err instanceof Error ? err.message : t.app.generateFailed,
        });
      }
    } finally {
      if (previewAbortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  // Auto-preview: regenerate shortly after every payload change when enabled.
  useEffect(() => {
    if (!autoPreview) return;
    const timer = window.setTimeout(() => {
      handleGenerate();
    }, 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, autoPreview]);

  // Keep a stable reference so the popstate handler below always calls the latest version.
  const handleLoadSampleRef = useRef(handleLoadSample);
  useEffect(() => {
    handleLoadSampleRef.current = handleLoadSample;
  });

  const selectedCodeRef = useRef(selectedCode);
  useEffect(() => {
    selectedCodeRef.current = selectedCode;
  });

  // Back/forward navigation restores the message type and scenario from the URL.
  useEffect(() => {
    const onPopState = () => {
      const code = readMtCodeFromUrl();
      const scenario =
        readScenarioFromUrl(code) ?? MESSAGE_UI_REGISTRY[code].defaultScenario;
      if (code === selectedCodeRef.current) {
        handleLoadSampleRef.current(code, scenario);
      } else {
        pendingScenarioRef.current = scenario;
        setPayload(MESSAGE_UI_REGISTRY[code].createDefaultPayload());
        setSelectedCode(code);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleParseFin = async (raw: string) => {
    previewAbortRef.current?.abort();
    mxAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    const res = await swiftApi.parse(raw, controller.signal);
    if (!MESSAGE_UI_REGISTRY[res.code]) {
      throw new Error(
        t.app.unsupportedMessageType(res.code, Object.keys(MESSAGE_UI_REGISTRY).join(', ')),
      );
    }
    if (res.code !== selectedCode) {
      skipNextAutoSampleRef.current = true;
      syncUrl(res.code);
      setSelectedCode(res.code);
    }
    setPayload(res.data);
    setNormalized(res.data);
    setValidation(res.validation);
    // Re-generate normalized FIN preview
    const gen = await swiftApi.generate(res.code, res.data, controller.signal);
    setFin(gen.fin);
    setNormalized(gen.normalized);
    setValidation(gen.validation);
    setSyncTick(dirtyRef.current);
    setApiError(null);
    void fetchMxPreview(res.code, gen.normalized);
  };

  const handleParseMx = async (xml: string, targetMt?: string) => {
    previewAbortRef.current?.abort();
    mxAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    const res = await swiftApi.parseMx(xml, targetMt, controller.signal);
    if (!MESSAGE_UI_REGISTRY[res.mt_code]) {
      throw new Error(
        t.app.unsupportedMessageType(res.mt_code, Object.keys(MESSAGE_UI_REGISTRY).join(', ')),
      );
    }
    if (res.mt_code !== selectedCode) {
      skipNextAutoSampleRef.current = true;
      syncUrl(res.mt_code);
      setSelectedCode(res.mt_code);
    }
    setPayload(res.data);
    setNormalized(res.data);
    setFin(res.fin);
    setValidation(res.validation);
    setSyncTick(dirtyRef.current);
    setApiError(null);
    void fetchMxPreview(res.mt_code, res.data);
  };

  const handleMessageSelect = (code: string) => {
    syncUrl(code);
    pendingScenarioRef.current = null;
    setSelectedCode(code);
    setPayload(MESSAGE_UI_REGISTRY[code].createDefaultPayload());
    if (!MESSAGE_UI_REGISTRY[code]?.mxEquivalent) {
      setMxResult(null);
      setMxError(null);
      setCompareOpen(false);
    }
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
                  SR2023+ · CBPR+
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
                onChange={(e) => handleMessageSelect(e.target.value)}
                className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none dark:text-slate-100"
              >
                {Object.values(MESSAGE_UI_REGISTRY).map((item) => (
                  <option
                    key={item.code}
                    value={item.code}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {item.mxEquivalent ? `${item.label} (↔ ${item.mxEquivalent.code})` : item.label}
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
              {t.app.importMtMx}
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
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                {activeUI.label}
              </span>
              {activeMxEquivalent && (
                <button
                  type="button"
                  onClick={() => setCompareOpen(true)}
                  disabled={!mxResult && !mxLoading}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30 dark:hover:bg-emerald-500/25"
                >
                  <ArrowLeftRight aria-hidden="true" className="h-3 w-3" />
                  {activeMxEquivalent.message_definition}
                </button>
              )}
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
                onClick={() => {
                  syncUrl(selectedCode, sc.id);
                  handleLoadSample(selectedCode, sc.id);
                }}
                disabled={loading}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-600/20 dark:hover:text-indigo-200 dark:focus-visible:outline-indigo-400"
                title={sc.description}
              >
                {sc.name}
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Layout: Form (Left) + FIN/MX Preview (Right) */}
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
              userHeader={payload.user_header}
              onChangeBasic={(basic_header) => updatePayload((p) => ({ ...p, basic_header }))}
              onChangeApp={(application_header) =>
                updatePayload((p) => ({ ...p, application_header }))
              }
              onChangeUserHeader={(user_header) => updatePayload((p) => ({ ...p, user_header }))}
            />

            <FormComponent
              fields={payload.fields}
              onChangeFields={(fields) => updatePayload((p) => ({ ...p, fields }))}
            />
          </form>

          <div className="min-w-0 lg:col-span-4">
            <FinPreviewPanel
              messageCode={selectedCode}
              fin={fin}
              normalized={normalized}
              validation={validation}
              apiError={apiError}
              loading={loading}
              isDirty={isDirty}
              autoPreview={autoPreview}
              onToggleAutoPreview={setAutoPreview}
              formId="swift-message-form"
              onGenerate={handleGenerate}
              mxEquivalent={activeMxEquivalent}
              mxResult={mxResult}
              mxLoading={mxLoading}
              mxError={mxError}
              onOpenCompare={() => setCompareOpen(true)}
            />
          </div>
        </div>
      </main>

      <ParseModal
        open={parseOpen}
        onClose={() => setParseOpen(false)}
        onParse={handleParseFin}
        onParseMx={handleParseMx}
      />

      <MtMxCompareModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        mxResult={mxResult}
        finFallback={fin}
      />
    </div>
  );
}
