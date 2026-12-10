import { create } from 'zustand';
import { ATMOSPHERES, detectDefaultAtmosphere, type AtmosphereKey } from '../lib/atmospheres';

export type ViewName = 'today' | 'inbox' | 'reviews' | 'schedule' | 'stats' | 'subject' | 'topic' | 'settings';

export type ModalKind =
  | null
  | { type: 'quick-capture' }
  | { type: 'new-subject' }
  | { type: 'new-topic'; subjectId: string }
  | { type: 'new-deadline'; subjectId: string }
  | { type: 'new-flashcard'; topicId: string; topicTitle: string; subjectId: string }
  | { type: 'new-resource'; topicId: string };

export const TIMER_MODES = [
  { label: '25m', name: 'Pomodoro', seconds: 25 * 60 },
  { label: '50m', name: 'Deep Focus', seconds: 50 * 60 },
  { label: '5m', name: 'Pausa', seconds: 5 * 60 },
] as const;

const initialAtmo = detectDefaultAtmosphere();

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

  // Persistent Focus Timer
  timerRunning: boolean;
  timerModeIndex: number;
  timerRemainingSec: number;
  timerElapsedSec: number;
  timerTopicId: string;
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
  tickTimer: () => { completed: boolean; loggedMin: number; modeName: string; topicId: string };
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

  timerRunning: false,
  timerModeIndex: 0,
  timerRemainingSec: TIMER_MODES[0].seconds,
  timerElapsedSec: 0,
  timerTopicId: '',
  focusBarCollapsed: false,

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
    toastTimeout = setTimeout(() => set({ toast: null }), 2500);
  },

  startTimer: (topicId) =>
    set((s) => ({
      timerRunning: true,
      focusBarCollapsed: false,
      timerTopicId: topicId ?? s.timerTopicId,
    })),

  pauseTimer: () => set({ timerRunning: false, immersive: false }),

  resetTimer: () =>
    set((s) => ({
      timerRunning: false,
      immersive: false,
      timerElapsedSec: 0,
      timerRemainingSec: TIMER_MODES[s.timerModeIndex].seconds,
    })),

  cycleTimerMode: () =>
    set((s) => {
      const nextIdx = (s.timerModeIndex + 1) % TIMER_MODES.length;
      return {
        timerRunning: false,
        immersive: false,
        timerModeIndex: nextIdx,
        timerElapsedSec: 0,
        timerRemainingSec: TIMER_MODES[nextIdx].seconds,
      };
    }),

  selectTimerMode: (idx, keepRunning = true) =>
    set((s) => {
      const safeIdx = Math.max(0, Math.min(TIMER_MODES.length - 1, idx));
      return {
        timerRunning: keepRunning ? s.timerRunning : false,
        timerModeIndex: safeIdx,
        timerElapsedSec: 0,
        timerRemainingSec: TIMER_MODES[safeIdx].seconds,
      };
    }),

  tickTimer: () => {
    const s = get();
    if (!s.timerRunning) return { completed: false, loggedMin: 0, modeName: '', topicId: s.timerTopicId };
    if (s.timerRemainingSec > 1) {
      set({
        timerRemainingSec: s.timerRemainingSec - 1,
        timerElapsedSec: s.timerElapsedSec + 1,
      });
      return { completed: false, loggedMin: 0, modeName: TIMER_MODES[s.timerModeIndex].name, topicId: s.timerTopicId };
    }
    const mode = TIMER_MODES[s.timerModeIndex];
    const loggedMin = Math.max(1, Math.round((s.timerElapsedSec + 1) / 60));
    set({
      timerRunning: false,
      immersive: false,
      timerElapsedSec: 0,
      timerRemainingSec: mode.seconds,
    });
    return { completed: true, loggedMin, modeName: mode.name, topicId: s.timerTopicId };
  },
}));
