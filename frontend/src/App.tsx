import { useEffect } from 'react';
import { RotateCcw } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './lib/api';
import { ATMOSPHERES, type AtmosphereKey } from './lib/atmospheres';
import { TIMER_MODES, useUIStore } from './store/useUIStore';
import { Sidebar } from './components/Sidebar';
import { MobileShell } from './components/MobileShell';
import { PageSkeleton } from './components/Skeletons';
import { CommandPalette } from './components/CommandPalette';
import { Modals } from './components/Modals';
import { TodayPage } from './pages/TodayPage';
import { SubjectPage } from './pages/SubjectPage';
import { TopicWorkspacePage } from './pages/TopicWorkspacePage';
import { ReviewsPage } from './pages/ReviewsPage';
import { InboxPage } from './pages/InboxPage';
import { SchedulePage } from './pages/SchedulePage';
import { StatsPage } from './pages/StatsPage';

function formatClock(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

export default function App() {
  const qc = useQueryClient();
  const {
    theme,
    atmosphere,
    setAtmosphere,
    rerollPhrase,
    view,
    transitioning,
    immersive,
    toggleImmersive,
    toast,
    showToast,
    timerRunning,
    timerModeIndex,
    timerRemainingSec,
    pauseTimer,
    tickTimer,
    setActiveSubjectId,
    setActiveTopicId,
  } = useUIStore();

  const { data, isLoading, error } = useQuery({
    queryKey: ['bootstrap'],
    queryFn: api.bootstrap,
    staleTime: 10_000,
  });

  // Ensure active IDs exist once data arrives
  useEffect(() => {
    if (!data) return;
    if (data.subjects.length && !data.subjects.some((s) => s.id === useUIStore.getState().activeSubjectId)) {
      setActiveSubjectId(data.subjects[0].id);
    }
    if (data.topics.length && !data.topics.some((t) => t.id === useUIStore.getState().activeTopicId)) {
      setActiveTopicId(data.topics[0].id);
    }
  }, [data, setActiveSubjectId, setActiveTopicId]);

  // Persistent Focus Timer interval — logs completed sessions to Go SQLite!
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(async () => {
      const result = tickTimer();
      if (result.completed) {
        try {
          await api.logSession({
            topicId: result.topicId,
            durationMin: result.loggedMin,
            mode: result.modeName,
          });
          await qc.invalidateQueries({ queryKey: ['bootstrap'] });
          showToast(`Sessão de ${result.loggedMin} min salva no histórico`);
        } catch {
          showToast('Sessão concluída');
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, tickTimer, qc, showToast]);

  const totalSec = TIMER_MODES[timerModeIndex].seconds;
  const elapsedPct = Math.min(100, Math.max(2, ((totalSec - timerRemainingSec) / totalSec) * 100));

  return (
    <div
      id="axis-app"
      data-theme={theme}
      data-atmosphere={atmosphere}
      data-focus={timerRunning ? 'active' : 'idle'}
      data-immersive={immersive ? 'true' : 'false'}
      className="flex min-h-screen w-full text-[14px]"
    >
      {/* Top Focus Progress Beam */}
      <div id="focus-progress-track">
        <div id="focus-progress-bar" style={{ width: `${elapsedPct}%` }} />
      </div>

      {/* Ambient Focus Wash */}
      <div id="focus-ambient-layer" />

      {/* Floating Focus Mode Pill */}
      {timerRunning && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-40 ax-glass rounded-full pl-3.5 pr-2 py-1.5 flex items-center gap-2.5 ax-reveal">
          <span className="flex items-center gap-2 text-xs">
            <span className="relative flex h-2 w-2">
              <span
                className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                style={{ background: 'var(--atmo-accent-light)' }}
              />
              <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: 'var(--atmo-accent-light)' }} />
            </span>
            <span className="ax-text-muted hidden sm:inline">Modo foco</span>
            <span className="font-mono-code ax-text-pure">{formatClock(timerRemainingSec)}</span>
          </span>
          <div className="h-3.5 w-[1px] bg-[var(--ax-hairline-strong)] hidden md:block" />
          <button
            type="button"
            onClick={toggleImmersive}
            className="h-6 px-2.5 rounded-full text-[11px] ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)] transition-colors hidden md:inline-flex items-center cursor-pointer"
          >
            {immersive ? 'Mostrar menu' : 'Imersivo'}
          </button>
          <button
            type="button"
            onClick={() => {
              pauseTimer();
              showToast('Modo foco pausado');
            }}
            className="ax-pill-primary h-6 px-2.5 text-[11px]"
          >
            Pausar
          </button>
        </div>
      )}

      {/* Desktop Sidebar */}
      {data && <Sidebar data={data} />}

      {/* Main Content Stage */}
      <div className="flex-1 flex flex-col min-w-0 w-full pb-16 md:pb-0 relative z-10">
        {data && <MobileShell data={data} />}

        {/* Temporary DEV Atmosphere Switcher Strip (in-flow, never covers content) */}
        <div
          className="border-b ax-hairline px-3.5 md:px-10 py-2 flex items-center justify-between gap-2 overflow-x-auto shrink-0"
          style={{ background: 'var(--ax-sidebar)' }}
        >
          <div className="flex items-center gap-1.5 min-w-max">
            <span className="font-mono-code text-[10px] uppercase tracking-wider ax-text-faint mr-1">DEV · Atmosfera</span>
            {(Object.keys(ATMOSPHERES) as AtmosphereKey[]).map((key) => {
              const active = atmosphere === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setAtmosphere(key);
                    showToast(`Atmosfera: ${ATMOSPHERES[key].label}`);
                  }}
                  className="h-6 px-2.5 rounded-full text-[11px] whitespace-nowrap transition-all cursor-pointer"
                  style={{
                    background: active ? 'var(--ax-primary-bg)' : 'transparent',
                    color: active ? 'var(--ax-primary-fg)' : 'var(--ax-text-muted)',
                    fontWeight: active ? 500 : 400,
                  }}
                >
                  {ATMOSPHERES[key].shortLabel}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={rerollPhrase}
            title="Simular reload da frase"
            className="hidden sm:inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11px] ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)] transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
            Nova frase
          </button>
        </div>

        <main className="flex-1 min-w-0 w-full">
          {error ? (
            <div className="max-w-lg mx-auto px-6 py-20 text-center space-y-3">
              <h2 className="font-serif-editorial text-2xl ax-text-pure">Backend indisponível</h2>
              <p className="text-xs ax-text-muted">
                Não foi possível conectar à API Go ({error instanceof Error ? error.message : 'erro de rede'}).
              </p>
            </div>
          ) : isLoading || !data || transitioning ? (
            <PageSkeleton view={view} />
          ) : (
            <div key={view} className="ax-page-enter">
              {view === 'today' && <TodayPage data={data} />}
              {view === 'subject' && <SubjectPage data={data} />}
              {view === 'topic' && <TopicWorkspacePage data={data} />}
              {view === 'reviews' && <ReviewsPage data={data} />}
              {view === 'inbox' && <InboxPage data={data} />}
              {view === 'schedule' && <SchedulePage data={data} />}
              {view === 'stats' && <StatsPage data={data} />}
            </div>
          )}
        </main>
      </div>

      {/* Global Overlays */}
      {data && <CommandPalette data={data} />}
      {data && <Modals data={data} />}

      {/* Subtle Glass Toast */}
      <div
        className={`fixed bottom-20 md:bottom-5 right-5 z-50 ax-glass rounded-full px-4 py-2 text-xs ax-text-heading flex items-center gap-2.5 transition-all duration-200 ${
          toast ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2.5 pointer-events-none'
        }`}
      >
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--atmo-accent-light)' }} />
        <span>{toast ?? ''}</span>
      </div>
    </div>
  );
}
