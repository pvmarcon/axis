import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { BootstrapResponse } from '../lib/types';
import { useUIStore } from '../store/useUIStore';
import { ThresholdDoorSVG } from '../components/Artwork';

export function ReviewsPage({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const { goToView, showToast } = useUIStore();
  const [flipped, setFlipped] = useState(false);
  const [completedInSession, setCompletedInSession] = useState(0);
  const [grading, setGrading] = useState(false);

  const dueList = data.flashcards.filter((f) => f.due);
  const card = dueList[0];

  const handleGrade = async (rating: 1 | 2 | 3 | 4) => {
    if (!card || grading) return;
    setGrading(true);
    try {
      const res = await api.reviewFlashcard(card.id, rating);
      setFlipped(false);
      setCompletedInSession((c) => c + 1);
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      showToast(`Próxima revisão em ${res.humanLabel}`);
    } finally {
      setGrading(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      if (!card) return;
      if (e.code === 'Space' && !flipped) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped) {
        if (e.key === '1') handleGrade(1);
        if (e.key === '2') handleGrade(2);
        if (e.key === '3') handleGrade(3);
        if (e.key === '4') handleGrade(4);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, flipped, grading]);

  const total = dueList.length + completedInSession;
  const pct = total ? Math.round((completedInSession / total) * 100) : 100;

  if (!card) {
    const isEmpty = data.flashcards.length === 0;
    return (
      <div className="max-w-2xl mx-auto px-5 py-14 text-center space-y-6">
        <ThresholdDoorSVG />
        <div className="space-y-2.5 max-w-md mx-auto">
          <h1 className="font-serif-editorial text-[32px] leading-[1.2] tracking-[-0.02em] ax-text-pure">
            {isEmpty ? 'Nenhum flashcard ainda.' : 'Revisões concluídas.'}
          </h1>
          <p className="text-sm ax-text-body leading-relaxed">
            {isEmpty
              ? 'Crie uma matéria e abra um tópico para adicionar seus primeiros flashcards de revisão espaçada.'
              : 'Todos os cards pendentes foram reagendados no banco SQLite. Sua retenção permanece estável.'}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button type="button" onClick={() => goToView('today')} className="ax-pill-primary h-10 px-5 text-sm">
            Voltar para Hoje
          </button>
        </div>
      </div>
    );
  }

  const sub = data.subjects.find((s) => s.id === card.subjectId);

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 md:px-10 py-10 space-y-8">
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs ax-text-muted">
          <span className="uppercase tracking-[0.06em]">Revisão espaçada · SRS</span>
          <span className="font-mono-code">
            {completedInSession} / {total}
          </span>
        </div>
        <div className="w-full h-[2px] rounded-full overflow-hidden" style={{ background: 'var(--ax-hairline-strong)' }}>
          <div className="h-full transition-all duration-500" style={{ width: `${pct}%`, background: 'var(--ax-text-pure)' }} />
        </div>
      </div>

      <div key={card.id} className="ax-panel-24 p-6 sm:p-8 md:p-10 min-h-[300px] flex flex-col justify-between gap-8 ax-reveal">
        <div>
          <div className="flex items-center justify-between text-xs ax-text-muted mb-6">
            <span>{sub?.name}</span>
            <span className="hidden sm:inline">Espaço para revelar</span>
          </div>
          <h2 className="font-serif-editorial text-[23px] sm:text-[28px] leading-[1.3] tracking-[-0.015em] ax-text-pure">
            {card.front}
          </h2>
          {flipped && (
            <div className="mt-6 pt-5 border-t ax-hairline ax-reveal">
              <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint">Resposta</span>
              <p className="mt-2.5 text-[14.5px] leading-[1.65] ax-text-body">{card.back}</p>
            </div>
          )}
        </div>

        {!flipped ? (
          <div>
            <button type="button" onClick={() => setFlipped(true)} className="ax-pill-primary h-11 px-6 text-[14px]">
              Mostrar resposta
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 ax-reveal">
            <button type="button" disabled={grading} onClick={() => handleGrade(1)} className="ax-pill-ghost h-11 px-3 flex-col gap-0.5 text-xs">
              <span className="ax-text-heading">De novo</span>
              <span className="font-mono-code text-[10px] ax-text-faint">10 min · 1</span>
            </button>
            <button type="button" disabled={grading} onClick={() => handleGrade(2)} className="ax-pill-ghost h-11 px-3 flex-col gap-0.5 text-xs">
              <span className="ax-text-heading">Difícil</span>
              <span className="font-mono-code text-[10px] ax-text-faint">1 dia · 2</span>
            </button>
            <button type="button" disabled={grading} onClick={() => handleGrade(3)} className="ax-pill-primary h-11 px-3 flex-col gap-0.5 text-xs">
              <span>Bom</span>
              <span className="font-mono-code text-[10px] opacity-65">Auto · 3</span>
            </button>
            <button type="button" disabled={grading} onClick={() => handleGrade(4)} className="ax-pill-ghost h-11 px-3 flex-col gap-0.5 text-xs">
              <span className="ax-text-heading">Fácil</span>
              <span className="font-mono-code text-[10px] ax-text-faint">Longo · 4</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
