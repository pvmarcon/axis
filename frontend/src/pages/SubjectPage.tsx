import { useState } from 'react';
import type { BootstrapResponse } from '../lib/types';
import { useUIStore } from '../store/useUIStore';
import { StatusIndicator } from '../components/Artwork';

export function SubjectPage({ data }: { data: BootstrapResponse }) {
  const { activeSubjectId, goToView, setModal } = useUIStore();
  const [tab, setTab] = useState<'topics' | 'resources' | 'deadlines' | 'flashcards'>('topics');
  const [filter, setFilter] = useState('all');

  const sub = data.subjects.find((s) => s.id === activeSubjectId) ?? data.subjects[0];
  if (!sub) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center space-y-4">
        <p className="text-sm ax-text-muted">Nenhuma matéria cadastrada ainda.</p>
        <button type="button" onClick={() => setModal({ type: 'new-subject' })} className="ax-pill-primary h-9 px-5 text-xs">
          Criar primeira matéria
        </button>
      </div>
    );
  }

  const subTopics = data.topics.filter((t) => t.subjectId === sub.id);
  const filtered = filter === 'all' ? subTopics : subTopics.filter((t) => t.status === filter);
  const subResources = subTopics.flatMap((t) => t.resources.map((r) => ({ ...r, topicTitle: t.title, topicId: t.id })));
  const subDeadlines = data.deadlines.filter((d) => d.subjectId === sub.id);
  const subCards = data.flashcards.filter((f) => f.subjectId === sub.id);

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 md:px-12 py-8 md:py-10">
      {/* Mobile Subject Pills */}
      <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-4">
        {data.subjects.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => goToView('subject', { subjectId: s.id })}
            className={`h-8 px-3 rounded-full text-xs whitespace-nowrap shrink-0 ${s.id === sub.id ? 'ax-pill-primary' : 'ax-pill-ghost'}`}
          >
            {s.name}
          </button>
        ))}
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 md:pb-8 border-b ax-hairline">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-[12px] uppercase tracking-[0.06em] ax-text-muted mb-2">
            {sub.category} · {sub.modules.join(' · ')}
          </p>
          <h1 className="font-serif-editorial text-[30px] md:text-[42px] leading-[1.2] tracking-[-0.02em] ax-text-pure">
            {sub.name}
          </h1>
        </div>
        <div className="text-xs ax-text-muted pb-1 shrink-0">
          Semana{' '}
          <span className="font-mono-code ax-text-heading ml-1">
            {sub.studiedWeekH}h / {sub.weeklyGoalH}h
          </span>
        </div>
      </div>

      {/* Underline Tabs */}
      <div className="flex items-center gap-5 border-b ax-hairline overflow-x-auto">
        {(
          [
            ['topics', `Tópicos (${subTopics.length})`],
            ['resources', `PDFs & Links (${subResources.length})`],
            ['deadlines', `Prazos (${subDeadlines.length})`],
            ['flashcards', `Flashcards (${subCards.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-3.5 text-[13px] whitespace-nowrap border-b transition-colors shrink-0 cursor-pointer ${
              tab === id ? 'border-[var(--ax-text-pure)] ax-text-pure' : 'border-transparent ax-text-muted hover:text-[var(--ax-text-heading)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'topics' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-1 overflow-x-auto max-w-full">
              {['all', 'A estudar', 'Estudando', 'Revisando', 'Dominado'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`h-8 px-3 rounded-full text-xs whitespace-nowrap transition-colors ${filter === f ? 'ax-nav-link is-active' : 'ax-nav-link'}`}
                >
                  {f === 'all' ? 'Todos' : f}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setModal({ type: 'new-topic', subjectId: sub.id })}
              className="ax-pill-primary h-8 px-4 text-xs shrink-0"
            >
              Novo tópico
            </button>
          </div>
          <div className="border-t ax-hairline divide-y divide-[var(--ax-hairline)] ax-stagger">
            {filtered.length ? (
              filtered.map((t) => {
                const pdf = t.resources.find((r) => r.type === 'PDF');
                return (
                  <div
                    key={t.id}
                    onClick={() => goToView('topic', { subjectId: t.subjectId, topicId: t.id })}
                    className="py-4 px-2 -mx-2 rounded-lg flex items-center justify-between gap-4 ax-row-hover cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] sm:text-[14.5px] ax-text-heading truncate">{t.title}</div>
                      <div className="text-xs ax-text-muted mt-0.5 flex items-center gap-2 truncate">
                        <span>Revisão: {t.nextReview}</span>
                        {pdf && (
                          <>
                            <span className="ax-text-faint">·</span>
                            <span className="truncate">{pdf.title}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="hidden sm:inline font-mono-code text-xs ax-text-faint">{t.dueDate}</span>
                      <StatusIndicator status={t.status} />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center text-xs ax-text-muted">Nenhum tópico neste estado.</div>
            )}
          </div>
        </>
      )}

      {tab === 'resources' && (
        <div className="border-t ax-hairline divide-y divide-[var(--ax-hairline)] mt-4 ax-stagger">
          {subResources.length ? (
            subResources.map((r) => (
              <div
                key={r.id}
                onClick={() => goToView('topic', { subjectId: sub.id, topicId: r.topicId })}
                className="py-4 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 ax-row-hover cursor-pointer"
              >
                <div className="flex items-baseline gap-3 min-w-0">
                  <span className="font-mono-code text-[10px] tracking-wider ax-text-muted w-10 shrink-0">{r.type}</span>
                  <div className="min-w-0">
                    <div className="text-[14px] ax-text-heading truncate">{r.title}</div>
                    <div className="text-xs ax-text-muted mt-0.5 truncate">
                      {r.topicTitle} · {r.meta}
                    </div>
                  </div>
                </div>
                <span className="text-xs ax-text-muted shrink-0">Abrir →</span>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-xs ax-text-muted">Nenhum arquivo ou link anexado.</div>
          )}
        </div>
      )}

      {tab === 'deadlines' && (
        <div className="border-t ax-hairline divide-y divide-[var(--ax-hairline)] mt-4 ax-stagger">
          {subDeadlines.length ? (
            subDeadlines.map((d) => (
              <div key={d.id} className="py-4 flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] ax-text-heading">{d.title}</div>
                  <div className="text-xs ax-text-muted mt-0.5">{d.type}</div>
                </div>
                <span className={`font-mono-code text-xs shrink-0 ${d.urgent ? 'ax-text-pure' : 'ax-text-muted'}`}>{d.date}</span>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-xs ax-text-muted">Sem prazos nesta matéria.</div>
          )}
        </div>
      )}

      {tab === 'flashcards' && (
        <div className="border-t ax-hairline divide-y divide-[var(--ax-hairline)] mt-4 ax-stagger">
          {subCards.length ? (
            subCards.map((c) => (
              <div key={c.id} className="py-4 space-y-1.5">
                <div className="text-[14px] ax-text-heading">{c.front}</div>
                <div className="text-xs ax-text-body leading-relaxed">{c.back}</div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-xs ax-text-muted">Nenhum flashcard vinculado ainda.</div>
          )}
        </div>
      )}
    </div>
  );
}
