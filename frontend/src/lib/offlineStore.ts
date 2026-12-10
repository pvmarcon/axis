import type {
  BootstrapResponse,
  ChartPoint,
  Deadline,
  Flashcard,
  HeatmapCell,
  InboxItem,
  Resource,
  Settings,
  StatsResponse,
  StudySession,
  Subject,
  SubjectDistribution,
  SyncRequest,
  Tombstone,
  Topic,
} from './types';

const DB_KEY = 'axis_local_db_v1';
const DIRTY_KEY = 'axis_sync_dirty_v1';

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    }
  } catch {
    // fallback below
  }
  const rand = Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-4);
  return `${prefix}-${rand}`;
}

function dayKeyUTC(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function ddMM(date: Date): string {
  const d = String(date.getUTCDate()).padStart(2, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

function ddOnly(date: Date): string {
  return String(date.getUTCDate()).padStart(2, '0');
}

function addDaysUTC(base: Date, deltaDays: number): Date {
  const d = new Date(base.getTime());
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d;
}

function defaultEmptyState(): BootstrapResponse {
  const base: BootstrapResponse = {
    settings: {
      userName: '',
      dailyGoalMin: 180,
      onboarded: false,
      updatedAt: '',
    },
    subjects: [],
    topics: [],
    flashcards: [],
    inbox: [],
    deadlines: [],
    sessions: [],
    tombstones: [],
    stats: {
      studiedTodayMin: 0,
      dailyGoalMin: 180,
      studiedWeekMin: 0,
      weekDeltaPct: 0,
      streakDays: 0,
      bestStreakDays: 0,
      retentionPct: 0,
      storageBytes: 0,
      pdfCount: 0,
      chart14d: [],
      chart4w: [],
      heatmap: [],
      distribution: [],
      recentSessions: [],
    },
  };
  return recomputeDerived(base);
}

/**
 * Recomputes all derived aggregates (subject progress, flashcard `due`, stats charts, heatmap, streak)
 * so the app works identically offline and online without waiting for the server.
 */
export function recomputeDerived(state: BootstrapResponse): BootstrapResponse {
  const now = new Date();
  const nowMs = now.getTime();
  const todayKey = dayKeyUTC(now);
  const weekStartKey = dayKeyUTC(addDaysUTC(now, -6));
  const prevWeekStartKey = dayKeyUTC(addDaysUTC(now, -13));

  const sessions = Array.isArray(state.sessions) ? state.sessions : [];
  const topics = Array.isArray(state.topics) ? state.topics : [];
  const subjects = Array.isArray(state.subjects) ? state.subjects : [];
  const flashcards = (Array.isArray(state.flashcards) ? state.flashcards : []).map((fc) => ({
    ...fc,
    due: !fc.nextReviewAt || new Date(fc.nextReviewAt).getTime() <= nowMs,
  }));
  const inbox = Array.isArray(state.inbox) ? state.inbox : [];
  const deadlines = Array.isArray(state.deadlines) ? state.deadlines : [];
  const tombstones = Array.isArray(state.tombstones) ? state.tombstones : [];

  const topicMap = new Map<string, Topic>(topics.map((t) => [t.id, t]));
  const subjectMap = new Map<string, Subject>(subjects.map((s) => [s.id, s]));

  // Weekly minutes per subject
  const weekMinBySub = new Map<string, number>();
  const minsByDay = new Map<string, number>();
  const topSubByDay = new Map<string, Map<string, number>>();

  let studiedTodayMin = 0;
  let studiedWeekMin = 0;
  let studiedPrevWeekMin = 0;

  const enrichedSessions: StudySession[] = [...sessions]
    .sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''))
    .map((ses) => {
      const topicTitle = ses.topicTitle || topicMap.get(ses.topicId)?.title || 'Foco livre';
      const subjectName = ses.subjectName || subjectMap.get(ses.subjectId)?.name || 'Geral';
      const parsed = new Date(ses.startedAt);
      const validDate = Number.isNaN(parsed.getTime()) ? now : parsed;
      const dk = dayKeyUTC(validDate);

      minsByDay.set(dk, (minsByDay.get(dk) ?? 0) + ses.durationMin);
      let daySubMap = topSubByDay.get(dk);
      if (!daySubMap) {
        daySubMap = new Map<string, number>();
        topSubByDay.set(dk, daySubMap);
      }
      daySubMap.set(subjectName, (daySubMap.get(subjectName) ?? 0) + ses.durationMin);

      if (dk === todayKey) studiedTodayMin += ses.durationMin;
      if (dk >= weekStartKey) {
        studiedWeekMin += ses.durationMin;
        if (ses.subjectId) {
          weekMinBySub.set(ses.subjectId, (weekMinBySub.get(ses.subjectId) ?? 0) + ses.durationMin);
        }
      } else if (dk >= prevWeekStartKey) {
        studiedPrevWeekMin += ses.durationMin;
      }

      return { ...ses, topicTitle, subjectName };
    });

  // Subject derived counts
  const enrichedSubjects: Subject[] = subjects.map((sub) => {
    const subTopics = topics.filter((t) => t.subjectId === sub.id);
    const doneCount = subTopics.filter((t) => t.status === 'Dominado' || t.doneToday).length;
    const weekH = Math.round(((weekMinBySub.get(sub.id) ?? 0) / 60) * 10) / 10;
    return {
      ...sub,
      modules: Array.isArray(sub.modules) ? sub.modules : [],
      topicCount: subTopics.length,
      doneCount,
      studiedWeekH: weekH,
    };
  });

  // Week delta %
  let weekDeltaPct = 0;
  if (studiedPrevWeekMin > 0) {
    weekDeltaPct = Math.trunc(((studiedWeekMin - studiedPrevWeekMin) / studiedPrevWeekMin) * 100);
  } else if (studiedWeekMin > 0) {
    weekDeltaPct = 100;
  }

  // Current & best streak
  let streakDays = 0;
  for (let i = 0; i < 365; i++) {
    const k = dayKeyUTC(addDaysUTC(now, -i));
    if ((minsByDay.get(k) ?? 0) > 0) {
      streakDays++;
    } else if (i === 0) {
      continue;
    } else {
      break;
    }
  }
  let bestStreakDays = streakDays;
  let run = 0;
  for (let i = 111; i >= 0; i--) {
    const k = dayKeyUTC(addDaysUTC(now, -i));
    if ((minsByDay.get(k) ?? 0) > 0) {
      run++;
      if (run > bestStreakDays) bestStreakDays = run;
    } else {
      run = 0;
    }
  }

  // 14-day chart
  const chart14d: ChartPoint[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDaysUTC(now, -i);
    const k = dayKeyUTC(d);
    const mins = minsByDay.get(k) ?? 0;
    let mainSub = 'Descanso';
    let bestMin = 0;
    const daySubs = topSubByDay.get(k);
    if (daySubs) {
      for (const [subName, sm] of daySubs.entries()) {
        if (sm > bestMin) {
          bestMin = sm;
          mainSub = subName;
        }
      }
    }
    chart14d.push({
      day: ddMM(d),
      short: ddOnly(d),
      mins,
      subject: mainSub,
    });
  }

  // 4-week chart
  const chart4w: ChartPoint[] = [];
  for (let w = 3; w >= 0; w--) {
    let totalW = 0;
    for (let d = 0; d < 7; d++) {
      const k = dayKeyUTC(addDaysUTC(now, -(w * 7 + d)));
      totalW += minsByDay.get(k) ?? 0;
    }
    const avg = Math.trunc(totalW / 7);
    const avgLabel =
      avg < 60
        ? `Média ${avg} min/dia`
        : `Média ${Math.trunc(avg / 60)}h ${String(avg % 60).padStart(2, '0')}m/dia`;
    const idx = 4 - w;
    chart4w.push({
      day: `Semana ${idx}`,
      short: `S${idx}`,
      mins: totalW,
      subject: avgLabel,
    });
  }

  // 16-week heatmap
  const heatmap: HeatmapCell[] = [];
  for (let i = 111; i >= 0; i--) {
    const d = addDaysUTC(now, -i);
    const k = dayKeyUTC(d);
    const mins = minsByDay.get(k) ?? 0;
    let level = 0;
    if (mins >= 120) level = 4;
    else if (mins >= 80) level = 3;
    else if (mins >= 45) level = 2;
    else if (mins > 0) level = 1;
    heatmap.push({
      date: k,
      label: ddMM(d),
      mins,
      level,
    });
  }

  // Subject distribution
  const distribution: SubjectDistribution[] = enrichedSubjects.map((s) => ({
    subjectId: s.id,
    name: s.name,
    studiedWeekH: s.studiedWeekH,
    weeklyGoalH: s.weeklyGoalH,
  }));

  // Retention %
  let totalReps = 0;
  let totalLapses = 0;
  for (const fc of flashcards) {
    totalReps += fc.reps || 0;
    totalLapses += fc.lapses || 0;
  }
  const retentionPct = totalReps + totalLapses > 0 ? Math.trunc((totalReps / (totalReps + totalLapses)) * 100) : 0;

  // Attachments count & size
  let pdfCount = 0;
  let resourceBytes = 0;
  for (const t of topics) {
    for (const r of t.resources ?? []) {
      if (r.filePath) pdfCount++;
      resourceBytes += r.sizeBytes || 0;
    }
  }
  const storageBytes = state.stats?.storageBytes && state.stats.storageBytes > resourceBytes ? state.stats.storageBytes : resourceBytes;

  const stats: StatsResponse = {
    studiedTodayMin,
    dailyGoalMin: state.settings.dailyGoalMin || 180,
    studiedWeekMin,
    weekDeltaPct,
    streakDays,
    bestStreakDays,
    retentionPct,
    storageBytes,
    pdfCount,
    chart14d,
    chart4w,
    heatmap,
    distribution,
    recentSessions: enrichedSessions.slice(0, 8),
  };

  return {
    ...state,
    subjects: enrichedSubjects,
    topics: topics.map((t) => ({ ...t, resources: Array.isArray(t.resources) ? t.resources : [] })),
    flashcards,
    inbox,
    deadlines,
    sessions: enrichedSessions,
    tombstones,
    stats,
  };
}

let mutationCounter = 0;

export function getMutationVersion(): number {
  return mutationCounter;
}

export function isLocalDirty(): boolean {
  try {
    return localStorage.getItem(DIRTY_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setLocalDirty(dirty: boolean): void {
  try {
    if (dirty) localStorage.setItem(DIRTY_KEY, 'true');
    else localStorage.removeItem(DIRTY_KEY);
  } catch {
    // ignore quota/private mode errors
  }
}

export function readLocalDB(): BootstrapResponse {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return defaultEmptyState();
    const parsed = JSON.parse(raw) as Partial<BootstrapResponse>;
    const merged: BootstrapResponse = {
      ...defaultEmptyState(),
      ...parsed,
      settings: {
        userName: parsed.settings?.userName ?? '',
        dailyGoalMin: parsed.settings?.dailyGoalMin ?? 180,
        onboarded: Boolean(parsed.settings?.onboarded),
        updatedAt: parsed.settings?.updatedAt ?? '',
      },
    };
    return recomputeDerived(merged);
  } catch {
    return defaultEmptyState();
  }
}

function writeLocalDB(state: BootstrapResponse, markDirty: boolean): BootstrapResponse {
  const computed = recomputeDerived(state);
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(computed));
  } catch {
    // ignore quota errors
  }
  if (markDirty) {
    mutationCounter++;
    setLocalDirty(true);
  }
  return computed;
}

export function replaceLocalDBFromServer(remote: BootstrapResponse, versionAtStart: number): BootstrapResponse {
  // If no new local mutations happened while sync was in-flight, replace cleanly and clear dirty flag
  const hasNewerLocalMutations = mutationCounter !== versionAtStart;
  const computed = writeLocalDB(remote, false);
  if (!hasNewerLocalMutations) {
    setLocalDirty(false);
  }
  return computed;
}

export function buildSyncPayload(): SyncRequest {
  const db = readLocalDB();
  // Only include settings if user actually updated/onboarded locally; prevents an uninitialized device from touching server settings
  const includeSettings = Boolean(db.settings.updatedAt || db.settings.onboarded || db.settings.userName.trim());
  return {
    settings: includeSettings ? db.settings : undefined,
    subjects: db.subjects,
    topics: db.topics,
    flashcards: db.flashcards,
    inbox: db.inbox,
    deadlines: db.deadlines,
    sessions: db.sessions,
    tombstones: db.tombstones,
  };
}

function addTombstone(tombstones: Tombstone[], entity: string, id: string, deletedAt: string): Tombstone[] {
  const filtered = tombstones.filter((tb) => !(tb.entity === entity && tb.id === id));
  filtered.push({ entity, id, deletedAt });
  return filtered;
}

// Mirrors backend/internal/srs/fsrs.go
function scheduleFlashcard(rating: 1 | 2 | 3 | 4, prevInterval: number, prevEase: number, reps: number, lapses: number) {
  const now = new Date();
  let ease = prevEase < 1.3 ? 2.5 : prevEase;
  let nextInterval = 1;
  let nextReps = reps;
  let nextLapses = lapses;

  if (rating === 1) {
    nextInterval = 10 / (24 * 60);
    ease = Math.max(1.3, ease - 0.2);
    nextReps = 0;
    nextLapses++;
    return {
      intervalDays: nextInterval,
      easeFactor: ease,
      reps: nextReps,
      lapses: nextLapses,
      nextReviewAt: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
      humanLabel: '10 min',
    };
  }

  if (rating === 2) {
    nextInterval = reps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    ease = Math.max(1.3, ease - 0.15);
    nextReps++;
  } else if (rating === 3) {
    if (reps === 0) nextInterval = 1;
    else if (reps === 1) nextInterval = 4;
    else nextInterval = Math.max(1, Math.round(prevInterval * ease));
    nextReps++;
  } else if (rating === 4) {
    nextInterval = reps === 0 ? 4 : Math.max(4, Math.round(prevInterval * ease * 1.3));
    ease = Math.min(3.0, ease + 0.15);
    nextReps++;
  }

  const days = Math.max(1, Math.round(nextInterval));
  const humanLabel = days === 1 ? '1 dia' : `${days} dias`;
  return {
    intervalDays: days,
    easeFactor: ease,
    reps: nextReps,
    lapses: nextLapses,
    nextReviewAt: new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString(),
    humanLabel,
  };
}

export const localMutations = {
  updateSettings(payload: Partial<Settings>): Settings {
    const db = readLocalDB();
    const ts = nowIso();
    const updated: Settings = {
      userName: payload.userName !== undefined ? payload.userName.trim() : db.settings.userName,
      dailyGoalMin:
        payload.dailyGoalMin !== undefined && payload.dailyGoalMin >= 15
          ? payload.dailyGoalMin
          : db.settings.dailyGoalMin,
      onboarded: payload.onboarded !== undefined ? payload.onboarded : db.settings.onboarded,
      updatedAt: ts,
    };
    writeLocalDB({ ...db, settings: updated }, true);
    return updated;
  },

  createSubject(payload: { name: string; category: string; weeklyGoalH?: number; modules?: string[] }): Subject {
    const db = readLocalDB();
    const ts = nowIso();
    const subject: Subject = {
      id: makeId('sub'),
      name: payload.name.trim(),
      category: payload.category?.trim() || 'Geral',
      weeklyGoalH: payload.weeklyGoalH && payload.weeklyGoalH > 0 ? payload.weeklyGoalH : 4,
      modules: payload.modules?.length ? payload.modules : ['Fundamentos'],
      studiedWeekH: 0,
      topicCount: 0,
      doneCount: 0,
      updatedAt: ts,
      createdAt: ts,
    };
    writeLocalDB({ ...db, subjects: [...db.subjects, subject] }, true);
    return subject;
  },

  deleteSubject(id: string): void {
    const db = readLocalDB();
    const ts = nowIso();
    let tombstones = addTombstone(db.tombstones, 'subjects', id, ts);
    const removedTopics = db.topics.filter((t) => t.subjectId === id);
    const removedTopicIds = new Set(removedTopics.map((t) => t.id));
    for (const t of removedTopics) {
      tombstones = addTombstone(tombstones, 'topics', t.id, ts);
      for (const r of t.resources ?? []) {
        tombstones = addTombstone(tombstones, 'resources', r.id, ts);
      }
    }
    for (const fc of db.flashcards) {
      if (fc.subjectId === id || removedTopicIds.has(fc.topicId)) {
        tombstones = addTombstone(tombstones, 'flashcards', fc.id, ts);
      }
    }
    for (const dl of db.deadlines) {
      if (dl.subjectId === id) {
        tombstones = addTombstone(tombstones, 'deadlines', dl.id, ts);
      }
    }

    writeLocalDB(
      {
        ...db,
        subjects: db.subjects.filter((s) => s.id !== id),
        topics: db.topics.filter((t) => t.subjectId !== id),
        flashcards: db.flashcards.filter((f) => f.subjectId !== id && !removedTopicIds.has(f.topicId)),
        deadlines: db.deadlines.filter((d) => d.subjectId !== id),
        tombstones,
      },
      true
    );
  },

  createTopic(payload: { subjectId: string; title: string; status?: string; dueDate?: string; todayQueue?: boolean }): Topic {
    const db = readLocalDB();
    const ts = nowIso();
    const title = payload.title.trim();
    const topic: Topic = {
      id: makeId('top'),
      subjectId: payload.subjectId,
      title,
      status: payload.status || 'A estudar',
      nextReview: 'Em 1 dia',
      dueDate: payload.dueDate || 'Em breve',
      todayQueue: Boolean(payload.todayQueue),
      doneToday: false,
      noteHtml: `<h2>${title}</h2><p>Comece suas anotações, resumos e perguntas-chave aqui.</p>`,
      resources: [],
      updatedAt: ts,
      createdAt: ts,
    };
    writeLocalDB({ ...db, topics: [...db.topics, topic] }, true);
    return topic;
  },

  updateTopic(
    id: string,
    payload: Partial<Pick<Topic, 'title' | 'status' | 'nextReview' | 'dueDate' | 'todayQueue' | 'doneToday' | 'noteHtml'>>
  ): Topic {
    const db = readLocalDB();
    const ts = nowIso();
    let updatedTopic: Topic | null = null;
    const topics = db.topics.map((t) => {
      if (t.id !== id) return t;
      updatedTopic = {
        ...t,
        ...payload,
        updatedAt: ts,
      };
      return updatedTopic;
    });
    if (!updatedTopic) throw new Error('Tópico não encontrado');
    writeLocalDB({ ...db, topics }, true);
    return updatedTopic;
  },

  deleteTopic(id: string): void {
    const db = readLocalDB();
    const ts = nowIso();
    let tombstones = addTombstone(db.tombstones, 'topics', id, ts);
    const target = db.topics.find((t) => t.id === id);
    if (target) {
      for (const r of target.resources ?? []) {
        tombstones = addTombstone(tombstones, 'resources', r.id, ts);
      }
    }
    for (const fc of db.flashcards) {
      if (fc.topicId === id) {
        tombstones = addTombstone(tombstones, 'flashcards', fc.id, ts);
      }
    }
    writeLocalDB(
      {
        ...db,
        topics: db.topics.filter((t) => t.id !== id),
        flashcards: db.flashcards.filter((f) => f.topicId !== id),
        tombstones,
      },
      true
    );
  },

  createResource(topicId: string, payload: { type?: string; title: string; url?: string; meta?: string }): Resource {
    const db = readLocalDB();
    const ts = nowIso();
    const res: Resource = {
      id: makeId('res'),
      topicId,
      type: payload.type || 'link',
      title: payload.title.trim(),
      url: payload.url?.trim() || '',
      meta: payload.meta?.trim() || 'Recurso externo',
      sizeBytes: 0,
      updatedAt: ts,
      createdAt: ts,
    };
    const topics = db.topics.map((t) =>
      t.id === topicId ? { ...t, resources: [...(t.resources ?? []), res] } : t
    );
    writeLocalDB({ ...db, topics }, true);
    return res;
  },

  addUploadedResource(topicId: string, resource: Resource): Resource {
    const db = readLocalDB();
    const topics = db.topics.map((t) => {
      if (t.id !== topicId) return t;
      const existing = (t.resources ?? []).filter((r) => r.id !== resource.id);
      return { ...t, resources: [...existing, resource] };
    });
    writeLocalDB({ ...db, topics }, false);
    return resource;
  },

  deleteResource(id: string): void {
    const db = readLocalDB();
    const ts = nowIso();
    const tombstones = addTombstone(db.tombstones, 'resources', id, ts);
    const topics = db.topics.map((t) => ({
      ...t,
      resources: (t.resources ?? []).filter((r) => r.id !== id),
    }));
    writeLocalDB({ ...db, topics, tombstones }, true);
  },

  createFlashcard(payload: { subjectId?: string; topicId: string; front: string; back: string }): Flashcard {
    const db = readLocalDB();
    const ts = nowIso();
    const subjectId = payload.subjectId || db.topics.find((t) => t.id === payload.topicId)?.subjectId || '';
    const card: Flashcard = {
      id: makeId('fc'),
      subjectId,
      topicId: payload.topicId,
      front: payload.front.trim(),
      back: payload.back.trim(),
      intervalDays: 0,
      easeFactor: 2.5,
      reps: 0,
      lapses: 0,
      nextReviewAt: ts,
      due: true,
      updatedAt: ts,
      createdAt: ts,
    };
    writeLocalDB({ ...db, flashcards: [...db.flashcards, card] }, true);
    return card;
  },

  reviewFlashcard(id: string, rating: 1 | 2 | 3 | 4): { id: string; nextReviewAt: string; humanLabel: string; intervalDays: number } {
    const db = readLocalDB();
    const ts = nowIso();
    const card = db.flashcards.find((f) => f.id === id);
    if (!card) throw new Error('Flashcard não encontrado');

    const sched = scheduleFlashcard(rating, card.intervalDays, card.easeFactor, card.reps, card.lapses);
    const flashcards = db.flashcards.map((f) =>
      f.id === id
        ? {
            ...f,
            intervalDays: sched.intervalDays,
            easeFactor: sched.easeFactor,
            reps: sched.reps,
            lapses: sched.lapses,
            nextReviewAt: sched.nextReviewAt,
            due: false,
            updatedAt: ts,
          }
        : f
    );
    writeLocalDB({ ...db, flashcards }, true);
    return {
      id,
      nextReviewAt: sched.nextReviewAt,
      humanLabel: sched.humanLabel,
      intervalDays: sched.intervalDays,
    };
  },

  deleteFlashcard(id: string): void {
    const db = readLocalDB();
    const ts = nowIso();
    const tombstones = addTombstone(db.tombstones, 'flashcards', id, ts);
    writeLocalDB(
      {
        ...db,
        flashcards: db.flashcards.filter((f) => f.id !== id),
        tombstones,
      },
      true
    );
  },

  createInbox(payload: { title: string; url?: string; type?: string }): InboxItem {
    const db = readLocalDB();
    const ts = nowIso();
    const item: InboxItem = {
      id: makeId('in'),
      type: payload.type || 'link',
      title: payload.title.trim(),
      url: payload.url?.trim() || '',
      meta: 'Agora',
      updatedAt: ts,
      createdAt: ts,
    };
    writeLocalDB({ ...db, inbox: [item, ...db.inbox] }, true);
    return item;
  },

  triageInbox(id: string, topicId: string): { resourceId: string; topicId: string } {
    const db = readLocalDB();
    const ts = nowIso();
    const item = db.inbox.find((i) => i.id === id);
    if (!item) throw new Error('Item não encontrado');

    const res: Resource = {
      id: makeId('res'),
      topicId,
      type: item.type || 'link',
      title: item.title,
      url: item.url,
      meta: 'Triado da Inbox',
      sizeBytes: 0,
      updatedAt: ts,
      createdAt: ts,
    };
    const topics = db.topics.map((t) =>
      t.id === topicId ? { ...t, resources: [...(t.resources ?? []), res] } : t
    );
    const tombstones = addTombstone(db.tombstones, 'inbox_items', id, ts);
    writeLocalDB(
      {
        ...db,
        topics,
        inbox: db.inbox.filter((i) => i.id !== id),
        tombstones,
      },
      true
    );
    return { resourceId: res.id, topicId };
  },

  deleteInbox(id: string): void {
    const db = readLocalDB();
    const ts = nowIso();
    const tombstones = addTombstone(db.tombstones, 'inbox_items', id, ts);
    writeLocalDB(
      {
        ...db,
        inbox: db.inbox.filter((i) => i.id !== id),
        tombstones,
      },
      true
    );
  },

  createDeadline(payload: { subjectId: string; title: string; date: string; type?: string; urgent?: boolean }): Deadline {
    const db = readLocalDB();
    const ts = nowIso();
    const dl: Deadline = {
      id: makeId('dl'),
      subjectId: payload.subjectId,
      title: payload.title.trim(),
      date: payload.date,
      type: payload.type || 'Entrega',
      urgent: Boolean(payload.urgent),
      done: false,
      updatedAt: ts,
      createdAt: ts,
    };
    writeLocalDB({ ...db, deadlines: [...db.deadlines, dl] }, true);
    return dl;
  },

  updateDeadline(id: string, payload: Partial<Pick<Deadline, 'title' | 'date' | 'urgent' | 'done'>>): Deadline {
    const db = readLocalDB();
    const ts = nowIso();
    let updated: Deadline | null = null;
    const deadlines = db.deadlines.map((d) => {
      if (d.id !== id) return d;
      updated = { ...d, ...payload, updatedAt: ts };
      return updated;
    });
    if (!updated) throw new Error('Prazo não encontrado');
    writeLocalDB({ ...db, deadlines }, true);
    return updated;
  },

  deleteDeadline(id: string): void {
    const db = readLocalDB();
    const ts = nowIso();
    const tombstones = addTombstone(db.tombstones, 'deadlines', id, ts);
    writeLocalDB(
      {
        ...db,
        deadlines: db.deadlines.filter((d) => d.id !== id),
        tombstones,
      },
      true
    );
  },

  logSession(payload: { topicId?: string; subjectId?: string; durationMin: number; mode: string }): StatsResponse {
    const db = readLocalDB();
    const ts = nowIso();
    const topic = payload.topicId ? db.topics.find((t) => t.id === payload.topicId) : undefined;
    const subjectId = payload.subjectId || topic?.subjectId || '';
    const subject = subjectId ? db.subjects.find((s) => s.id === subjectId) : undefined;

    const session: StudySession = {
      id: makeId('ses'),
      topicId: payload.topicId || '',
      topicTitle: topic?.title || 'Foco livre',
      subjectId,
      subjectName: subject?.name || 'Geral',
      durationMin: payload.durationMin > 0 ? payload.durationMin : 1,
      mode: payload.mode || 'Foco',
      startedAt: ts,
      updatedAt: ts,
    };

    const next = writeLocalDB({ ...db, sessions: [session, ...db.sessions] }, true);
    return next.stats;
  },
};
