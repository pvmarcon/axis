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

const SERVER_URL_KEY = 'axis_server_url';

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
  const clean = url.trim().replace(/\/+$/, '');
  try {
    if (clean) localStorage.setItem(SERVER_URL_KEY, clean);
    else localStorage.removeItem(SERVER_URL_KEY);
  } catch {
    // ignore
  }
}

export function resolveFileUrl(path: string): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${getApiBaseUrl()}${path}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const fullUrl = `${getApiBaseUrl()}${path}`;
  const res = await fetch(fullUrl, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(errBody.error || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  bootstrap: () => request<BootstrapResponse>('/api/bootstrap'),

  updateSettings: (payload: Partial<Settings>) =>
    request<Settings>('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) }),

  createSubject: (payload: { name: string; category: string; weeklyGoalH?: number; modules?: string[] }) =>
    request<Subject>('/api/subjects', { method: 'POST', body: JSON.stringify(payload) }),

  deleteSubject: (id: string) => request<void>(`/api/subjects/${id}`, { method: 'DELETE' }),

  createTopic: (payload: { subjectId: string; title: string; status?: string; dueDate?: string; todayQueue?: boolean }) =>
    request<Topic>('/api/topics', { method: 'POST', body: JSON.stringify(payload) }),

  updateTopic: (
    id: string,
    payload: Partial<Pick<Topic, 'title' | 'status' | 'nextReview' | 'dueDate' | 'todayQueue' | 'doneToday' | 'noteHtml'>>
  ) => request<Topic>(`/api/topics/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  deleteTopic: (id: string) => request<void>(`/api/topics/${id}`, { method: 'DELETE' }),

  createResource: (topicId: string, payload: { type?: string; title: string; url?: string; meta?: string }) =>
    request<Resource>(`/api/topics/${topicId}/resources`, { method: 'POST', body: JSON.stringify(payload) }),

  uploadPDF: (topicId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<Resource>(`/api/topics/${topicId}/upload`, { method: 'POST', body: form });
  },

  deleteResource: (id: string) => request<void>(`/api/resources/${id}`, { method: 'DELETE' }),

  createFlashcard: (payload: { subjectId?: string; topicId: string; front: string; back: string }) =>
    request<Flashcard>('/api/flashcards', { method: 'POST', body: JSON.stringify(payload) }),

  reviewFlashcard: (id: string, rating: 1 | 2 | 3 | 4) =>
    request<{ id: string; nextReviewAt: string; humanLabel: string; intervalDays: number }>(`/api/flashcards/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ rating }),
    }),

  deleteFlashcard: (id: string) => request<void>(`/api/flashcards/${id}`, { method: 'DELETE' }),

  createInbox: (payload: { title: string; url?: string; type?: string }) =>
    request<InboxItem>('/api/inbox', { method: 'POST', body: JSON.stringify(payload) }),

  triageInbox: (id: string, topicId: string) =>
    request<{ resourceId: string; topicId: string }>(`/api/inbox/${id}/triage`, {
      method: 'POST',
      body: JSON.stringify({ topicId }),
    }),

  deleteInbox: (id: string) => request<void>(`/api/inbox/${id}`, { method: 'DELETE' }),

  createDeadline: (payload: { subjectId: string; title: string; date: string; type?: string; urgent?: boolean }) =>
    request<Deadline>('/api/deadlines', { method: 'POST', body: JSON.stringify(payload) }),

  updateDeadline: (id: string, payload: Partial<Pick<Deadline, 'title' | 'date' | 'urgent' | 'done'>>) =>
    request<Deadline>(`/api/deadlines/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  deleteDeadline: (id: string) => request<void>(`/api/deadlines/${id}`, { method: 'DELETE' }),

  logSession: (payload: { topicId?: string; subjectId?: string; durationMin: number; mode: string }) =>
    request<StatsResponse>('/api/sessions', { method: 'POST', body: JSON.stringify(payload) }),
};
