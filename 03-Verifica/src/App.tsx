import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { DEMO_INDIA_EV_BRIEF } from './data/demoBrief';
import { DEFAULT_SETTINGS } from './data/settingsDefaults';
import { validateResearchInput } from './lib/citationEngine';
import type {
  AppNotification,
  AppSettings,
  EvaluationRunSummary,
  GeographicScope,
  NavSection,
  PipelineStageState,
  ResearchBrief,
  ResearchCategory,
  ResearchErrorPayload,
  ResearchRequestInput,
  ResearchRequestMode,
  ResearchSSEEvent,
  SourceRecord,
  TimePeriod,
} from './types/verifica';
import { BriefPreview } from './components/BriefPreview';
import { BriefsHistoryPage } from './components/BriefsHistoryPage';
import { CitationDrawer } from './components/CitationDrawer';
import { EvaluationsPage } from './components/EvaluationsPage';
import { FactChecksPage } from './components/FactChecksPage';
import { HelpDocsPage } from './components/HelpDocsPage';
import { MetricsRow } from './components/MetricsRow';
import { ResearchInputCard } from './components/ResearchInputCard';
import { ResearchProgressPanel } from './components/ResearchProgressPanel';
import { SettingsPage } from './components/SettingsPage';
import { Sidebar } from './components/Sidebar';
import { SourceLibraryPage } from './components/SourceLibraryPage';
import { TopBar } from './components/TopBar';

const COMPLETED_DEMO_STAGES: PipelineStageState[] = [
  { id: 'interpret', label: 'Interpreting research request', status: 'completed' },
  {
    id: 'retrieve',
    label: 'Retrieving relevant sources',
    status: 'completed',
    detail: '8 unique institutional sources',
  },
  { id: 'analyse', label: 'Analysing and extracting key facts', status: 'completed' },
  { id: 'fact_check', label: 'Fact-checking claims', status: 'completed' },
  { id: 'generate', label: 'Generating market brief', status: 'completed' },
];

const IDLE_STAGES: PipelineStageState[] = [
  { id: 'interpret', label: 'Interpreting research request', status: 'pending' },
  { id: 'retrieve', label: 'Retrieving relevant sources', status: 'pending' },
  { id: 'analyse', label: 'Analysing and extracting key facts', status: 'pending' },
  { id: 'fact_check', label: 'Fact-checking claims', status: 'pending' },
  { id: 'generate', label: 'Generating market brief', status: 'pending' },
];

const PRESET_GEOGRAPHIES: GeographicScope[] = [
  'Global',
  'India',
  'United States',
  'Europe',
  'Asia-Pacific',
];

const PRESET_TIME_PERIODS: TimePeriod[] = [
  'Last year',
  'Last 3 years',
  'Last 5 years',
];

