import { Capacitor } from '@capacitor/core';
import type {
  BootstrapResponse,
  Deadline,
  Flashcard,
  InboxItem,
  Resource,
  Settings,
  StatsResponse,
  Subject,
  Topic,
} from './types';
import {
  buildSyncPayload,
  getMutationVersion,
  localMutations,
  readLocalDB,
  replaceLocalDBFromServer,
} from './offlineStore';

const SERVER_URL_KEY = 'axis_server_url';

export type SyncStatus = 'local-only' | 'offline' | 'syncing' | 'synced';

let currentSyncStatus: SyncStatus = 'local-only';
const statusListeners = new Set<(status: SyncStatus) => void>();
const dataUpdatedListeners = new Set<(data: BootstrapResponse) => void>();

function setSyncStatus(next: SyncStatus) {
  if (currentSyncStatus === next) return;
  currentSyncStatus = next;
  for (const fn of statusListeners) fn(next);
}

export function getSyncStatus(): SyncStatus {
  return currentSyncStatus;
}

export function subscribeSyncStatus(fn: (status: SyncStatus) => void): () => void {
  statusListeners.add(fn);
  fn(currentSyncStatus);
  return () => statusListeners.delete(fn);
}

export function subscribeRemoteData(fn: (data: BootstrapResponse) => void): () => void {
  dataUpdatedListeners.add(fn);
  return () => dataUpdatedListeners.delete(fn);
}

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getApiBaseUrl(): string {
  try {
    const saved = localStorage.getItem(SERVER_URL_KEY);
    if (saved) return saved.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  return envUrl ? envUrl.replace(/\/+$/, '') : '';
}

export function setApiBaseUrl(url: string) {
  let clean = url.trim().replace(/\/+$/, '');
  if (clean && !/^https?:\/\//i.test(clean)) {
    clean = `http://${clean}`;
  }
  try {
    if (clean) localStorage.setItem(SERVER_URL_KEY, clean);
    else localStorage.removeItem(SERVER_URL_KEY);
  } catch {
    // ignore
  }
  if (!hasRemoteServer()) {
    setSyncStatus('local-only');
  }
}

/**
 * On native Android/iOS (Capacitor), static assets are served from http://localhost,
 * so relative /api calls would hit index.html. Remote sync is only active when an explicit
 * sync URL is configured. On desktop web, same-origin /api is always available.
 */
export function hasRemoteServer(): boolean {
  const base = getApiBaseUrl();
  if (base) return true;
  return !isNativeApp();
}

export function resolveFileUrl(path: string): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${getApiBaseUrl()}${path}`;
}

async function fetchJson<T>(path: string, init?: RequestInit, timeoutMs = 8000): Promise<T> {
  const fullUrl = `${getApiBaseUrl()}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(fullUrl, {
      ...init,
      signal: controller.signal,
      headers: {
        ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(init?.headers ?? {}),
      },
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.toLowerCase().includes('application/json');

    if (!res.ok) {
      if (isJson) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Erro ${res.status}`);
      }
      throw new Error(`Não foi possível responder (${res.status})`);
    }

    if (res.status === 204) return undefined as T;
    if (!isJson) {
      throw new Error('Endereço de sincronização inválido');
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

let activeSyncPromise: Promise<BootstrapResponse> | null = null;
let needsAnotherSync = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let lastFailedSyncAt = 0;
const FAILURE_COOLDOWN_MS = 15_000;

/**
 * Performs a transactional bidirectional LWW + tombstone sync with the server.
 * Always resolves cleanly to the latest local state even if offline or unreachable.
 */
export async function syncWithServer(force = false): Promise<BootstrapResponse> {
  if (!hasRemoteServer()) {
    setSyncStatus('local-only');
    return readLocalDB();
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setSyncStatus('offline');
    return readLocalDB();
  }

  // Non-blocking fallback cooldown: avoid hammering an unreachable LAN server on every keystroke
  if (!force && lastFailedSyncAt > 0 && Date.now() - lastFailedSyncAt < FAILURE_COOLDOWN_MS) {
    setSyncStatus('offline');
    return readLocalDB();
  }

  if (activeSyncPromise) {
    needsAnotherSync = true;
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    setSyncStatus('syncing');
    const versionAtStart = getMutationVersion();
    try {
      const payload = buildSyncPayload();
      const merged = await fetchJson<BootstrapResponse>(
        '/api/sync',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        4500
      );

      lastFailedSyncAt = 0;
      const stored = replaceLocalDBFromServer(merged, versionAtStart);
      setSyncStatus('synced');
      for (const fn of dataUpdatedListeners) fn(stored);
      return stored;
    } catch {
      lastFailedSyncAt = Date.now();
      setSyncStatus('offline');
      return readLocalDB();
    } finally {
      activeSyncPromise = null;
      if (needsAnotherSync) {
        needsAnotherSync = false;
        if (lastFailedSyncAt === 0) {
          void syncWithServer();
        }
      }
    }
  })();

  return activeSyncPromise;
}

export function scheduleBackgroundSync(delayMs = 350) {
  if (!hasRemoteServer()) {
    setSyncStatus('local-only');
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setSyncStatus('offline');
    return;
  }
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void syncWithServer(false);
  }, delayMs);
}

/**
 * Saves the configured sync URL and attempts an immediate health check + sync.
 * Even when offline or unreachable, the URL is preserved and the app keeps working seamlessly locally.
 */
export async function saveAndTestSyncEndpoint(url: string): Promise<{ saved: boolean; reachable: boolean }> {
  lastFailedSyncAt = 0;
  setApiBaseUrl(url);
  if (!getApiBaseUrl()) {
    setSyncStatus(hasRemoteServer() ? 'synced' : 'local-only');
    return { saved: true, reachable: false };
  }
  try {
    const res = await fetchJson<{ status?: string }>('/api/health', { method: 'GET' }, 3500);
    if (res?.status === 'ok') {
      await syncWithServer(true);
      return { saved: true, reachable: true };
    }
    lastFailedSyncAt = Date.now();
    setSyncStatus('offline');
    return { saved: true, reachable: false };
  } catch {
    lastFailedSyncAt = Date.now();
    setSyncStatus('offline');
    return { saved: true, reachable: false };
  }
}

export const api = {
  bootstrap: async (): Promise<BootstrapResponse> => {
    const local = readLocalDB();
    if (!hasRemoteServer()) {
      setSyncStatus('local-only');
    }
    return local;
  },

  updateSettings: async (payload: Partial<Settings>): Promise<Settings> => {
    const updated = localMutations.updateSettings(payload);
    scheduleBackgroundSync(100);
    return updated;
  },

  createSubject: async (payload: {
    name: string;
    category: string;
    weeklyGoalH?: number;
    modules?: string[];
  }): Promise<Subject> => {
    const sub = localMutations.createSubject(payload);
    scheduleBackgroundSync();
    return sub;
  },

  deleteSubject: async (id: string): Promise<void> => {
    localMutations.deleteSubject(id);
    scheduleBackgroundSync();
  },

  createTopic: async (payload: {
    subjectId: string;
    title: string;
    status?: string;
    dueDate?: string;
    todayQueue?: boolean;
  }): Promise<Topic> => {
    const topic = localMutations.createTopic(payload);
    scheduleBackgroundSync();
    return topic;
  },

  updateTopic: async (
    id: string,
    payload: Partial<Pick<Topic, 'title' | 'status' | 'nextReview' | 'dueDate' | 'todayQueue' | 'doneToday' | 'noteHtml'>>
  ): Promise<Topic> => {
    const topic = localMutations.updateTopic(id, payload);
    scheduleBackgroundSync(600);
    return topic;
  },

  deleteTopic: async (id: string): Promise<void> => {
    localMutations.deleteTopic(id);
    scheduleBackgroundSync();
  },

  createResource: async (
    topicId: string,
    payload: { type?: string; title: string; url?: string; meta?: string }
  ): Promise<Resource> => {
    const res = localMutations.createResource(topicId, payload);
    scheduleBackgroundSync();
    return res;
  },

  uploadPDF: async (topicId: string, file: File): Promise<Resource> => {
    if (!hasRemoteServer()) {
      throw new Error('Conecte um endereço de sincronização para anexar arquivos PDF');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Conecte-se à rede para enviar arquivos PDF');
    }
    // Ensure the topic exists on the server before attaching a binary PDF
    await syncWithServer();
    const form = new FormData();
    form.append('file', file);
    const res = await fetchJson<Resource>(`/api/topics/${topicId}/upload`, { method: 'POST', body: form }, 30000);
    localMutations.addUploadedResource(topicId, res);
    scheduleBackgroundSync(200);
    return res;
  },

  deleteResource: async (id: string): Promise<void> => {
    localMutations.deleteResource(id);
    scheduleBackgroundSync();
  },

  createFlashcard: async (payload: {
    subjectId?: string;
    topicId: string;
    front: string;
    back: string;
  }): Promise<Flashcard> => {
    const card = localMutations.createFlashcard(payload);
    scheduleBackgroundSync();
    return card;
  },

  reviewFlashcard: async (
    id: string,
    rating: 1 | 2 | 3 | 4
  ): Promise<{ id: string; nextReviewAt: string; humanLabel: string; intervalDays: number }> => {
    const res = localMutations.reviewFlashcard(id, rating);
    scheduleBackgroundSync();
    return res;
  },

  deleteFlashcard: async (id: string): Promise<void> => {
    localMutations.deleteFlashcard(id);
    scheduleBackgroundSync();
  },

  createInbox: async (payload: { title: string; url?: string; type?: string }): Promise<InboxItem> => {
    const item = localMutations.createInbox(payload);
    scheduleBackgroundSync();
    return item;
  },

  triageInbox: async (id: string, topicId: string): Promise<{ resourceId: string; topicId: string }> => {
    const res = localMutations.triageInbox(id, topicId);
    scheduleBackgroundSync();
    return res;
  },

  deleteInbox: async (id: string): Promise<void> => {
    localMutations.deleteInbox(id);
    scheduleBackgroundSync();
  },

  createDeadline: async (payload: {
    subjectId: string;
    title: string;
    date: string;
    type?: string;
    urgent?: boolean;
  }): Promise<Deadline> => {
    const dl = localMutations.createDeadline(payload);
    scheduleBackgroundSync();
    return dl;
  },

  updateDeadline: async (
    id: string,
    payload: Partial<Pick<Deadline, 'title' | 'date' | 'urgent' | 'done'>>
  ): Promise<Deadline> => {
    const dl = localMutations.updateDeadline(id, payload);
    scheduleBackgroundSync();
    return dl;
  },

  deleteDeadline: async (id: string): Promise<void> => {
    localMutations.deleteDeadline(id);
    scheduleBackgroundSync();
  },

  logSession: async (payload: {
    topicId?: string;
    subjectId?: string;
    durationMin: number;
    mode: string;
  }): Promise<StatsResponse> => {
    const stats = localMutations.logSession(payload);
    scheduleBackgroundSync();
    return stats;
  },
};
