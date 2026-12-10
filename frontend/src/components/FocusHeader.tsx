import { Maximize2, Minimize2, Pause, RotateCcw } from 'lucide-react';
import { TIMER_MODES, useUIStore } from '../store/useUIStore';
import type { BootstrapResponse } from '../lib/types';

function formatClock(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

/** Crisp circumflex chevron (Font Awesome fa-angle-up style ^) */
function CircumflexChevron({ rotated }: { rotated: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        rotated ? 'rotate-180' : 'rotate-0'
      }`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 15l6-6 6 6" />
    </svg>
  );
}

export function FocusHeader({ data }: { data: BootstrapResponse }) {
  const {
    timerRunning,
    timerModeIndex,
    timerRemainingSec,
    timerTopicId,
    pomodoroCycle,
    focusBarCollapsed,
    toggleFocusBarCollapsed,
    immersive,
    toggleImmersive,
    selectTimerMode,
    pauseTimer,
    resetTimer,
    showToast,
  } = useUIStore();

  const activeMode = TIMER_MODES[timerModeIndex];
  const totalSec = activeMode.seconds;
  const elapsedPct = Math.min(100, Math.max(1.5, ((totalSec - timerRemainingSec) / totalSec) * 100));

  const activeTopic = data.topics.find((t) => t.id === timerTopicId);
  const activeSubject = activeTopic ? data.subjects.find((s) => s.id === activeTopic.subjectId) : undefined;
  const labelTitle = activeMode.isBreak ? activeMode.name : activeTopic?.title ?? 'Foco livre';

  return (
    <div
      id="focus-top-header"
      aria-hidden={!timerRunning}
      className="sticky top-0 z-40 w-full overflow-hidden shrink-0"
      style={{
        height: 'var(--ax-focus-bar-h, 0px)',
        paddingTop: timerRunning ? 'env(safe-area-inset-top, 0px)' : '0px',
        opacity: timerRunning ? 1 : 0,
        pointerEvents: timerRunning ? 'auto' : 'none',
        background: 'var(--ax-focus-header-bg)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        borderBottom: timerRunning ? '1px solid var(--ax-hairline-strong)' : '1px solid transparent',
        transition:
          'height 0.38s cubic-bezier(0.22, 1, 0.36, 1), padding-top 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease, border-color 0.28s ease',
      }}
    >
      <div className="relative w-full h-full px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
        {focusBarCollapsed ? (
          /* Slim Collapsed Header (36px) */
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-2 w-2 shrink-0">
                <span
                  className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-70"
                  style={{ background: 'var(--atmo-accent-light)' }}
                />
                <span
                  className="relative inline-flex rounded-full h-2 w-2"
                  style={{ background: 'var(--atmo-accent-light)' }}
                />
              </span>
              <span className="font-mono-code text-[12.5px] ax-text-pure tracking-tight shrink-0">
                {formatClock(timerRemainingSec)}
              </span>
              <span className="text-[11.5px] ax-text-muted truncate">{labelTitle}</span>
              {!activeMode.isBreak && (
                <span className="hidden sm:inline font-mono-code text-[10.5px] ax-text-faint shrink-0">
                  · {pomodoroCycle}/4
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  pauseTimer();
                  showToast('Modo foco pausado');
                }}
                aria-label="Pausar modo foco"
                className="h-6 px-2.5 rounded-full text-[11px] ax-pill-ghost"
                style={{ border: '1px solid var(--ax-hairline)' }}
              >
                Pausar
              </button>
              <button
                type="button"
                onClick={toggleFocusBarCollapsed}
                aria-label="Expandir barra de foco"
                title="Expandir"
                className="w-7 h-7 rounded-full flex items-center justify-center ax-text-muted hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)] transition-colors cursor-pointer"
              >
                <CircumflexChevron rotated={true} />
              </button>
            </div>
          </>
        ) : (
          /* Full Editorial Focus Header (60px) — inspired by dark capsule topbar */
          <>
            {/* Left: Status + Active Topic */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span
                  className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                  style={{ background: 'var(--atmo-accent-light)' }}
                />
                <span
                  className="relative inline-flex rounded-full h-2.5 w-2.5"
                  style={{ background: 'var(--atmo-accent-light)' }}
                />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[13px] sm:text-[13.5px] font-medium ax-text-pure truncate">
                    {labelTitle}
                  </span>
                  {!activeMode.isBreak && activeSubject && (
                    <span className="hidden lg:inline text-[11.5px] ax-text-faint truncate">
                      · {activeSubject.name}
                    </span>
                  )}
                </div>
                <div className="text-[11px] ax-text-muted leading-none mt-0.5 hidden sm:block">
                  {activeMode.isBreak
                    ? 'Descanso · não soma na meta diária'
                    : `${activeMode.name} · Ciclo ${pomodoroCycle}/4`}
                </div>
              </div>
            </div>

            {/* Center: Segmented Mode Capsule (desktop) + Countdown */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div
                className="hidden md:flex items-center p-1 rounded-full"
                style={{
                  background: 'var(--ax-ghost)',
                  border: '1px solid var(--ax-hairline)',
                }}
              >
                {TIMER_MODES.map((m, idx) => {
                  const active = idx === timerModeIndex;
                  return (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => selectTimerMode(idx, true)}
                      className={`h-7 px-3 rounded-full text-[11.5px] transition-all cursor-pointer ${
                        active
                          ? 'ax-text-pure font-medium'
                          : 'ax-text-muted hover:text-[var(--ax-text-heading)]'
                      }`}
                      style={
                        active
                          ? {
                              background: 'var(--ax-ghost-active)',
                              border: '1px solid var(--ax-hairline-strong)',
                            }
                          : { border: '1px solid transparent' }
                      }
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div
                className="h-9 px-3.5 rounded-full flex items-center gap-2 font-mono-code text-[15px] sm:text-[16px] tracking-tight ax-text-pure"
                style={{
                  background: 'var(--ax-ghost)',
                  border: '1px solid var(--ax-hairline-strong)',
                }}
              >
                {formatClock(timerRemainingSec)}
              </div>
            </div>

            {/* Right: Circular & Capsule Controls + Caret Up (^) */}
            <div className="flex items-center justify-end gap-1.5 sm:gap-2 flex-1 shrink-0">
              <button
                type="button"
                onClick={toggleImmersive}
                title={immersive ? 'Mostrar menu lateral' : 'Modo imersivo'}
                className="hidden md:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs ax-pill-ghost"
                style={{ border: '1px solid var(--ax-hairline)' }}
              >
                {immersive ? (
                  <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                )}
                <span className="hidden xl:inline">{immersive ? 'Menu' : 'Imersivo'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  resetTimer();
                  showToast('Cronômetro reiniciado');
                }}
                aria-label="Reiniciar cronômetro"
                title="Reiniciar"
                className="hidden sm:inline-flex w-9 h-9 rounded-full items-center justify-center ax-pill-ghost"
                style={{ border: '1px solid var(--ax-hairline)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>

              <button
                type="button"
                onClick={() => {
                  pauseTimer();
                  showToast('Modo foco pausado');
                }}
                className="ax-pill-primary h-9 px-3.5 text-xs"
              >
                <Pause className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span className="hidden xs:inline sm:inline">Pausar</span>
              </button>

              <button
                type="button"
                onClick={toggleFocusBarCollapsed}
                aria-label="Recolher barra de foco"
                title="Recolher cabeçalho"
                className="w-9 h-9 rounded-full flex items-center justify-center ax-pill-ghost shrink-0"
                style={{ border: '1px solid var(--ax-hairline)' }}
              >
                <CircumflexChevron rotated={false} />
              </button>
            </div>
          </>
        )}

        {/* Bottom Progress Hairline Beam */}
        <div
          className="absolute bottom-0 left-0 right-0 h-[2px] pointer-events-none"
          style={{ background: 'var(--ax-hairline)' }}
        >
          <div
            className="h-full transition-[width] duration-1000 ease-linear"
            style={{
              width: `${elapsedPct}%`,
              background: 'linear-gradient(90deg, transparent 0%, var(--atmo-accent-light) 70%, var(--ax-text-pure) 100%)',
              boxShadow: '0 0 10px var(--atmo-accent-light)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
