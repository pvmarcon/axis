export interface Settings {
  userName: string;
  dailyGoalMin: number;
  onboarded: boolean;
  updatedAt?: string;
}

export interface Subject {
  id: string;
  name: string;
  category: string;
  weeklyGoalH: number;
  modules: string[];
  studiedWeekH: number;
  topicCount: number;
  doneCount: number;
  updatedAt?: string;
  createdAt: string;
}

export interface Resource {
  id: string;
  topicId: string;
  type: string;
  title: string;
  url: string;
  filePath?: string;
  meta: string;
  sizeBytes: number;
  updatedAt?: string;
  createdAt: string;
}

export interface Topic {
  id: string;
  subjectId: string;
  title: string;
  status: string;
  nextReview: string;
  dueDate: string;
  todayQueue: boolean;
  doneToday: boolean;
  noteHtml: string;
  resources: Resource[];
  updatedAt: string;
  createdAt: string;
}

export interface Flashcard {
  id: string;
  subjectId: string;
  topicId: string;
  front: string;
  back: string;
  intervalDays: number;
  easeFactor: number;
  reps: number;
  lapses: number;
  nextReviewAt: string;
  due: boolean;
  updatedAt?: string;
  createdAt: string;
}

export interface InboxItem {
  id: string;
  type: string;
  title: string;
  url: string;
  meta: string;
  updatedAt?: string;
  createdAt: string;
}

export interface Deadline {
  id: string;
  subjectId: string;
  title: string;
  date: string;
  type: string;
  urgent: boolean;
  done: boolean;
  updatedAt?: string;
  createdAt: string;
}

export interface StudySession {
  id: string;
  topicId: string;
  topicTitle: string;
  subjectId: string;
  subjectName: string;
  durationMin: number;
  mode: string;
  startedAt: string;
  updatedAt?: string;
}

export interface Tombstone {
  entity: string;
  id: string;
  deletedAt: string;
}

export interface ChartPoint {
  day: string;
  short: string;
  mins: number;
  subject: string;
}

export interface HeatmapCell {
  date: string;
  label: string;
  mins: number;
  level: number;
}

export interface SubjectDistribution {
  subjectId: string;
  name: string;
  studiedWeekH: number;
  weeklyGoalH: number;
}

export interface StatsResponse {
  studiedTodayMin: number;
  dailyGoalMin: number;
  studiedWeekMin: number;
  weekDeltaPct: number;
  streakDays: number;
  bestStreakDays: number;
  retentionPct: number;
  storageBytes: number;
  pdfCount: number;
  chart14d: ChartPoint[];
  chart4w: ChartPoint[];
  heatmap: HeatmapCell[];
  distribution: SubjectDistribution[];
  recentSessions: StudySession[];
}

export interface BootstrapResponse {
  settings: Settings;
  subjects: Subject[];
  topics: Topic[];
  flashcards: Flashcard[];
  inbox: InboxItem[];
  deadlines: Deadline[];
  sessions: StudySession[];
  tombstones: Tombstone[];
  stats: StatsResponse;
  serverTime?: string;
}

export interface SyncRequest {
  settings?: Settings;
  subjects: Subject[];
  topics: Topic[];
  flashcards: Flashcard[];
  inbox: InboxItem[];
  deadlines: Deadline[];
  sessions: StudySession[];
  tombstones: Tombstone[];
}
