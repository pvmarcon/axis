import {
  BookOpen,
  Clock,
  Inbox,
  Layers,
  Menu,
  Moon,
  Search,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { AxisMark } from './Artwork';
import { useUIStore, type ViewName } from '../store/useUIStore';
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
    timerRemainingSec,
    startTimer,
    pauseTimer,
  } = useUIStore();

  const currentSubject = data.subjects.find((s) => s.id === activeSubjectId) ?? data.subjects[0];
  const currentTopic = data.topics.find((t) => t.id === activeTopicId) ?? data.topics[0];

  const pageTitles: Record<ViewName, string> = {
    today: 'Hoje',
    inbox: 'Inbox',
    reviews: 'Revisões',
    schedule: 'Prazos',
    stats: 'Constância',
    subject: currentSubject?.name ?? 'Matérias',
    topic: currentTopic?.title ?? 'Tópico',
  };

  return (
    <>
      {/* Mobile Header */}
      <header
        className="md:hidden min-h-14 px-3.5 flex items-center justify-between border-b ax-hairline sticky top-0 z-20 safe-top"
        style={{ background: 'var(--ax-header)', backdropFilter: 'blur(15px)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Abrir menu"
            className="w-8 h-8 rounded-full flex items-center justify-center ax-text-heading hover:bg-[var(--ax-ghost)] shrink-0"
          >
            <Menu className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <span className="font-serif-editorial text-[17px] ax-text-pure truncate">{pageTitles[view]}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="w-8 h-8 rounded-full flex items-center justify-center ax-text-muted hover:text-[var(--ax-text-pure)]"
          >
            <Search className="w-4 h-4" strokeWidth={1.4} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 rounded-full flex items-center justify-center ax-text-muted hover:text-[var(--ax-text-pure)]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" strokeWidth={1.4} /> : <Moon className="w-4 h-4" strokeWidth={1.4} />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" onClick={() => setMobileDrawerOpen(false)} />
          <div className="relative w-[276px] max-w-[84vw] h-full ax-sidebar border-r flex flex-col ax-reveal safe-top safe-bottom">
            <div className="h-14 px-4 flex items-center justify-between border-b ax-hairline">
              <div className="flex items-center gap-2">
                <AxisMark className="w-4 h-4 ax-text-pure" />
                <span className="font-serif-editorial text-[18px] ax-text-pure">Axis</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center ax-text-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-5">
              <div className="space-y-0.5">
                {(
                  [
                    ['today', 'Hoje'],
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
                    className={`ax-nav-link w-full h-10 px-3 flex items-center text-sm ${view === id ? 'is-active' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div>
                <div className="px-3 mb-2 text-[11px] uppercase tracking-[0.06em] ax-text-faint">Matérias</div>
                <div className="space-y-0.5">
                  {data.subjects.length > 0 ? (
                    data.subjects.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => goToView('subject', { subjectId: sub.id })}
                        className="ax-nav-link w-full h-9 px-3 flex items-center justify-between text-[13.5px]"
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
                      className="ax-nav-link w-full h-9 px-3 flex items-center text-xs ax-text-faint"
                    >
                      + Primeira matéria
                    </button>
                  )}
                </div>
              </div>
            </div>
            {data.settings.userName && (
              <div className="px-4 py-2.5 border-t ax-hairline flex items-center justify-between text-xs">
                <span className="ax-text-muted truncate">{data.settings.userName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    useUIStore.getState().setForceAuthScreen(true);
                  }}
                  className="text-[11px] ax-text-faint hover:text-[var(--ax-text-pure)]"
                >
                  Conta
                </button>
              </div>
            )}
            <div className="p-4 border-t ax-hairline flex items-center justify-between">
              <div>
                <div className="text-[11px] ax-text-muted">Modo foco</div>
                <div className="font-mono-code text-base ax-text-pure">{formatClock(timerRemainingSec)}</div>
              </div>
              <button
                type="button"
                onClick={() => (timerRunning ? pauseTimer() : startTimer())}
                className="ax-pill-primary h-8 px-4 text-xs"
              >
                {timerRunning ? 'Pausar' : 'Iniciar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 min-h-14 border-t ax-hairline flex items-center justify-around px-1 z-20 safe-bottom"
        style={{ background: 'var(--ax-header)', backdropFilter: 'blur(15px)' }}
      >
        {(
          [
            { id: 'today', label: 'Hoje', icon: Clock },
            { id: 'subject', label: 'Matérias', icon: BookOpen },
            { id: 'reviews', label: 'Revisões', icon: Layers },
            { id: 'stats', label: 'Constância', icon: TrendingUp },
            { id: 'inbox', label: 'Inbox', icon: Inbox },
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
              className="flex flex-col items-center gap-0.5 text-[10.5px] transition-colors px-2"
              style={{ color: active ? 'var(--ax-text-pure)' : 'var(--ax-text-muted)' }}
            >
              <Icon className="w-4 h-4" strokeWidth={1.4} />
              {item.label}
            </button>
          );
        })}
      </nav>
    </>
  );
}
