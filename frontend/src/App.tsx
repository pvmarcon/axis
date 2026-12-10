import { useCallback, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasRemoteServer, subscribeRemoteData, syncWithServer } from './lib/api';
import { readLocalDB } from './lib/offlineStore';
import { useFluidScroll } from './lib/useFluidScroll';
import { detectLiveWeatherContext } from './lib/weather';
import { TIMER_MODES, useUIStore } from './store/useUIStore';
import { Sidebar } from './components/Sidebar';
import { MobileShell } from './components/MobileShell';
import { PageSkeleton } from './components/Skeletons';
import { CommandPalette } from './components/CommandPalette';
import { Modals } from './components/Modals';
import { SplashScreen } from './components/SplashScreen';
import { AuthScreen } from './components/AuthScreen';
import { TodayPage } from './pages/TodayPage';
import { SubjectPage } from './pages/SubjectPage';
import { TopicWorkspacePage } from './pages/TopicWorkspacePage';
import { ReviewsPage } from './pages/ReviewsPage';
import { InboxPage } from './pages/InboxPage';
import { SchedulePage } from './pages/SchedulePage';
import { StatsPage } from './pages/StatsPage';
import { SettingsPage } from './pages/SettingsPage';

function formatClock(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

export default function App() {
  const qc = useQueryClient();
  const {
    theme,
    atmosphere,
    setWeatherContext,
    splashDone,
    setSplashDone,
    forceAuthScreen,
    setForceAuthScreen,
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

  useFluidScroll(`${view}-${transitioning ? '1' : '0'}`);

  const { data } = useQuery({
    queryKey: ['bootstrap'],
    queryFn: api.bootstrap,
    initialData: readLocalDB,
    staleTime: 0,
  });

  // Push merged remote state directly into React Query cache whenever background sync completes
  useEffect(() => {
    return subscribeRemoteData((merged) => {
      qc.setQueryData(['bootstrap'], merged);
    });
  }, [qc]);

  // Automatic bidirectional sync: on launch, reconnect, app foreground, and periodic poll
  useEffect(() => {
    const triggerSync = (force = false) => {
      if (!hasRemoteServer()) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void syncWithServer(force);
    };

    triggerSync(false);

    const onOnline = () => {
      triggerSync(true);
    };
    const onFocus = () => {
      triggerSync(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSync(false);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        triggerSync(false);
      }
    }, 20_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(intervalId);
    };
  }, []);

  // Sync native mobile status bar with dark/light theme when running via Capacitor
  useEffect(() => {
    import('@capacitor/status-bar')
      .then(({ StatusBar, Style }) => {
        StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {});
        StatusBar.setBackgroundColor({ color: theme === 'dark' ? '#0a0a0a' : '#ffffff' }).catch(() => {});
      })
      .catch(() => {});
  }, [theme]);

  // Automatic real-time clock & Open-Meteo weather atmosphere (refreshes every 15 min)
  useEffect(() => {
    let active = true;
    const syncWeather = async () => {
      const ctx = await detectLiveWeatherContext();
      if (active) setWeatherContext(ctx.atmosphere, ctx.conditionLabel);
    };
    syncWeather();
    const id = setInterval(syncWeather, 15 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [setWeatherContext]);

  // Keep active subject/topic IDs valid against synced data
  useEffect(() => {
    if (!data) return;
    if (data.subjects.length && !data.subjects.some((s) => s.id === useUIStore.getState().activeSubjectId)) {
      setActiveSubjectId(data.subjects[0].id);
    }
    if (data.topics.length && !data.topics.some((t) => t.id === useUIStore.getState().activeTopicId)) {
      setActiveTopicId(data.topics[0].id);
    }
  }, [data, setActiveSubjectId, setActiveTopicId]);

  // Persistent Focus Timer interval — saves completed sessions locally and syncs automatically
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(async () => {
      const result = tickTimer();
      if (result.completed) {
        try {
          await api.logSession({
            topicId: result.topicId || undefined,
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

  const handleSplashComplete = useCallback(() => {
    setSplashDone(true);
  }, [setSplashDone]);

  const totalSec = TIMER_MODES[timerModeIndex].seconds;
  const elapsedPct = Math.min(100, Math.max(2, ((totalSec - timerRemainingSec) / totalSec) * 100));
  const needsAuth = forceAuthScreen || !data.settings.onboarded;

  return (
    <div
      id="axis-app"
      data-theme={theme}
      data-atmosphere={atmosphere}
      data-focus={timerRunning ? 'active' : 'idle'}
      data-immersive={immersive ? 'true' : 'false'}
      className="flex min-h-screen w-full text-[14px]"
    >
      {/* Initial Splash Screen (Web + Mobile) */}
      {!splashDone && <SplashScreen onComplete={handleSplashComplete} />}

      {/* Auth / Simplified Signup Flow after Splash */}
      {splashDone && needsAuth ? (
        <AuthScreen
          initialName={data.settings.userName ?? ''}
          onAuthenticated={() => setForceAuthScreen(false)}
        />
      ) : (
        <>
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
          <Sidebar data={data} />

          {/* Main Content Stage */}
          <div className="flex-1 flex flex-col min-w-0 w-full pb-24 md:pb-0 relative z-10">
            <MobileShell data={data} />

            <main className="flex-1 min-w-0 w-full">
              {transitioning ? (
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
                  {view === 'settings' && <SettingsPage data={data} />}
                </div>
              )}
            </main>
          </div>

          {/* Global Overlays */}
          <CommandPalette data={data} />
          <Modals data={data} />
        </>
      )}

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
