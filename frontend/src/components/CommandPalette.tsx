import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useUIStore } from '../store/useUIStore';
import type { BootstrapResponse } from '../lib/types';

export function CommandPalette({ data }: { data: BootstrapResponse }) {
  const {
    cmdOpen,
    setCmdOpen,
    goToView,
    toggleTheme,
    setForceAuthScreen,
    setModal,
    timerRunning,
    startTimer,
    pauseTimer,
  } = useUIStore();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen(!cmdOpen);
      } else if (e.key === 'Escape' && cmdOpen) {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cmdOpen, setCmdOpen]);

  if (!cmdOpen) return null;

  const q = query.toLowerCase().trim();
  const items = [
    {
      label: timerRunning ? 'Pausar modo foco' : 'Iniciar modo foco',
      hint: 'Timer',
      run: () => (timerRunning ? pauseTimer() : startTimer()),
    },
    { label: 'Alternar tema escuro e claro', hint: 'Aparência', run: () => toggleTheme() },
    { label: 'Nova matéria', hint: 'Criar', run: () => setModal({ type: 'new-subject' }) },
    { label: 'Capturar item no Inbox', hint: 'Inbox', run: () => setModal({ type: 'quick-capture' }) },
    { label: 'Trocar conta / Tela de entrada', hint: 'Conta', run: () => setForceAuthScreen(true) },
    { label: 'Ir para Hoje', hint: 'Navegação', run: () => goToView('today') },
    { label: 'Ir para Sala de Estudo', hint: 'Foco imersivo', run: () => goToView('study') },
    { label: 'Ir para Revisões', hint: 'Navegação', run: () => goToView('reviews') },
    { label: 'Ir para Prazos', hint: 'Navegação', run: () => goToView('schedule') },
    { label: 'Ir para Constância', hint: 'Navegação', run: () => goToView('stats') },
    { label: 'Ir para Configurações', hint: 'IA · Sincronização', run: () => goToView('settings') },
    ...data.subjects.map((s) => ({
      label: s.name,
      hint: s.category,
      run: () => goToView('subject', { subjectId: s.id }),
    })),
    ...data.topics.map((t) => ({
      label: t.title,
      hint: data.subjects.find((s) => s.id === t.subjectId)?.name ?? 'Tópico',
      run: () => goToView('topic', { subjectId: t.subjectId, topicId: t.id }),
    })),
  ].filter((i) => i.label.toLowerCase().includes(q) || i.hint.toLowerCase().includes(q));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] flex items-start justify-center pt-[14vh] px-4"
      onClick={(e) => e.target === e.currentTarget && setCmdOpen(false)}
    >
      <div className="ax-panel-16 ax-modal-pop w-full max-w-lg overflow-hidden" style={{ boxShadow: 'var(--ax-shadow-stage)' }}>
        <div className="flex items-center gap-3 px-4 py-3.5 border-b ax-hairline">
          <Search className="w-4 h-4 ax-text-muted shrink-0" strokeWidth={1.4} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir para matéria, tópico, comando ou nota..."
            className="bg-transparent w-full text-sm ax-text-pure focus:outline-none"
          />
          <span className="kbd">ESC</span>
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {items.length ? (
            items.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setCmdOpen(false);
                  setQuery('');
                  item.run();
                }}
                className="w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-left text-[13px] ax-row-hover cursor-pointer"
              >
                <span className="ax-text-heading truncate pr-3">{item.label}</span>
                <span className="text-[11px] ax-text-faint shrink-0">{item.hint}</span>
              </button>
            ))
          ) : (
            <div className="p-8 text-center text-xs ax-text-muted">Sem resultados para "{query}".</div>
          )}
        </div>
      </div>
    </div>
  );
}
