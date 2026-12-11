import {
  BookOpen,
  Clock,
  LampDesk,
  Layers,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { AxisMark } from './Artwork';
import { SyncIndicator } from './SyncIndicator';
import { TIMER_MODES, useUIStore, type ViewName } from '../store/useUIStore';
import type { BootstrapResponse } from '../lib/types';

function formatClock(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

export function MobileShell({ data }: { data: BootstrapResponse }) {
  const {
    theme,
    toggleTheme,
    view,
    goToView,
    activeSubjectId,
    activeTopicId,
    setCmdOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    timerRunning,
    timerModeIndex,
    timerRemainingSec,
    pomodoroCycle,
    startTimer,
    pauseTimer,
  } = useUIStore();

  const currentSubject = data.subjects.find((s) => s.id === activeSubjectId) ?? data.subjects[0];
  const currentTopic = data.topics.find((t) => t.id === activeTopicId) ?? data.topics[0];

  const pageTitles: Record<ViewName, string> = {
    today: 'Hoje',
    study: 'Sala de estudo',
    inbox: 'Inbox',
    reviews: 'Revisões',
    schedule: 'Prazos',
    stats: 'Constância',
    settings: 'Configurações',
    subject: currentSubject?.name ?? 'Matérias',
    topic: currentTopic?.title ?? 'Tópico',
  };

  return (
    <>
      {/* Mobile Header */}
      <header
        className="ax-mobile-header md:hidden min-h-16 px-4 py-1.5 flex items-center justify-between border-b ax-hairline sticky z-20 safe-top"
        style={{ background: 'var(--ax-header)', backdropFilter: 'blur(15px)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Abrir menu"
            className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center ax-text-heading hover:bg-[var(--ax-ghost)] shrink-0 active:scale-95 transition-transform"
          >
            <Menu className="w-6 h-6" strokeWidth={1.65} />
          </button>
          <span className="font-serif-editorial text-[21px] ax-text-pure truncate">{pageTitles[view]}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            aria-label="Buscar"
            className="w-10 h-10 rounded-full flex items-center justify-center ax-text-muted hover:text-[var(--ax-text-pure)] active:scale-95 transition-transform"
          >
            <Search className="w-5 h-5" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar tema"
            className="w-10 h-10 rounded-full flex items-center justify-center ax-text-muted hover:text-[var(--ax-text-pure)] active:scale-95 transition-transform"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" strokeWidth={1.6} /> : <Moon className="w-5 h-5" strokeWidth={1.6} />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={() => setMobileDrawerOpen(false)} />
          <div className="relative w-[290px] max-w-[85vw] h-full ax-sidebar border-r flex flex-col ax-reveal safe-top safe-bottom">
            <div className="h-16 px-5 flex items-center justify-between border-b ax-hairline">
              <div className="flex items-center gap-2.5">
                <AxisMark className="w-5 h-5 ax-text-pure" />
                <span className="font-serif-editorial text-[20px] ax-text-pure">Axis</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center ax-text-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3.5 space-y-6">
              <div className="space-y-1">
                {(
                  [
                    ['today', 'Hoje'],
                    ['study', 'Sala de estudo'],
                    ['inbox', 'Inbox'],
                    ['reviews', 'Revisões'],
                    ['schedule', 'Prazos'],
                    ['stats', 'Constância'],
                  ] as [ViewName, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => goToView(id)}
                    className={`ax-nav-link w-full h-11 px-3.5 flex items-center text-[15px] ${view === id ? 'is-active' : ''}`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => goToView('settings')}
                  className={`ax-nav-link w-full h-11 px-3.5 flex items-center gap-2.5 text-[15px] ${view === 'settings' ? 'is-active' : ''}`}
                >
                  <Settings className="w-4 h-4" strokeWidth={1.6} />
                  Configurações
                </button>
              </div>
              <div>
                <div className="px-3.5 mb-2 text-[11.5px] uppercase tracking-[0.06em] ax-text-faint">Matérias</div>
                <div className="space-y-1">
                  {data.subjects.length > 0 ? (
                    data.subjects.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => goToView('subject', { subjectId: sub.id })}
                        className="ax-nav-link w-full h-10 px-3.5 flex items-center justify-between text-[14.5px]"
                      >
                        <span className="truncate">{sub.name}</span>
                      </button>
                    ))
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        useUIStore.getState().setModal({ type: 'new-subject' });
                      }}
                      className="ax-nav-link w-full h-10 px-3.5 flex items-center text-[13.5px] ax-text-faint"
                    >
                      + Primeira matéria
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t ax-hairline flex items-center justify-between gap-2 text-[13px]">
              <div className="min-w-0">
                {data.settings.userName && <div className="ax-text-muted truncate leading-tight">{data.settings.userName}</div>}
                <SyncIndicator onManualSync={() => goToView('settings')} />
              </div>
              <button
                type="button"
                onClick={() => goToView('settings')}
                className="text-xs ax-text-faint hover:text-[var(--ax-text-pure)] shrink-0"
              >
                Ajustes
              </button>
            </div>
            <div className="p-5 border-t ax-hairline flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => useUIStore.getState().cycleTimerMode()}
                className="text-left cursor-pointer"
              >
                <div className="text-xs ax-text-muted">
                  {TIMER_MODES[timerModeIndex].name}
                  {!TIMER_MODES[timerModeIndex].isBreak ? ` · Ciclo ${pomodoroCycle}/4` : ' · Descanso'}
                </div>
                <div className="font-mono-code text-lg ax-text-pure">{formatClock(timerRemainingSec)}</div>
              </button>
              <button
                type="button"
                onClick={() => (timerRunning ? pauseTimer() : startTimer())}
                className="ax-pill-primary h-9 px-4 text-xs"
              >
                {timerRunning ? 'Pausar' : 'Iniciar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 min-h-[72px] py-2 border-t ax-hairline flex items-center justify-around px-1 z-20 safe-bottom"
        style={{ background: 'var(--ax-header)', backdropFilter: 'blur(15px)' }}
      >
        {(
          [
            { id: 'today', label: 'Hoje', icon: Clock },
            { id: 'subject', label: 'Matérias', icon: BookOpen },
            { id: 'study', label: 'Sala', icon: LampDesk },
            { id: 'reviews', label: 'Revisões', icon: Layers },
            { id: 'stats', label: 'Constância', icon: TrendingUp },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = view === item.id || (item.id === 'subject' && view === 'topic');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                item.id === 'subject'
                  ? goToView('subject', { subjectId: activeSubjectId || data.subjects[0]?.id })
                  : goToView(item.id)
              }
              className="flex flex-col items-center justify-center gap-1.5 text-[12px] transition-colors px-2 py-1 min-w-[60px] active:scale-95"
              style={{ color: active ? 'var(--ax-text-pure)' : 'var(--ax-text-muted)' }}
            >
              <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 1.85 : 1.55} />
              <span className={active ? 'font-medium' : 'font-normal'}>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
