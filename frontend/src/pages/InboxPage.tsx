import { useState } from 'react';
import { ArrowRight, Loader2, Sparkles, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { loadAIConfig } from '../lib/aiConfig';
import { suggestInboxTriage, type TriageSuggestion } from '../lib/aiClient';
import type { BootstrapResponse } from '../lib/types';
import { useUIStore } from '../store/useUIStore';

export function InboxPage({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const { showToast, goToView } = useUIStore();
  const [input, setInput] = useState('');
  const [targetTopicId, setTargetTopicId] = useState(data.topics[0]?.id ?? '');
  const [busy, setBusy] = useState(false);

  // Per-item AI triage suggestions
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Record<string, TriageSuggestion>>({});

  const aiEnabled = loadAIConfig().enabled;

  const handleCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    setBusy(true);
    try {
      await api.createInbox({ title: input.trim() });
      setInput('');
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      showToast('Salvo no Inbox');
    } finally {
      setBusy(false);
    }
  };

  const handleTriage = async (id: string, explicitTopicId?: string) => {
    const dest = explicitTopicId || targetTopicId || data.topics[0]?.id;
    if (!dest) {
      showToast('Crie um tópico primeiro');
      return;
    }
    await api.triageInbox(id, dest);
    setSuggestions((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
    const topicName = data.topics.find((t) => t.id === dest)?.title ?? 'tópico';
    showToast(`Movido para ${topicName}`);
  };

  const handleSuggestAI = async (id: string, title: string, url?: string) => {
    if (!aiEnabled) {
      showToast('Configure sua chave de IA em Configurações');
      goToView('settings');
      return;
    }
    if (!data.topics.length) {
      showToast('Crie ao menos um tópico para usar a triagem inteligente');
      return;
    }
    setAiBusyId(id);
    try {
      const catalog = data.topics.map((t) => ({
        id: t.id,
        title: t.title,
        subjectName: data.subjects.find((s) => s.id === t.subjectId)?.name ?? 'Geral',
      }));
      const suggestion = await suggestInboxTriage({
        itemTitle: title,
        itemUrl: url,
        topics: catalog,
      });
      setSuggestions((prev) => ({ ...prev, [id]: suggestion }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao sugerir destino');
    } finally {
      setAiBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteInbox(id);
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const activeTarget = targetTopicId && data.topics.some((t) => t.id === targetTopicId) ? targetTopicId : data.topics[0]?.id ?? '';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 md:px-12 py-8 md:py-10 space-y-8">
      <div className="pb-6 border-b ax-hairline">
        <p className="text-[12px] uppercase tracking-[0.06em] ax-text-muted mb-2">Captura sem fricção</p>
        <h1 className="font-serif-editorial text-[32px] leading-[1.2] tracking-[-0.02em] ax-text-pure">Inbox</h1>
      </div>

      <form onSubmit={handleCapture} className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Cole um link, nome de PDF ou escreva uma ideia..."
          className="ax-input flex-1 min-w-0 rounded-full px-4 h-10 text-sm"
        />
        <button type="submit" disabled={busy} className="ax-pill-primary h-10 px-5 text-sm shrink-0">
          Capturar
        </button>
      </form>

      {/* In-App Destination Pills (no native system dropdown) */}
      {data.topics.length > 0 && data.inbox.length > 0 && (
        <div className="space-y-2">
          <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint block">Destino padrão da triagem</span>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {data.topics.map((t) => {
              const selected = activeTarget === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTargetTopicId(t.id)}
                  className={`h-8 px-3 rounded-full text-xs shrink-0 transition-all cursor-pointer ${
                    selected ? 'ax-pill-primary' : 'ax-pill-ghost'
                  }`}
                  style={selected ? undefined : { border: '1px solid var(--ax-hairline)' }}
                >
                  {t.title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="border-t ax-hairline divide-y divide-[var(--ax-hairline)] ax-stagger">
        {data.inbox.length ? (
          data.inbox.map((item) => {
            const sug = suggestions[item.id];
            const sugTopic = sug ? data.topics.find((t) => t.id === sug.topicId) : undefined;
            const sugSub = sugTopic ? data.subjects.find((s) => s.id === sugTopic.subjectId) : undefined;
            const isThinking = aiBusyId === item.id;

            return (
              <div key={item.id} className="py-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-baseline gap-3 min-w-0">
                    <span className="font-mono-code text-[10px] tracking-wider ax-text-muted w-10 shrink-0">{item.type}</span>
                    <div className="min-w-0">
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[14px] ax-text-heading hover:underline break-words"
                        >
                          {item.title}
                        </a>
                      ) : (
                        <div className="text-[14px] ax-text-heading leading-snug break-words">{item.title}</div>
                      )}
                      <div className="text-xs ax-text-muted mt-0.5">{item.meta}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {data.topics.length > 0 && (
                      <button
                        type="button"
                        disabled={isThinking}
                        onClick={() => void handleSuggestAI(item.id, item.title, item.url)}
                        title="Sugerir destino com IA"
                        className="ax-pill-ghost h-8 px-3 text-xs"
                        style={{ border: '1px solid var(--ax-hairline)' }}
                      >
                        {isThinking ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--atmo-accent-light)' }} strokeWidth={1.6} />
                        )}
                        Sugerir
                      </button>
                    )}
                    <button type="button" onClick={() => handleTriage(item.id)} className="ax-pill-ghost h-8 px-3.5 text-xs">
                      Mover para tópico
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="w-8 h-8 rounded-full flex items-center justify-center ax-text-faint hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)] transition-colors cursor-pointer"
                      title="Arquivar"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {sug && sugTopic && (
                  <div className="ax-panel-16 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ax-reveal">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs ax-text-pure">
                        <Sparkles className="w-3 h-3 shrink-0" style={{ color: 'var(--atmo-accent-light)' }} />
                        <span className="truncate">
                          {sugSub?.name ? `${sugSub.name} · ` : ''}
                          {sugTopic.title}
                        </span>
                      </div>
                      <p className="text-[11.5px] ax-text-muted">{sug.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTriage(item.id, sugTopic.id)}
                      className="ax-pill-primary h-7 px-3 text-[11px] shrink-0"
                    >
                      Aceitar
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="py-16 text-center text-xs ax-text-muted">Nenhum item pendente de triagem.</div>
        )}
      </div>
    </div>
  );
}
