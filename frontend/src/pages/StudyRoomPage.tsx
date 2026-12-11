import { useEffect, useState } from 'react';
import { Check, Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { formatMins } from '../lib/atmospheres';
import { ambientAudio, type AmbientSoundKind } from '../lib/ambientAudio';
import type { BootstrapResponse } from '../lib/types';
import { TIMER_MODES, useUIStore } from '../store/useUIStore';
import { StudyDeskArtwork } from '../components/StudyDeskArtwork';
import { WeatherFx } from '../components/WeatherFx';

const STOPWATCH_KEY = 'axis_stopwatch_v1';

interface PersistedStopwatch {
  running: boolean;
  accumulatedSec: number;
  startedAt: number | null;
  subjectId: string;
}

function loadStopwatch(): PersistedStopwatch {
  try {
    const raw = localStorage.getItem(STOPWATCH_KEY);
    if (!raw) return { running: false, accumulatedSec: 0, startedAt: null, subjectId: '' };
    const p = JSON.parse(raw) as Partial<PersistedStopwatch>;
    return {
      running: Boolean(p.running && typeof p.startedAt === 'number'),
      accumulatedSec: typeof p.accumulatedSec === 'number' ? Math.max(0, p.accumulatedSec) : 0,
      startedAt: typeof p.startedAt === 'number' ? p.startedAt : null,
      subjectId: typeof p.subjectId === 'string' ? p.subjectId : '',
    };
  } catch {
    return { running: false, accumulatedSec: 0, startedAt: null, subjectId: '' };
  }
}

function saveStopwatch(sw: PersistedStopwatch) {
  try {
    localStorage.setItem(STOPWATCH_KEY, JSON.stringify(sw));
  } catch {
    // ignore
  }
}

function computeStopwatchSec(sw: PersistedStopwatch): number {
  if (!sw.running || !sw.startedAt) return sw.accumulatedSec;
  return sw.accumulatedSec + Math.max(0, Math.floor((Date.now() - sw.startedAt) / 1000));
}

function formatMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatHHMMSS(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SOUND_OPTIONS: { id: AmbientSoundKind; label: string }[] = [
  { id: 'off', label: 'Silêncio' },
  { id: 'rain', label: 'Chuva' },
  { id: 'room', label: 'Sala' },
  { id: 'warm', label: 'Calma' },
];

export function StudyRoomPage({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const {
    atmosphere,
    weatherLabel,
    immersive,
    toggleImmersive,
    timerRunning,
    timerModeIndex,
    timerRemainingSec,
    timerTopicId,
    pomodoroCycle,
    startTimer,
    pauseTimer,
    resetTimer,
    selectTimerMode,
    showToast,
  } = useUIStore();

  const [clockMode, setClockMode] = useState<'cycles' | 'stopwatch'>(() =>
    loadStopwatch().running || loadStopwatch().accumulatedSec > 0 ? 'stopwatch' : 'cycles'
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => {
    const sw = loadStopwatch();
    if (sw.subjectId) return sw.subjectId;
    const topic = data.topics.find((t) => t.id === timerTopicId);
    return topic?.subjectId ?? '';
  });

  // Wall-clock Stopwatch state
  const [sw, setSw] = useState<PersistedStopwatch>(loadStopwatch);
  const [swDisplaySec, setSwDisplaySec] = useState<number>(() => computeStopwatchSec(loadStopwatch()));
  const [savingSw, setSavingSw] = useState(false);

  // Ambient Soundscape state
  const [sound, setSound] = useState<AmbientSoundKind>(() => ambientAudio.getKind());
  const [showSoundMenu, setShowSoundMenu] = useState(false);

  // Keep stopwatch ticking accurately via wall-clock
  useEffect(() => {
    setSwDisplaySec(computeStopwatchSec(sw));
    if (!sw.running) return;
    const id = setInterval(() => {
      setSwDisplaySec(computeStopwatchSec(sw));
    }, 500);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        setSwDisplaySec(computeStopwatchSec(sw));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [sw]);

  // Update tab title when stopwatch is running and Pomodoro isn't
  useEffect(() => {
    if (!sw.running || timerRunning) return;
    document.title = `${formatHHMMSS(swDisplaySec)} · Sala · Axis`;
    return () => {
      if (!useUIStore.getState().timerRunning) {
        document.title = 'Axis';
      }
    };
  }, [sw.running, swDisplaySec, timerRunning]);

  // Cleanly fade out ambient sound if user leaves study room? Keep playing if they want, or allow toggling anytime.
  const handleSelectSound = (kind: AmbientSoundKind) => {
    ambientAudio.setSound(kind);
    setSound(kind);
    setShowSoundMenu(false);
    if (kind !== 'off') {
      const label = SOUND_OPTIONS.find((o) => o.id === kind)?.label ?? kind;
      showToast(`Som ambiente: ${label}`);
    }
  };

  const activeMode = TIMER_MODES[timerModeIndex];
  const isStudyingNow = clockMode === 'cycles' ? timerRunning : sw.running;
  const cyclePct = Math.min(100, Math.max(1.5, ((activeMode.seconds - timerRemainingSec) / activeMode.seconds) * 100));

  const handleSelectSubject = (subId: string) => {
    setSelectedSubjectId(subId);
    const nextSw = { ...sw, subjectId: subId };
    setSw(nextSw);
    saveStopwatch(nextSw);
    // Also bind first topic of that subject if switching during cycles
    if (subId) {
      const firstTopic = data.topics.find((t) => t.subjectId === subId);
      if (firstTopic && !timerRunning) {
        useUIStore.setState({ timerTopicId: firstTopic.id });
      }
    } else if (!timerRunning) {
      useUIStore.setState({ timerTopicId: '' });
    }
  };

  // Cycle Controls
  const handleToggleCycle = () => {
    if (timerRunning) {
      pauseTimer();
      showToast('Ciclo pausado');
    } else {
      // If stopwatch was running, pause it cleanly
      if (sw.running) handlePauseStopwatch();
      const boundTopic = selectedSubjectId
        ? data.topics.find((t) => t.subjectId === selectedSubjectId)?.id ?? ''
        : '';
      startTimer(boundTopic);
      showToast(activeMode.isBreak ? `${activeMode.name} iniciada` : `Estudo iniciado · ${activeMode.name}`);
    }
  };

  // Stopwatch Controls
  const handleStartStopwatch = () => {
    if (timerRunning) pauseTimer();
    const next: PersistedStopwatch = {
      running: true,
      accumulatedSec: sw.accumulatedSec,
      startedAt: Date.now(),
      subjectId: selectedSubjectId,
    };
    setSw(next);
    saveStopwatch(next);
    showToast('Cronômetro iniciado');
  };

  const handlePauseStopwatch = () => {
    const total = computeStopwatchSec(sw);
    const next: PersistedStopwatch = {
      running: false,
      accumulatedSec: total,
      startedAt: null,
      subjectId: selectedSubjectId,
    };
    setSw(next);
    setSwDisplaySec(total);
    saveStopwatch(next);
  };

  const handleResetStopwatch = () => {
    const next: PersistedStopwatch = {
      running: false,
      accumulatedSec: 0,
      startedAt: null,
      subjectId: selectedSubjectId,
    };
    setSw(next);
    setSwDisplaySec(0);
    saveStopwatch(next);
    showToast('Cronômetro zerado');
  };

  const handleSaveStopwatchSession = async () => {
    const totalSec = computeStopwatchSec(sw);
    const mins = Math.max(1, Math.round(totalSec / 60));
    if (totalSec < 30) {
      showToast('Estude pelo menos 1 minuto para registrar no histórico');
      return;
    }
    setSavingSw(true);
    try {
      const boundTopic = selectedSubjectId
        ? data.topics.find((t) => t.subjectId === selectedSubjectId)?.id
        : undefined;
      await api.logSession({
        subjectId: selectedSubjectId || undefined,
        topicId: boundTopic,
        durationMin: mins,
        mode: 'Sala de Estudo',
      });
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      const reset: PersistedStopwatch = {
        running: false,
        accumulatedSec: 0,
        startedAt: null,
        subjectId: selectedSubjectId,
      };
      setSw(reset);
      setSwDisplaySec(0);
      saveStopwatch(reset);
      showToast(`${formatMins(mins)} registrados na sua constância`);
    } finally {
      setSavingSw(false);
    }
  };

  const studied = data.stats.studiedTodayMin;
  const goal = data.stats.dailyGoalMin;
  const goalPct = Math.min(100, Math.round((studied / Math.max(1, goal)) * 100));
  const selectedSubject = data.subjects.find((s) => s.id === selectedSubjectId);

  return (
    <div className="relative min-h-[calc(100vh-8.5rem)] md:min-h-[calc(100vh-var(--ax-focus-bar-h,0px))] flex flex-col justify-between ax-atmosphere overflow-hidden">
      {/* Subtle Live Classroom Atmosphere */}
      <div className="ax-atmosphere-glow" />
      <WeatherFx atmosphere={atmosphere} />
      <div className="ax-grain" />

      {/* Warm Overhead Lamp Ambient Aura when Actively Studying */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-1000"
        style={{
          opacity: isStudyingNow ? 1 : 0.25,
          background:
            'radial-gradient(560px 380px at 50% 34%, var(--atmo-glow-a), transparent 72%)',
        }}
      />

      {/* Quiet Top Bar */}
      <div className="relative z-10 w-full max-w-[960px] mx-auto px-4 sm:px-8 pt-6 md:pt-8 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.07em] ax-text-muted">
            <span
              className={`w-1.5 h-1.5 rounded-full transition-colors ${isStudyingNow ? 'animate-pulse' : ''}`}
              style={{ background: isStudyingNow ? 'var(--atmo-accent-light)' : 'var(--ax-text-faint)' }}
            />
            <span className="ax-text-heading">Sala de estudo</span>
            <span className="ax-text-faint hidden sm:inline">·</span>
            <span className="hidden sm:inline truncate">{weatherLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 relative">
          {/* Ambient Sound Button */}
          <button
            type="button"
            onClick={() => setShowSoundMenu((v) => !v)}
            className="ax-pill-ghost h-8 px-3 text-xs"
            style={{
              border: sound !== 'off' ? '1px solid var(--ax-hairline-strong)' : '1px solid var(--ax-hairline)',
            }}
          >
            {sound === 'off' ? (
              <VolumeX className="w-3.5 h-3.5 ax-text-muted" strokeWidth={1.5} />
            ) : (
              <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--atmo-accent-light)' }} strokeWidth={1.6} />
            )}
            <span>{SOUND_OPTIONS.find((o) => o.id === sound)?.label}</span>
          </button>

          {showSoundMenu && (
            <div
              className="absolute right-0 top-10 z-30 ax-glass rounded-2xl p-1.5 min-w-[148px] space-y-0.5 ax-reveal"
            >
              {SOUND_OPTIONS.map((opt) => {
                const active = sound === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectSound(opt.id)}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      active ? 'ax-text-pure bg-[var(--ax-ghost-hover)]' : 'ax-text-muted hover:text-[var(--ax-text-heading)] hover:bg-[var(--ax-ghost)]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <Check className="w-3 h-3" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* Fullscreen / Immersive Sidebar Toggle (Desktop) */}
          <button
            type="button"
            onClick={toggleImmersive}
            title={immersive ? 'Mostrar barra lateral' : 'Tela cheia imersiva'}
            className="hidden md:inline-flex ax-pill-ghost h-8 px-3 text-xs"
            style={{ border: '1px solid var(--ax-hairline)' }}
          >
            {immersive ? <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.5} /> : <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.5} />}
            <span>{immersive ? 'Sair' : 'Imersivo'}</span>
          </button>
        </div>
      </div>

      {/* Center Meditative Classroom Stage */}
      <div className="relative z-10 w-full max-w-[680px] mx-auto px-4 sm:px-8 py-4 flex-1 flex flex-col items-center justify-center text-center space-y-6">
        {/* Seated Student Editorial Artwork */}
        <div className="w-full max-w-[380px] sm:max-w-[420px]">
          <StudyDeskArtwork
            active={isStudyingNow}
            isBreak={clockMode === 'cycles' && activeMode.isBreak}
            atmosphere={atmosphere}
          />
        </div>

        {/* Mode Switcher Capsule (Ciclos vs Cronômetro Livre) */}
        <div
          className="inline-grid grid-cols-2 p-1 rounded-full text-xs"
          style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}
        >
          <button
            type="button"
            onClick={() => setClockMode('cycles')}
            className={`h-8 px-4 rounded-full transition-all cursor-pointer ${
              clockMode === 'cycles' ? 'ax-pill-primary' : 'ax-text-muted hover:text-[var(--ax-text-heading)]'
            }`}
          >
            Ciclos
          </button>
          <button
            type="button"
            onClick={() => setClockMode('stopwatch')}
            className={`h-8 px-4 rounded-full transition-all cursor-pointer ${
              clockMode === 'stopwatch' ? 'ax-pill-primary' : 'ax-text-muted hover:text-[var(--ax-text-heading)]'
            }`}
          >
            Cronômetro livre
          </button>
        </div>

        {/* Giant Editorial Monospace Time Counter */}
        <div className="space-y-2.5 w-full max-w-sm">
          <div className="font-mono-code text-[54px] sm:text-[68px] leading-none tracking-[-0.03em] ax-text-pure font-normal">
            {clockMode === 'cycles' ? formatMMSS(timerRemainingSec) : formatHHMMSS(swDisplaySec)}
          </div>

          <div className="text-xs ax-text-muted">
            {clockMode === 'cycles' ? (
              activeMode.isBreak ? (
                <span>{activeMode.name} · descanso sem somar na meta</span>
              ) : (
                <span>
                  {activeMode.name} · Ciclo {pomodoroCycle}/4
                  {selectedSubject ? ` · ${selectedSubject.name}` : ''}
                </span>
              )
            ) : (
              <span>
                {sw.running ? 'Contabilizando tempo líquido' : swDisplaySec > 0 ? 'Pausado · pronto para salvar' : 'Inicie para contar sem limite fixo'}
                {selectedSubject ? ` · ${selectedSubject.name}` : ''}
              </span>
            )}
          </div>

          {/* Subtle Hairline Progress Bar (Cycles mode) */}
          {clockMode === 'cycles' && (
            <div className="w-full max-w-[260px] mx-auto pt-1">
              <div className="w-full h-[2px] rounded-full overflow-hidden" style={{ background: 'var(--ax-hairline-strong)' }}>
                <div
                  className="h-full transition-[width] duration-700 ease-linear"
                  style={{
                    width: `${timerRunning || timerRemainingSec < activeMode.seconds ? cyclePct : 0}%`,
                    background: 'var(--ax-text-pure)',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Cycle Presets (only in Ciclos mode) */}
        {clockMode === 'cycles' && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {TIMER_MODES.map((m, idx) => {
              const active = idx === timerModeIndex;
              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => selectTimerMode(idx, false)}
                  className={`h-8 px-3.5 rounded-full text-xs transition-all cursor-pointer ${
                    active ? 'ax-pill-primary' : 'ax-pill-ghost'
                  }`}
                  style={active ? undefined : { border: '1px solid var(--ax-hairline)' }}
                >
                  {m.name} · {m.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Primary Play / Pause / Reset / Finish Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {clockMode === 'cycles' ? (
            <>
              <button type="button" onClick={handleToggleCycle} className="ax-pill-primary h-11 px-7 text-sm">
                {timerRunning ? <Pause className="w-4 h-4" strokeWidth={1.8} /> : <Play className="w-4 h-4" strokeWidth={1.8} />}
                {timerRunning ? 'Pausar' : 'Iniciar estudo'}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetTimer();
                  showToast('Ciclo reiniciado');
                }}
                aria-label="Reiniciar ciclo"
                className="ax-pill-ghost w-11 h-11"
                style={{ border: '1px solid var(--ax-hairline)' }}
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={sw.running ? handlePauseStopwatch : handleStartStopwatch}
                className="ax-pill-primary h-11 px-7 text-sm"
              >
                {sw.running ? <Pause className="w-4 h-4" strokeWidth={1.8} /> : <Play className="w-4 h-4" strokeWidth={1.8} />}
                {sw.running ? 'Pausar' : swDisplaySec > 0 ? 'Continuar' : 'Iniciar contagem'}
              </button>

              {swDisplaySec > 0 && (
                <>
                  <button
                    type="button"
                    disabled={savingSw}
                    onClick={() => void handleSaveStopwatchSession()}
                    className="ax-pill-ghost h-11 px-5 text-sm"
                    style={{ border: '1px solid var(--ax-hairline-strong)' }}
                  >
                    <Check className="w-4 h-4" strokeWidth={1.8} />
                    {savingSw ? 'Salvando...' : 'Encerrar e salvar'}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetStopwatch}
                    aria-label="Zerar cronômetro"
                    className="ax-pill-ghost w-11 h-11"
                    style={{ border: '1px solid var(--ax-hairline)' }}
                  >
                    <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </>
              )}
            </>
          )}
        </div>

        {/* Optional Subject Attribution Pills (keeps stats accurate per subject) */}
        {data.subjects.length > 0 && (
          <div className="w-full max-w-md pt-2 space-y-2">
            <div className="text-[10.5px] uppercase tracking-[0.07em] ax-text-faint">Matéria da sessão</div>
            <div className="flex items-center justify-center flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleSelectSubject('')}
                className={`h-7 px-3 rounded-full text-[11.5px] transition-all cursor-pointer ${
                  selectedSubjectId === '' ? 'ax-pill-primary' : 'ax-pill-ghost'
                }`}
                style={selectedSubjectId === '' ? undefined : { border: '1px solid var(--ax-hairline)' }}
              >
                Livre
              </button>
              {data.subjects.map((sub) => {
                const active = selectedSubjectId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleSelectSubject(sub.id)}
                    className={`h-7 px-3 rounded-full text-[11.5px] transition-all cursor-pointer ${
                      active ? 'ax-pill-primary' : 'ax-pill-ghost'
                    }`}
                    style={active ? undefined : { border: '1px solid var(--ax-hairline)' }}
                  >
                    {sub.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Quiet Bottom Study Stats Strip */}
      <div className="relative z-10 w-full max-w-[760px] mx-auto px-4 sm:px-8 pb-6 pt-3">
        <div className="border-t ax-hairline pt-4 grid grid-cols-3 gap-4 text-center">
          <div>
            <div className="text-[11px] ax-text-faint mb-0.5">Hoje</div>
            <div className="font-mono-code text-xs sm:text-sm ax-text-pure">{formatMins(studied)}</div>
          </div>
          <div>
            <div className="text-[11px] ax-text-faint mb-0.5">Meta diária</div>
            <div className="font-mono-code text-xs sm:text-sm ax-text-heading">{goalPct}%</div>
          </div>
          <div>
            <div className="text-[11px] ax-text-faint mb-0.5">Sequência</div>
            <div className="font-mono-code text-xs sm:text-sm ax-text-heading">{data.stats.streakDays} dias</div>
          </div>
        </div>
      </div>
    </div>
  );
}