function normalizePresetPeriod(raw: string): string {
  const trimmed = raw.trim();
  const matched = PRESET_TIME_PERIODS.find(
    (p) => p.toLowerCase() === trimmed.toLowerCase()
  );
  return matched || trimmed;
}

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('workspace');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Brief & workspace state — defaults to an empty research workspace on initial startup,
  // with an explicit option to load the pre-verified Demo Brief fixture.
  const [activeBrief, setActiveBrief] = useState<ResearchBrief | null>(null);
  const [savedBriefs, setSavedBriefs] = useState<ResearchBrief[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);

  // Form state
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState<ResearchCategory>(DEFAULT_SETTINGS.defaultCategory);
  const [geography, setGeography] = useState<GeographicScope>(DEFAULT_SETTINGS.defaultGeography);
  const [customRegion, setCustomRegion] = useState('');
  const [timePeriod, setTimePeriod] = useState<TimePeriod>(DEFAULT_SETTINGS.defaultTimePeriod);
  const [customDateRange, setCustomDateRange] = useState('');
  const [researchMode, setResearchMode] = useState<ResearchRequestMode>('auto');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Live pipeline state
  const [isRunning, setIsRunning] = useState(false);
  const [stages, setStages] = useState<PipelineStageState[]>(IDLE_STAGES);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sourcesCount, setSourcesCount] = useState(0);
  const [pipelineError, setPipelineError] = useState<ResearchErrorPayload | null>(null);
  const lastRequestRef = useRef<ResearchRequestInput | null>(null);
  const researchAbortRef = useRef<AbortController | null>(null);

  // Citation drawer state
  const [inspectedSource, setInspectedSource] = useState<SourceRecord | null>(null);

  // Evaluation state
  const [latestEval, setLatestEval] = useState<EvaluationRunSummary | null>(null);
  const [evalHistory, setEvalHistory] = useState<EvaluationRunSummary[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  // Live elapsed timer during active run
  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isRunning]);

  const fetchInitialData = useCallback(async () => {
    try {
      const [healthRes, briefsRes, evalRes, settingsRes, notifRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/briefs'),
        fetch('/api/evaluations/latest'),
        fetch('/api/settings'),
        fetch('/api/notifications'),
      ]);

      if (healthRes.ok) {
        const h = await healthRes.json();
        setHasGeminiKey(Boolean(h.hasGeminiKey));
      }
      if (briefsRes.ok) {
        const b = await briefsRes.json();
        setSavedBriefs(b.briefs || []);
      }
      if (evalRes.ok) {
        const ev = await evalRes.json();
        setLatestEval(ev.latest || null);
        setEvalHistory(ev.history || []);
      }
      if (settingsRes.ok) {
        const st = await settingsRes.json();
        if (st.settings) {
          setSettings(st.settings);
          setCategory((prev) =>
            prev === DEFAULT_SETTINGS.defaultCategory ? st.settings.defaultCategory : prev
          );
          setGeography((prev) =>
            prev === DEFAULT_SETTINGS.defaultGeography ? st.settings.defaultGeography : prev
          );
          setTimePeriod((prev) =>
            prev === DEFAULT_SETTINGS.defaultTimePeriod ? st.settings.defaultTimePeriod : prev
          );
        }
      }
      if (notifRes.ok) {
        const nf = await notifRes.json();
        setNotifications(nf.notifications || []);
      }
    } catch {
      // Non-fatal startup fetch error
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const refreshNotificationsAndBriefs = async () => {
    try {
      const [briefsRes, notifRes] = await Promise.all([
        fetch('/api/briefs'),
        fetch('/api/notifications'),
      ]);
      if (briefsRes.ok) {
        const b = await briefsRes.json();
        setSavedBriefs(b.briefs || []);
      }
      if (notifRes.ok) {
        const nf = await notifRes.json();
        setNotifications(nf.notifications || []);
      }
    } catch {
      // Ignore transient refresh errors
    }
  };

  useEffect(() => {
    return () => {
      researchAbortRef.current?.abort();
    };
  }, []);

  const syncFormFromBrief = (brief: ResearchBrief) => {
    setTopic(brief.topic);
    setCategory(brief.category);

    const matchedGeo = PRESET_GEOGRAPHIES.find(
      (g) => g.toLowerCase() === brief.geographicScope.trim().toLowerCase()
    );
    if (matchedGeo) {
      setGeography(matchedGeo);
      setCustomRegion('');
    } else {
      setGeography('Custom region');
      setCustomRegion(brief.geographicScope);
    }

    const normalizedPeriod = normalizePresetPeriod(brief.timePeriod);
    const matchedPeriod = PRESET_TIME_PERIODS.find((p) => p === normalizedPeriod);
    if (matchedPeriod) {
      setTimePeriod(matchedPeriod);
      setCustomDateRange('');
    } else {
      setTimePeriod('Custom date range');
      setCustomDateRange(brief.timePeriod);
    }
  };

  const runResearch = async (input: ResearchRequestInput) => {
    const validated = validateResearchInput(input);
    if (!validated.ok) {
      setValidationError(validated.message);
      return;
    }
    if (isRunning) return;

    researchAbortRef.current?.abort();
    const controller = new AbortController();
    researchAbortRef.current = controller;

    setValidationError(null);
    setPipelineError(null);
    lastRequestRef.current = validated.data;
    setIsRunning(true);
    setElapsedSeconds(0);
    setSourcesCount(0);
    setStages(IDLE_STAGES.map((s) => ({ ...s })));
    setActiveBrief(null);

    try {
      const response = await fetch('/api/research/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validated.data),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errPayload: ResearchErrorPayload = {
          code: 'PIPELINE_ERROR',
          message: 'Research request could not be started.',
          retryable: true,
        };
        try {
          const data = await response.json();
          if (data?.error) errPayload = data.error;
        } catch {
          // Ignore parse failure
        }
        setPipelineError(errPayload);
        setIsRunning(false);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Streaming response unavailable.');
      }
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const dataLine = rawEvent
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine.slice(6)) as ResearchSSEEvent;
          if (parsed.type === 'stage') {
            setStages(parsed.stages);
            setElapsedSeconds(parsed.elapsedSeconds);
            setSourcesCount(parsed.sourcesCount);
          } else if (parsed.type === 'complete') {
            setStages(parsed.stages);
            setElapsedSeconds(parsed.elapsedSeconds);
            setSourcesCount(parsed.brief.metrics.sourcesRetrieved);
            setActiveBrief(parsed.brief);
            await refreshNotificationsAndBriefs();
          } else if (parsed.type === 'error') {
            setStages(parsed.stages);
            setElapsedSeconds(parsed.elapsedSeconds);
            setPipelineError(parsed.error);
            await refreshNotificationsAndBriefs();
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setPipelineError({
        code: 'NETWORK_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Network error while streaming research updates.',
        retryable: true,
      });
    } finally {
      if (researchAbortRef.current === controller) {
        researchAbortRef.current = null;
      }
      setIsRunning(false);
    }
  };

  const handleLoadDemo = () => {
    setPipelineError(null);
    setValidationError(null);
    setActiveBrief(DEMO_INDIA_EV_BRIEF);
    syncFormFromBrief(DEMO_INDIA_EV_BRIEF);
    setStages(COMPLETED_DEMO_STAGES);
    setElapsedSeconds(DEMO_INDIA_EV_BRIEF.elapsedSeconds);
    setSourcesCount(DEMO_INDIA_EV_BRIEF.metrics.sourcesRetrieved);
  };

  const handleClearWorkspace = () => {
    if (isRunning) return;
    setActiveBrief(null);
    setPipelineError(null);
    setValidationError(null);
    setTopic('');
    setCategory(settings.defaultCategory);
    setGeography(settings.defaultGeography);
    setCustomRegion('');
    setTimePeriod(settings.defaultTimePeriod);
    setCustomDateRange('');
    setStages(IDLE_STAGES.map((s) => ({ ...s })));
    setElapsedSeconds(0);
    setSourcesCount(0);
  };

  const handleOpenBrief = (brief: ResearchBrief) => {
    setPipelineError(null);
    setValidationError(null);
    setActiveBrief(brief);
    syncFormFromBrief(brief);
    setStages(
      IDLE_STAGES.map((s) => ({
        ...s,
        status: brief.completionStatus === 'failed' ? 'failed' : 'completed',
      }))
    );
    setElapsedSeconds(brief.elapsedSeconds);
    setSourcesCount(brief.metrics.sourcesRetrieved);
  };

  const handleDeleteBrief = async (id: string) => {
    const res = await fetch(`/api/briefs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      let msg = 'Failed to delete research brief.';
      try {
        const errData = await res.json();
        if (errData?.error) msg = String(errData.error);
      } catch {
        // Ignore parse failure
      }
      throw new Error(msg);
    }
    setSavedBriefs((prev) => prev.filter((b) => b.id !== id));
    if (activeBrief?.id === id) {
      setActiveBrief(null);
      setStages(IDLE_STAGES);
      setElapsedSeconds(0);
      setSourcesCount(0);
    }
  };

  const handleRunEvaluation = async (mode: 'offline_fixture' | 'live_gemini') => {
    setIsEvaluating(true);
    setEvalError(null);
    try {
      const res = await fetch('/api/evaluations/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEvalError(data?.error || 'Evaluation failed to run.');
        return;
      }
      setLatestEval(data.summary);
      setEvalHistory((prev) => [data.summary, ...prev]);
      await refreshNotificationsAndBriefs();
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : 'Network error running evaluations.'
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleSaveSettings = async (next: AppSettings) => {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Failed to save settings.');
    }
    setSettings(data.settings);
  };

  const handleMarkNotificationsRead = async () => {
    await fetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <div className="flex min-h-screen bg-[#F5F7FC] text-[#101828]">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        liveBriefsCount={savedBriefs.length}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          onOpenMobileNav={() => setMobileNavOpen(true)}
          activeBrief={activeBrief}
          savedBriefs={savedBriefs}
          notifications={notifications}
          onMarkNotificationsRead={handleMarkNotificationsRead}
          onNavigate={setActiveNav}
          onSelectBrief={handleOpenBrief}
          onSelectSource={setInspectedSource}
        />

        <main className="relative flex-1 px-4 py-4 sm:px-6 sm:py-5">
          {activeNav === 'workspace' && (
            <div className="mx-auto max-w-[1160px] space-y-3.5">
              {/* Compact Subtle Architectural Header */}
              <div className="relative overflow-hidden pb-1">
                <div
                  className="pointer-events-none absolute -top-5 right-0 hidden h-28 w-[420px] overflow-hidden opacity-60 md:block"
                  aria-hidden="true"
                >
                  <img
                    src="/src/assets/images/header_glass_architecture_1796384305732.jpg"
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#F5F7FC] via-[#F5F7FC]/75 to-[#F5F7FC]/25" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#F5F7FC] via-[#F5F7FC]/40 to-transparent" />
                </div>

                <div className="relative z-10 max-w-2xl">
                  <h1 className="font-serif-display text-[26px] leading-tight font-bold text-[#0B234B] sm:text-[30px]">
                    Research Workspace
                  </h1>
                  <p className="mt-0.5 text-[13.5px] text-[#667085]">
                    Generate a one-page market brief with evidence-backed insights and cited
                    sources.
                  </p>
                </div>
              </div>

              <ResearchInputCard
                topic={topic}
                onTopicChange={(v) => {
                  setTopic(v);
                  if (validationError) setValidationError(null);
                }}
                category={category}
                onCategoryChange={setCategory}
                geography={geography}
                onGeographyChange={setGeography}
                customRegion={customRegion}
                onCustomRegionChange={setCustomRegion}
                timePeriod={timePeriod}
                onTimePeriodChange={setTimePeriod}
                customDateRange={customDateRange}
                onCustomDateRangeChange={setCustomDateRange}
                researchMode={researchMode}
                onResearchModeChange={setResearchMode}
                hasGeminiKey={hasGeminiKey}
                isRunning={isRunning}
                validationError={validationError}
                onSubmit={runResearch}
                onLoadDemo={handleLoadDemo}
                onClearWorkspace={handleClearWorkspace}
                showingDemo={Boolean(activeBrief?.isDemo)}
                hasBrief={Boolean(activeBrief)}
              />

              {activeBrief?.isDemo && !isRunning && settings.showDemoBanner && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-[10px] border border-[#DCE5F2] bg-[#F5F8FF] px-4 py-2 text-[12px] text-[#0B234B]"
                >
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#175CD3]" />
                  <span>
                    <strong>Demo Fixture</strong> — Pre-verified sample trace, metrics, sources, and
                    report shown below, separate from your live SQLite history. Submit any topic
                    above for live grounded research.
                  </span>
                </div>
              )}

              <ResearchProgressPanel
                stages={stages}
                elapsedSeconds={elapsedSeconds}
                sourcesCount={sourcesCount}
                isRunning={isRunning}
                isDemo={Boolean(activeBrief?.isDemo)}
                hasBrief={Boolean(activeBrief)}
              />

              <MetricsRow
                sourcesRetrieved={activeBrief?.metrics.sourcesRetrieved || 0}
                claimsAnalysed={activeBrief?.metrics.claimsAnalysed || 0}
                claimsVerified={activeBrief?.metrics.claimsVerified || 0}
                needsReview={activeBrief?.metrics.needsReview || 0}
                isLoading={isRunning}
                isDemo={Boolean(activeBrief?.isDemo)}
              />

              <BriefPreview
                brief={activeBrief}
                isRunning={isRunning}
                error={pipelineError}
                onRetry={() => {
                  if (lastRequestRef.current) {
                    runResearch(lastRequestRef.current);
                  }
                }}
                onLoadDemo={handleLoadDemo}
                onSelectCitation={setInspectedSource}
                onQuickPrompt={(promptTopic) => {
                  setTopic(promptTopic);
                  setValidationError(null);
                }}
                onNavigate={setActiveNav}
              />
            </div>
          )}

          {activeNav === 'briefs' && (
            <div className="mx-auto max-w-[1160px]">
              <BriefsHistoryPage
                savedBriefs={savedBriefs}
                demoBrief={DEMO_INDIA_EV_BRIEF}
                onOpenBrief={handleOpenBrief}
                onDeleteBrief={handleDeleteBrief}
                onNavigate={setActiveNav}
              />
            </div>
          )}

          {activeNav === 'sources' && (
            <div className="mx-auto max-w-[1160px]">
              <SourceLibraryPage
                activeBrief={activeBrief}
                savedBriefs={savedBriefs}
                onSelectSource={setInspectedSource}
              />
            </div>
          )}

          {activeNav === 'fact-checks' && (
            <div className="mx-auto max-w-[1160px]">
              <FactChecksPage
                activeBrief={activeBrief}
                onSelectSource={setInspectedSource}
              />
            </div>
          )}

          {activeNav === 'evaluations' && (
            <div className="mx-auto max-w-[1160px]">
              <EvaluationsPage
                latestRun={latestEval}
                historyRuns={evalHistory}
                hasGeminiKey={hasGeminiKey}
                onRunEvaluation={handleRunEvaluation}
                isEvaluating={isEvaluating}
                evalError={evalError}
              />
            </div>
          )}

          {activeNav === 'settings' && (
            <div className="mx-auto max-w-[1160px]">
              <SettingsPage
                settings={settings}
                hasGeminiKey={hasGeminiKey}
                onSaveSettings={handleSaveSettings}
              />
            </div>
          )}

          {activeNav === 'help' && (
            <div className="mx-auto max-w-[1160px]">
              <HelpDocsPage />
            </div>
          )}
        </main>
      </div>

      <CitationDrawer
        source={inspectedSource}
        claims={activeBrief?.claims || []}
        onClose={() => setInspectedSource(null)}
      />
    </div>
  );
}
