import { useCallback, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasRemoteServer, subscribeRemoteData, syncWithServer } from './lib/api';
import { readLocalDB } from './lib/offlineStore';
import { useFluidScroll } from './lib/useFluidScroll';
import { detectLiveWeatherContext } from './lib/weather';
import { useUIStore } from './store/useUIStore';
import { Sidebar } from './components/Sidebar';
import { MobileShell } from './components/MobileShell';
import { FocusHeader } from './components/FocusHeader';
import { PageSkeleton } from './components/Skeletons';
import { CommandPalette } from './components/CommandPalette';
import { Modals } from './components/Modals';
import { SplashScreen } from './components/SplashScreen';
import { AuthScreen } from './components/AuthScreen';
import { TodayPage } from './pages/TodayPage';
import { StudyRoomPage } from './pages/StudyRoomPage';
import { SubjectPage } from './pages/SubjectPage';
import { TopicWorkspacePage } from './pages/TopicWorkspacePage';
import { ReviewsPage } from './pages/ReviewsPage';
import { InboxPage } from './pages/InboxPage';
import { SchedulePage } from './pages/SchedulePage';
import { StatsPage } from './pages/StatsPage';
import { SettingsPage } from './pages/SettingsPage';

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
    toast,
    showToast,
    timerRunning,
    focusBarCollapsed,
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

  // Automatic real-time clock & Open-Meteo weather atmosphere (refreshes every 10 min & on reconnect)
  useEffect(() => {
    let active = true;
    const syncWeather = async () => {
      const ctx = await detectLiveWeatherContext();
      if (active) setWeatherContext(ctx.atmosphere, ctx.conditionLabel);
    };
    void syncWeather();
    const onOnline = () => void syncWeather();
    const onVis = () => {
      if (document.visibilityState === 'visible') void syncWeather();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVis);
    const id = setInterval(() => void syncWeather(), 10 * 60 * 1000);
    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVis);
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

  // Persistent Wall-Clock Focus Timer — accurate even when backgrounded, logs completed sessions & chimes gently
  useEffect(() => {
    if (!timerRunning) {
      document.title = 'Axis';
      return;
    }

    const playChime = () => {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.14);
          gain.gain.setValueAtTime(0.001, now + i * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.14 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.65);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.14);
          osc.stop(now + i * 0.14 + 0.7);
        });
      } catch {
        // ignore audio restriction
      }
    };

    const runTick = async () => {
      const result = tickTimer();
      const rem = useUIStore.getState().timerRemainingSec;
      if (useUIStore.getState().timerRunning) {
        const mm = String(Math.floor(rem / 60)).padStart(2, '0');
        const ss = String(rem % 60).padStart(2, '0');
        document.title = `${mm}:${ss} · Axis`;
      } else {
        document.title = 'Axis';
      }
      if (result.completed) {
        playChime();
        if (result.shouldLog) {
          try {
            await api.logSession({
              topicId: result.topicId || undefined,
              durationMin: result.loggedMin,
              mode: result.modeName,
            });
            await qc.invalidateQueries({ queryKey: ['bootstrap'] });
            showToast(
              `Ciclo ${result.completedCycle}/4 salvo (${result.loggedMin} min) · Próximo: ${result.nextModeLabel}`
            );
          } catch {
            showToast(`Sessão concluída · Próximo: ${result.nextModeLabel}`);
          }
        } else {
          showToast(`Pausa concluída · Pronto para ${result.nextModeLabel}`);
        }
      }
    };

    void runTick();
    const id = setInterval(() => void runTick(), 500);
    const onVis = () => {
      if (document.visibilityState === 'visible') void runTick();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      document.title = 'Axis';
    };
  }, [timerRunning, tickTimer, qc, showToast]);

  const handleSplashComplete = useCallback(() => {
    setSplashDone(true);
  }, [setSplashDone]);

  const needsAuth = forceAuthScreen || !data.settings.onboarded;
  const focusBarState = !timerRunning ? 'hidden' : focusBarCollapsed ? 'slim' : 'full';

  return (
    <div
      id="axis-app"
      data-theme={theme}
      data-atmosphere={atmosphere}
      data-focus={timerRunning ? 'active' : 'idle'}
      data-focus-bar={focusBarState}
      data-immersive={immersive ? 'true' : 'false'}
      className="flex flex-col min-h-screen w-full text-[14px]"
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
          {/* Ambient Focus Wash */}
          <div id="focus-ambient-layer" />

          {/* Full-Width Push-Down Focus Header (expands & collapses smoothly) */}
          <FocusHeader data={data} />

          {/* Main App Shell pushed cleanly beneath FocusHeader */}
          <div className="flex flex-1 min-w-0 w-full">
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
                    {view === 'study' && <StudyRoomPage data={data} />}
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
