import { Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { BootstrapResponse } from '../lib/types';
import { useUIStore } from '../store/useUIStore';
import { CheckCircle } from '../components/Artwork';

export function SchedulePage({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const { activeSubjectId, setModal, showToast } = useUIStore();

  const toggleDone = async (id: string, current: boolean) => {
    await api.updateDeadline(id, { done: !current });
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const remove = async (id: string) => {
    await api.deleteDeadline(id);
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
    showToast('Prazo removido');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 md:px-12 py-8 md:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b ax-hairline">
        <div>
          <p className="text-[12px] uppercase tracking-[0.06em] ax-text-muted mb-2">Calendário de compromissos</p>
          <h1 className="font-serif-editorial text-[32px] leading-[1.2] tracking-[-0.02em] ax-text-pure">Prazos</h1>
        </div>
        <button
          type="button"
          onClick={() => setModal({ type: 'new-deadline', subjectId: activeSubjectId || data.subjects[0]?.id || '' })}
          className="ax-pill-primary h-9 px-4 text-xs self-start sm:self-auto"
        >
          Novo prazo
        </button>
      </div>

      <div className="divide-y divide-[var(--ax-hairline)] ax-stagger">
        {data.deadlines.length ? (
          data.deadlines.map((d) => {
            const sub = data.subjects.find((s) => s.id === d.subjectId);
            return (
              <div key={d.id} className="py-4 flex items-center justify-between gap-3 group">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle checked={d.done} onClick={() => toggleDone(d.id, d.done)} label="Marcar prazo" />
                  <div className="min-w-0">
                    <div className={`text-[14px] transition-colors ${d.done ? 'line-through ax-text-faint' : 'ax-text-heading'}`}>
                      {d.title}
                    </div>
                    <div className="text-xs ax-text-muted mt-0.5">
                      {sub?.name} · {d.type}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className={`font-mono-code text-xs ${d.urgent && !d.done ? 'ax-text-pure' : 'ax-text-muted'}`}>{d.date}</span>
                  <button
                    type="button"
                    onClick={() => remove(d.id)}
                    className="opacity-0 group-hover:opacity-100 ax-text-faint hover:text-[var(--ax-text-pure)] transition-opacity cursor-pointer"
                    title="Remover prazo"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.4} />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="py-16 text-center text-xs ax-text-muted">Nenhum prazo cadastrado.</div>
        )}
      </div>
    </div>
  );
}
