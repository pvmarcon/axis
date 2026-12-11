import { create } from 'zustand';
import { ATMOSPHERES, detectDefaultAtmosphere, type AtmosphereKey } from '../lib/atmospheres';

export type ViewName = 'today' | 'study' | 'inbox' | 'reviews' | 'schedule' | 'stats' | 'subject' | 'topic' | 'settings';

export type ModalKind =
  | null
  | { type: 'quick-capture' }
  | { type: 'new-subject' }
  | { type: 'new-topic'; subjectId: string }
  | { type: 'new-deadline'; subjectId: string }
  | { type: 'new-flashcard'; topicId: string; topicTitle: string; subjectId: string }
  | { type: 'new-resource'; topicId: string };

export const TIMER_MODES = [
  { label: '25m', name: 'Pomodoro', seconds: 25 * 60, isBreak: false },
  { label: '50m', name: 'Deep Focus', seconds: 50 * 60, isBreak: false },
  { label: '5m', name: 'Pausa', seconds: 5 * 60, isBreak: true },
  { label: '15m', name: 'Pausa longa', seconds: 15 * 60, isBreak: true },
] as const;

const TIMER_STORAGE_KEY = 'axis_timer_v1';

interface PersistedTimer {
  timerRunning: boolean;
  timerModeIndex: number;
  timerRemainingSec: number;
  timerElapsedSec: number;
  timerTopicId: string;
  timerEndsAt: number | null;
  pomodoroCycle: number;
  lastFocusModeIndex: number;
}

export interface TickResult {
  completed: boolean;
  shouldLog: boolean;
  loggedMin: number;
  modeName: string;
  topicId: string;
  nextModeLabel: string;
  completedCycle: number;
}

function loadPersistedTimer(): PersistedTimer {
  const fallback: PersistedTimer = {
    timerRunning: false,
    timerModeIndex: 0,
    timerRemainingSec: TIMER_MODES[0].seconds,
    timerElapsedSec: 0,
    timerTopicId: '',
    timerEndsAt: null,
    pomodoroCycle: 1,
    lastFocusModeIndex: 0,
  };
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedTimer>;
    const modeIdx =
      typeof parsed.timerModeIndex === 'number' && parsed.timerModeIndex >= 0 && parsed.timerModeIndex < TIMER_MODES.length
        ? parsed.timerModeIndex
        : 0;
    const totalSec = TIMER_MODES[modeIdx].seconds;
    const pomodoroCycle =
      typeof parsed.pomodoroCycle === 'number' && parsed.pomodoroCycle >= 1 && parsed.pomodoroCycle <= 4
        ? parsed.pomodoroCycle
        : 1;
    const lastFocusModeIndex = parsed.lastFocusModeIndex === 1 ? 1 : 0;

    if (parsed.timerRunning && typeof parsed.timerEndsAt === 'number') {
      const remaining = Math.max(0, Math.ceil((parsed.timerEndsAt - Date.now()) / 1000));
      return {
        timerRunning: true,
        timerModeIndex: modeIdx,
        timerRemainingSec: remaining,
        timerElapsedSec: Math.min(totalSec, Math.max(0, totalSec - remaining)),
        timerTopicId: typeof parsed.timerTopicId === 'string' ? parsed.timerTopicId : '',
        timerEndsAt: parsed.timerEndsAt,
        pomodoroCycle,
        lastFocusModeIndex,
      };
    }

    return {
      timerRunning: false,
      timerModeIndex: modeIdx,
      timerRemainingSec:
        typeof parsed.timerRemainingSec === 'number' && parsed.timerRemainingSec > 0
          ? Math.min(totalSec, parsed.timerRemainingSec)
          : totalSec,
      timerElapsedSec: typeof parsed.timerElapsedSec === 'number' ? Math.max(0, parsed.timerElapsedSec) : 0,
      timerTopicId: typeof parsed.timerTopicId === 'string' ? parsed.timerTopicId : '',
      timerEndsAt: null,
      pomodoroCycle,
      lastFocusModeIndex,
    };
  } catch {
    return fallback;
  }
}

