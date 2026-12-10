import { useState } from 'react';
import { X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { BootstrapResponse } from '../lib/types';
import { useUIStore } from '../store/useUIStore';

export function InboxPage({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const { showToast } = useUIStore();
  const [input, setInput] = useState('');
  const [targetTopicId, setTargetTopicId] = useState(data.topics[0]?.id ?? '');
  const [busy, setBusy] = useState(false);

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

  const handleTriage = async (id: string) => {
    const dest = targetTopicId || data.topics[0]?.id;
    if (!dest) {
      showToast('Crie um tópico primeiro');
      return;
    }
    await api.triageInbox(id, dest);
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
    const topicName = data.topics.find((t) => t.id === dest)?.title ?? 'tópico';
    showToast(`Movido para ${topicName}`);
  };

  const handleDelete = async (id: string) => {
    await api.deleteInbox(id);
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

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

      {data.topics.length > 0 && data.inbox.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs ax-text-muted">
          <span>Destino da triagem:</span>
          <select
            value={targetTopicId || data.topics[0].id}
            onChange={(e) => setTargetTopicId(e.target.value)}
            className="ax-input h-8 px-3 rounded-full text-xs max-w-full"
          >
            {data.topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="border-t ax-hairline divide-y divide-[var(--ax-hairline)] ax-stagger">
        {data.inbox.length ? (
          data.inbox.map((item) => (
            <div key={item.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-mono-code text-[10px] tracking-wider ax-text-muted w-10 shrink-0">{item.type}</span>
                <div className="min-w-0">
                  {item.url ? (
                    <a href={item.url} target="_blank" rel="noreferrer" className="text-[14px] ax-text-heading hover:underline break-words">
                      {item.title}
                    </a>
                  ) : (
                    <div className="text-[14px] ax-text-heading leading-snug break-words">{item.title}</div>
                  )}
                  <div className="text-xs ax-text-muted mt-0.5">{item.meta}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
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
          ))
        ) : (
          <div className="py-16 text-center text-xs ax-text-muted">Nenhum item pendente de triagem.</div>
        )}
      </div>
    </div>
  );
}
