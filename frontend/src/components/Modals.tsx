import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useUIStore } from '../store/useUIStore';
import type { BootstrapResponse } from '../lib/types';

export function Modals({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const { modal, setModal, showToast, goToView } = useUIStore();

  const [v1, setV1] = useState('');
  const [v2, setV2] = useState('');
  const [v3, setV3] = useState('Faculdade');
  const [busy, setBusy] = useState(false);

  if (!modal) return null;

  const close = () => {
    setV1('');
    setV2('');
    setV3('Faculdade');
    setBusy(false);
    setModal(null);
  };

  const refresh = () => qc.invalidateQueries({ queryKey: ['bootstrap'] });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (modal.type === 'quick-capture') {
        if (!v1.trim()) return;
        await api.createInbox({ title: v1.trim() });
        await refresh();
        showToast('Salvo no Inbox');
        close();
      } else if (modal.type === 'new-subject') {
        if (!v1.trim()) return;
        const created = await api.createSubject({ name: v1.trim(), category: v3 });
        await refresh();
        showToast(`Matéria ${created.name} criada`);
        close();
        goToView('subject', { subjectId: created.id });
      } else if (modal.type === 'new-topic') {
        if (!v1.trim()) return;
        const created = await api.createTopic({ subjectId: modal.subjectId, title: v1.trim(), dueDate: v2.trim() || '—' });
        await refresh();
        showToast('Tópico criado');
        close();
        goToView('topic', { subjectId: created.subjectId, topicId: created.id });
      } else if (modal.type === 'new-deadline') {
        if (!v1.trim()) return;
        const targetSub = v3 && data.subjects.some((s) => s.id === v3) ? v3 : modal.subjectId;
        await api.createDeadline({
          subjectId: targetSub,
          title: v1.trim(),
          date: v2.trim() || 'Próx. semana',
          urgent: true,
        });
        await refresh();
        showToast('Prazo salvo');
        close();
      } else if (modal.type === 'new-flashcard') {
        if (!v1.trim() || !v2.trim()) return;
        await api.createFlashcard({
          subjectId: modal.subjectId,
          topicId: modal.topicId,
          front: v1.trim(),
          back: v2.trim(),
        });
        await refresh();
        showToast('Flashcard salvo na fila de revisão');
        close();
      } else if (modal.type === 'new-resource') {
        if (!v1.trim()) return;
        await api.createResource(modal.topicId, {
          title: v1.trim(),
          url: v2.trim(),
        });
        await refresh();
        showToast('Recurso anexado ao tópico');
        close();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar');
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] flex items-center justify-center px-4"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <form
        onSubmit={handleSubmit}
        className="ax-panel-24 ax-modal-pop w-full max-w-md p-6"
        style={{ boxShadow: 'var(--ax-shadow-stage)' }}
      >
        {modal.type === 'quick-capture' && (
          <>
            <h3 className="font-serif-editorial text-[24px] ax-text-pure mb-1">Captura rápida</h3>
            <p className="text-xs ax-text-muted mb-5">Envie para o Inbox agora e classifique depois.</p>
            <input
              autoFocus
              value={v1}
              onChange={(e) => setV1(e.target.value)}
              placeholder="Link, nome de PDF ou anotação..."
              className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm mb-5"
            />
          </>
        )}

        {modal.type === 'new-subject' && (
          <>
            <h3 className="font-serif-editorial text-[24px] ax-text-pure mb-4">Nova matéria</h3>
            <div className="space-y-3 mb-5">
              <input
                autoFocus
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                placeholder="Nome (ex.: Cálculo II, Go, Espanhol)"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              <select value={v3} onChange={(e) => setV3(e.target.value)} className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm">
                <option value="Faculdade">Faculdade</option>
                <option value="Programação">Programação</option>
                <option value="Concurso">Concurso</option>
                <option value="Idiomas">Idiomas</option>
              </select>
            </div>
          </>
        )}

        {modal.type === 'new-topic' && (
          <>
            <h3 className="font-serif-editorial text-[24px] ax-text-pure mb-1">Novo tópico</h3>
            <p className="text-xs ax-text-muted mb-5">
              {data.subjects.find((s) => s.id === modal.subjectId)?.name}
            </p>
            <div className="space-y-3 mb-5">
              <input
                autoFocus
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                placeholder="Título do tópico"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                value={v2}
                onChange={(e) => setV2(e.target.value)}
                placeholder="Prazo opcional (ex.: Em 3 dias)"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
          </>
        )}

        {modal.type === 'new-deadline' && (
          <>
            <h3 className="font-serif-editorial text-[24px] ax-text-pure mb-4">Novo prazo</h3>
            <div className="space-y-3 mb-5">
              <input
                autoFocus
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                placeholder="Ex.: Prova P3 ou Entrega Trabalho"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                value={v2}
                onChange={(e) => setV2(e.target.value)}
                placeholder="Ex.: Sex · 18:00"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              <select
                value={data.subjects.some((s) => s.id === v3) ? v3 : modal.subjectId}
                onChange={(e) => setV3(e.target.value)}
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              >
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {modal.type === 'new-flashcard' && (
          <>
            <h3 className="font-serif-editorial text-[24px] ax-text-pure mb-1">Novo flashcard</h3>
            <p className="text-xs ax-text-muted mb-5 truncate">{modal.topicTitle}</p>
            <div className="space-y-3 mb-5">
              <input
                autoFocus
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                placeholder="Pergunta (frente)"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              <textarea
                rows={3}
                value={v2}
                onChange={(e) => setV2(e.target.value)}
                placeholder="Resposta (verso)"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
          </>
        )}

        {modal.type === 'new-resource' && (
          <>
            <h3 className="font-serif-editorial text-[24px] ax-text-pure mb-1">Adicionar link ou vídeo</h3>
            <p className="text-xs ax-text-muted mb-5">Para arquivos PDF, use o botão Anexar PDF no painel do tópico.</p>
            <div className="space-y-3 mb-5">
              <input
                autoFocus
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                placeholder="Título do material"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                value={v2}
                onChange={(e) => setV2(e.target.value)}
                placeholder="https://..."
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
          </>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="ax-pill-ghost h-9 px-4 text-xs">
            Cancelar
          </button>
          <button type="submit" disabled={busy} className="ax-pill-primary h-9 px-5 text-xs">
            {busy ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  );
}