function persistTimer(state: PersistedTimer) {
  try {
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

const initialAtmo = detectDefaultAtmosphere();
const initialTimer = loadPersistedTimer();

interface UIState {
  theme: 'dark' | 'light';
  atmosphere: AtmosphereKey;
  weatherLabel: string;
  phraseSeed: number;
  splashDone: boolean;
  forceAuthScreen: boolean;
  view: ViewName;
  transitioning: boolean;
  activeSubjectId: string;
  activeTopicId: string;
  immersive: boolean;
  cmdOpen: boolean;
  mobileDrawerOpen: boolean;
  modal: ModalKind;
  toast: string | null;

  // Persistent Wall-Clock Focus / Pomodoro Timer
  timerRunning: boolean;
  timerModeIndex: number;
  timerRemainingSec: number;
  timerElapsedSec: number;
  timerTopicId: string;
  timerEndsAt: number | null;
  pomodoroCycle: number;
  lastFocusModeIndex: number;
  focusBarCollapsed: boolean;

  toggleTheme: () => void;
  setWeatherContext: (atmosphere: AtmosphereKey, weatherLabel: string) => void;
  setSplashDone: (v: boolean) => void;
  setForceAuthScreen: (v: boolean) => void;
  goToView: (view: ViewName, opts?: { subjectId?: string; topicId?: string }) => void;
  setActiveSubjectId: (id: string) => void;
  setActiveTopicId: (id: string) => void;
  toggleImmersive: () => void;
  toggleFocusBarCollapsed: () => void;
  setCmdOpen: (v: boolean) => void;
  setMobileDrawerOpen: (v: boolean) => void;
  setModal: (m: ModalKind) => void;
  showToast: (msg: string) => void;

  startTimer: (topicId?: string) => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  cycleTimerMode: () => void;
  selectTimerMode: (idx: number, keepRunning?: boolean) => void;
  tickTimer: () => TickResult;
}

let navSeq = 0;
let toastTimeout: ReturnType<typeof setTimeout> | null = null;

export const useUIStore = create<UIState>((set, get) => ({
  theme: 'dark',
  atmosphere: initialAtmo,
  weatherLabel: ATMOSPHERES[initialAtmo].label,
  phraseSeed: Math.floor(Math.random() * 4),
  splashDone: false,
  forceAuthScreen: false,
  view: 'today',
  transitioning: false,
  activeSubjectId: '',
  activeTopicId: '',
  immersive: false,
  cmdOpen: false,
  mobileDrawerOpen: false,
  modal: null,
  toast: null,

  timerRunning: initialTimer.timerRunning,
  timerModeIndex: initialTimer.timerModeIndex,
  timerRemainingSec: initialTimer.timerRemainingSec,
  timerElapsedSec: initialTimer.timerElapsedSec,
  timerTopicId: initialTimer.timerTopicId,
  timerEndsAt: initialTimer.timerEndsAt,
  pomodoroCycle: initialTimer.pomodoroCycle,
  lastFocusModeIndex: initialTimer.lastFocusModeIndex,
  focusBarCollapsed: true,

  toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
  setWeatherContext: (atmosphere, weatherLabel) => set({ atmosphere, weatherLabel }),
  setSplashDone: (v) => set({ splashDone: v }),
  setForceAuthScreen: (v) => set({ forceAuthScreen: v }),

  goToView: (view, opts) => {
    const seq = ++navSeq;
    set((s) => ({
      view,
      transitioning: true,
      activeSubjectId: opts?.subjectId ?? s.activeSubjectId,
      activeTopicId: opts?.topicId ?? s.activeTopicId,
      mobileDrawerOpen: false,
    }));
    setTimeout(() => {
      if (seq === navSeq) {
        set({ transitioning: false });
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }, 185);
  },

  setActiveSubjectId: (id) => set({ activeSubjectId: id }),
  setActiveTopicId: (id) => set({ activeTopicId: id }),
  toggleImmersive: () => set((s) => ({ immersive: !s.immersive })),
  toggleFocusBarCollapsed: () => set((s) => ({ focusBarCollapsed: !s.focusBarCollapsed })),
  setCmdOpen: (v) => set({ cmdOpen: v }),
  setMobileDrawerOpen: (v) => set({ mobileDrawerOpen: v }),
  setModal: (m) => set({ modal: m }),

  showToast: (msg) => {
    if (toastTimeout) clearTimeout(toastTimeout);
    set({ toast: msg });
    toastTimeout = setTimeout(() => set({ toast: null }), 3000);
  },

  startTimer: (topicId) =>
    set((s) => {
      const remaining = s.timerRemainingSec > 0 ? s.timerRemainingSec : TIMER_MODES[s.timerModeIndex].seconds;
      const endsAt = Date.now() + remaining * 1000;
      const nextTopic = topicId ?? s.timerTopicId;
      const lastFocus = !TIMER_MODES[s.timerModeIndex].isBreak ? s.timerModeIndex : s.lastFocusModeIndex;
      persistTimer({
        timerRunning: true,
        timerModeIndex: s.timerModeIndex,
        timerRemainingSec: remaining,
        timerElapsedSec: s.timerElapsedSec,
        timerTopicId: nextTopic,
        timerEndsAt: endsAt,
        pomodoroCycle: s.pomodoroCycle,
        lastFocusModeIndex: lastFocus,
      });
      return {
        timerRunning: true,
        focusBarCollapsed: true,
        timerRemainingSec: remaining,
        timerTopicId: nextTopic,
        timerEndsAt: endsAt,
        lastFocusModeIndex: lastFocus,
      };
    }),

  pauseTimer: () =>
    set((s) => {
      const totalSec = TIMER_MODES[s.timerModeIndex].seconds;
      const remaining =
        s.timerEndsAt !== null ? Math.max(0, Math.ceil((s.timerEndsAt - Date.now()) / 1000)) : s.timerRemainingSec;
      const elapsed = Math.min(totalSec, Math.max(0, totalSec - remaining));
      persistTimer({
        timerRunning: false,
        timerModeIndex: s.timerModeIndex,
        timerRemainingSec: remaining,
        timerElapsedSec: elapsed,
        timerTopicId: s.timerTopicId,
        timerEndsAt: null,
        pomodoroCycle: s.pomodoroCycle,
        lastFocusModeIndex: s.lastFocusModeIndex,
      });
      return {
        timerRunning: false,
        immersive: false,
        timerRemainingSec: remaining,
        timerElapsedSec: elapsed,
        timerEndsAt: null,
      };
    }),

  resetTimer: () =>
    set((s) => {
      const fullSec = TIMER_MODES[s.timerModeIndex].seconds;
      persistTimer({
        timerRunning: false,
        timerModeIndex: s.timerModeIndex,
        timerRemainingSec: fullSec,
        timerElapsedSec: 0,
        timerTopicId: s.timerTopicId,
        timerEndsAt: null,
        pomodoroCycle: s.pomodoroCycle,
        lastFocusModeIndex: s.lastFocusModeIndex,
      });
      return {
        timerRunning: false,
        immersive: false,
        timerElapsedSec: 0,
        timerRemainingSec: fullSec,
        timerEndsAt: null,
      };
    }),

  cycleTimerMode: () =>
    set((s) => {
      const nextIdx = (s.timerModeIndex + 1) % TIMER_MODES.length;
      const fullSec = TIMER_MODES[nextIdx].seconds;
      const lastFocus = !TIMER_MODES[nextIdx].isBreak ? nextIdx : s.lastFocusModeIndex;
      persistTimer({
        timerRunning: false,
        timerModeIndex: nextIdx,
        timerRemainingSec: fullSec,
        timerElapsedSec: 0,
        timerTopicId: s.timerTopicId,
        timerEndsAt: null,
        pomodoroCycle: s.pomodoroCycle,
        lastFocusModeIndex: lastFocus,
      });
      return {
        timerRunning: false,
        immersive: false,
        timerModeIndex: nextIdx,
        timerElapsedSec: 0,
        timerRemainingSec: fullSec,
        timerEndsAt: null,
        lastFocusModeIndex: lastFocus,
      };
    }),

  selectTimerMode: (idx, keepRunning = true) =>
    set((s) => {
      const safeIdx = Math.max(0, Math.min(TIMER_MODES.length - 1, idx));
      const fullSec = TIMER_MODES[safeIdx].seconds;
      const running = keepRunning ? s.timerRunning : false;
      const endsAt = running ? Date.now() + fullSec * 1000 : null;
      const lastFocus = !TIMER_MODES[safeIdx].isBreak ? safeIdx : s.lastFocusModeIndex;
      persistTimer({
        timerRunning: running,
        timerModeIndex: safeIdx,
        timerRemainingSec: fullSec,
        timerElapsedSec: 0,
        timerTopicId: s.timerTopicId,
        timerEndsAt: endsAt,
        pomodoroCycle: s.pomodoroCycle,
        lastFocusModeIndex: lastFocus,
      });
      return {
        timerRunning: running,
        timerModeIndex: safeIdx,
        timerElapsedSec: 0,
        timerRemainingSec: fullSec,
        timerEndsAt: endsAt,
        lastFocusModeIndex: lastFocus,
      };
    }),

  tickTimer: () => {
    const s = get();
    const mode = TIMER_MODES[s.timerModeIndex];
    if (!s.timerRunning) {
      return {
        completed: false,
        shouldLog: false,
        loggedMin: 0,
        modeName: mode.name,
        topicId: s.timerTopicId,
        nextModeLabel: mode.name,
        completedCycle: s.pomodoroCycle,
      };
    }

    const endsAt = s.timerEndsAt ?? Date.now() + s.timerRemainingSec * 1000;
    const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    const elapsed = Math.min(mode.seconds, Math.max(0, mode.seconds - remaining));

    if (remaining > 0) {
      if (remaining !== s.timerRemainingSec || elapsed !== s.timerElapsedSec) {
        set({
          timerRemainingSec: remaining,
          timerElapsedSec: elapsed,
          timerEndsAt: endsAt,
        });
      }
      return {
        completed: false,
        shouldLog: false,
        loggedMin: 0,
        modeName: mode.name,
        topicId: s.timerTopicId,
        nextModeLabel: mode.name,
        completedCycle: s.pomodoroCycle,
      };
    }

    // Completed! Auto-stage next phase (Study -> Break, Break -> Study)
    const isBreak = mode.isBreak;
    const completedCycle = s.pomodoroCycle;
    let nextModeIdx: number;
    let nextCycle = s.pomodoroCycle;

    if (!isBreak) {
      // Finished a focus session -> stage short break (5m) or long break (15m after cycle 4/4)
      nextModeIdx = completedCycle >= 4 ? 3 : 2;
    } else {
      // Finished a break -> return to last focus mode & advance cycle (wrapping 4 -> 1)
      nextModeIdx = s.lastFocusModeIndex === 1 ? 1 : 0;
      nextCycle = completedCycle >= 4 ? 1 : completedCycle + 1;
    }

    const nextMode = TIMER_MODES[nextModeIdx];
    const loggedMin = isBreak ? 0 : Math.max(1, Math.round(mode.seconds / 60));

    persistTimer({
      timerRunning: false,
      timerModeIndex: nextModeIdx,
      timerRemainingSec: nextMode.seconds,
      timerElapsedSec: 0,
      timerTopicId: s.timerTopicId,
      timerEndsAt: null,
      pomodoroCycle: nextCycle,
      lastFocusModeIndex: s.lastFocusModeIndex,
    });
    set({
      timerRunning: false,
      immersive: false,
      timerModeIndex: nextModeIdx,
      timerElapsedSec: 0,
      timerRemainingSec: nextMode.seconds,
      timerEndsAt: null,
      pomodoroCycle: nextCycle,
    });

    return {
      completed: true,
      shouldLog: !isBreak,
      loggedMin,
      modeName: mode.name,
      topicId: s.timerTopicId,
      nextModeLabel: `${nextMode.name} (${nextMode.label})`,
      completedCycle,
    };
  },
}));
