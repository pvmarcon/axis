import {
  Calendar,
  Clock,
  Inbox,
  LampDesk,
  Layers,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { AxisMark } from './Artwork';
import { SyncIndicator } from './SyncIndicator';
import { TIMER_MODES, useUIStore, type ViewName } from '../store/useUIStore';
import type { BootstrapResponse } from '../lib/types';

function formatClock(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

export function Sidebar({ data }: { data: BootstrapResponse }) {
  const {
    theme,
    toggleTheme,
    view,
    goToView,
    activeSubjectId,
    setCmdOpen,
    setModal,
    timerRunning,
    timerModeIndex,
    timerRemainingSec,
    timerTopicId,
    pomodoroCycle,
    startTimer,
    pauseTimer,
    resetTimer,
    cycleTimerMode,
    showToast,
  } = useUIStore();

  const dueCount = data.flashcards.filter((f) => f.due).length;
  const todayPending = data.topics.filter((t) => t.todayQueue && !t.doneToday).length;
  const activeTimerTopic = data.topics.find((t) => t.id === timerTopicId);

  const navItems: { id: ViewName; label: string; icon: typeof Clock; badge?: number; bright?: boolean }[] = [
    { id: 'today', label: 'Hoje', icon: Clock, badge: todayPending },
    { id: 'study', label: 'Sala', icon: LampDesk },
    { id: 'inbox', label: 'Inbox', icon: Inbox, badge: data.inbox.length },
    { id: 'reviews', label: 'Revisões', icon: Layers, badge: dueCount, bright: dueCount > 0 },
    { id: 'schedule', label: 'Prazos', icon: Calendar },
    { id: 'stats', label: 'Constância', icon: TrendingUp },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ];

  const handleToggleTimer = () => {
    if (timerRunning) {
      pauseTimer();
      showToast('Modo foco pausado');
    } else {
      startTimer();
      showToast('Modo foco ativado');
    }
  };

  return (
    <aside
      id="desktop-sidebar"
      className="ax-sidebar hidden md:flex flex-col w-[244px] shrink-0 border-r sticky select-none z-10"
    >
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between focus-dim">
        <button type="button" onClick={() => goToView('today')} className="flex items-center gap-2.5 text-left group cursor-pointer">
          <AxisMark className="w-5 h-5 ax-text-pure transition-transform duration-300 group-hover:rotate-45" />
          <span className="font-serif-editorial text-[19px] tracking-[-0.015em] ax-text-pure">Axis</span>
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          title="Alternar tema"
          className="w-8 h-8 rounded-full flex items-center justify-center ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)] transition-all active:scale-90 cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" strokeWidth={1.4} /> : <Moon className="w-4 h-4" strokeWidth={1.4} />}
        </button>
      </div>

      {/* Search + Quick Add */}
      <div className="px-4 pb-4 flex items-center gap-2 focus-dim">
        <button
          type="button"
          onClick={() => setCmdOpen(true)}
          className="flex-1 h-8 px-3 rounded-full flex items-center justify-between text-xs ax-text-muted hover:text-[var(--ax-text-heading)] transition-all active:scale-[0.98] cursor-pointer"
          style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5" strokeWidth={1.4} />
            Buscar
          </span>
          <span className="font-mono-code text-[10px] ax-text-faint">⌘K</span>
        </button>
        <button
          type="button"
          onClick={() => setModal({ type: 'quick-capture' })}
          title="Captura rápida"
          className="w-8 h-8 rounded-full flex items-center justify-center ax-pill-ghost shrink-0"
          style={{ border: '1px solid var(--ax-hairline)' }}
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="px-3 space-y-0.5 focus-dim">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => goToView(item.id)}
              className={`ax-nav-link w-full h-9 px-3 flex items-center justify-between text-[13.5px] ${active ? 'is-active' : ''}`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4" strokeWidth={1.4} />
                {item.label}
              </span>
              {typeof item.badge === 'number' && (
                <span className={`font-mono-code text-[11px] ${item.bright ? 'ax-text-heading' : 'ax-text-faint'}`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Subjects */}
      <div className="mt-7 px-3 flex-1 overflow-y-auto focus-dim">
        <div className="px-3 mb-2 flex items-center justify-between">
          <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint">Matérias</span>
          <button
            type="button"
            onClick={() => setModal({ type: 'new-subject' })}
            title="Nova matéria"
            className="ax-text-faint hover:text-[var(--ax-text-pure)] transition-colors p-0.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
        <div className="space-y-0.5">
          {data.subjects.length > 0 ? (
            data.subjects.map((sub) => {
              const pct = sub.topicCount ? Math.round((sub.doneCount / sub.topicCount) * 100) : 0;
              const active = (view === 'subject' || view === 'topic') && activeSubjectId === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => goToView('subject', { subjectId: sub.id })}
                  className={`ax-nav-link w-full h-9 px-3 flex items-center justify-between text-[13.5px] ${active ? 'is-active' : ''}`}
                >
                  <span className="truncate">{sub.name}</span>
                  <span className="font-mono-code text-[11px] ax-text-faint ml-2">{pct}%</span>
                </button>
              );
            })
          ) : (
            <button
              type="button"
              onClick={() => setModal({ type: 'new-subject' })}
              className="ax-nav-link w-full h-9 px-3 flex items-center gap-2 text-xs ax-text-faint"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
              Adicionar primeira matéria
            </button>
          )}
        </div>
      </div>

      {/* Quiet Account & Sync Strip */}
      <div className="px-4 py-2.5 border-t ax-hairline flex items-center justify-between gap-2 text-xs focus-dim">
        <div className="min-w-0">
          {data.settings.userName && <div className="ax-text-muted truncate leading-tight">{data.settings.userName}</div>}
          <SyncIndicator onManualSync={() => goToView('settings')} />
        </div>
        <button
          type="button"
          onClick={() => goToView('settings')}
          className="text-[11px] ax-text-faint hover:text-[var(--ax-text-pure)] transition-colors cursor-pointer shrink-0"
        >
          Ajustes
        </button>
      </div>

      {/* Focus Timer Dock */}
      <div id="timer-dock" className="p-4 border-t ax-hairline">
        <div className="flex items-center justify-between mb-2 gap-2">
          <span className="flex items-center gap-2 min-w-0 text-[12px] ax-text-muted">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 transition-all ${timerRunning ? 'animate-pulse' : ''}`}
              style={{ background: timerRunning ? 'var(--atmo-accent-light)' : 'var(--ax-text-faint)' }}
            />
            <span className="truncate">
              {TIMER_MODES[timerModeIndex].isBreak ? TIMER_MODES[timerModeIndex].name : activeTimerTopic?.title ?? 'Foco livre'}
            </span>
          </span>
          <button
            type="button"
            onClick={cycleTimerMode}
            title="Trocar ciclo (25m / 50m / 5m / 15m)"
            className="font-mono-code text-[11px] ax-text-faint hover:text-[var(--ax-text-heading)] transition-colors cursor-pointer shrink-0"
          >
            {TIMER_MODES[timerModeIndex].label}
            {!TIMER_MODES[timerModeIndex].isBreak ? ` · ${pomodoroCycle}/4` : ''}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-mono-code text-[20px] font-normal tracking-tight ax-text-pure">
            {formatClock(timerRemainingSec)}
          </span>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={handleToggleTimer} className="ax-pill-primary h-7 px-3 text-[12px]">
              {timerRunning ? 'Pausar' : 'Iniciar'}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              title="Reiniciar"
              className="w-7 h-7 rounded-full flex items-center justify-center ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)] transition-all active:rotate-[-90deg] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.4} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
