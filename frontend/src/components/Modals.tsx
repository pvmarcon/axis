import { useEffect, useMemo, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useUIStore } from '../store/useUIStore';
import type { BootstrapResponse } from '../lib/types';

const DEFAULT_CATEGORIES = ['Faculdade', 'Programação', 'Concurso', 'Idiomas'];
const CUSTOM_CATS_KEY = 'axis_custom_categories_v1';

type TimeUnit = 'days' | 'months' | 'years';

function loadCustomCategories(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === 'string' && c.trim().length > 0) : [];
  } catch {
    return [];
  }
}

function saveCustomCategory(cat: string) {
  const clean = cat.trim();
  if (!clean) return;
  const existing = loadCustomCategories();
  if (existing.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
  try {
    localStorage.setItem(CUSTOM_CATS_KEY, JSON.stringify([...existing, clean]));
  } catch {
    // ignore
  }
}

function formatStructuredDue(amountStr: string, unit: TimeUnit): string {
  const n = parseInt(amountStr.trim(), 10);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (unit === 'days') return n === 1 ? 'Em 1 dia' : `Em ${n} dias`;
  if (unit === 'months') return n === 1 ? 'Em 1 mês' : `Em ${n} meses`;
  return n === 1 ? 'Em 1 ano' : `Em ${n} anos`;
}

export function Modals({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const { modal, setModal, showToast, goToView } = useUIStore();

  const [v1, setV1] = useState('');
  const [v2, setV2] = useState('');
  const [v3, setV3] = useState('Faculdade');
  const [busy, setBusy] = useState(false);

  // In-app custom category creator state
  const [customCategories, setCustomCategories] = useState<string[]>(loadCustomCategories);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState('');

  // Structured topic timeframe state (number + Dias/Meses/Anos)
  const [dueAmount, setDueAmount] = useState('');
  const [dueUnit, setDueUnit] = useState<TimeUnit>('days');
  const [topicSubjectId, setTopicSubjectId] = useState('');
  const [addToTodayQueue, setAddToTodayQueue] = useState(true);

  const allCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const c of customCategories) set.add(c);
    for (const s of data.subjects) {
      if (s.category?.trim()) set.add(s.category.trim());
    }
    return Array.from(set);
  }, [customCategories, data.subjects]);

  // Reset modal-specific defaults when opening a new modal
  useEffect(() => {
    if (!modal) return;
    setV1('');
    setV2('');
    setBusy(false);
    setAddingCategory(false);
    setNewCategoryDraft('');
    setDueAmount('');
    setDueUnit('days');
    setAddToTodayQueue(true);

    if (modal.type === 'new-subject') {
      setV3('Faculdade');
    } else if (modal.type === 'new-topic') {
      setTopicSubjectId(modal.subjectId || data.subjects[0]?.id || '');
    } else if (modal.type === 'new-deadline') {
      setV3(modal.subjectId || data.subjects[0]?.id || '');
    }
  }, [modal, data.subjects]);

  if (!modal) return null;

  const close = () => {
    setBusy(false);
    setModal(null);
  };

  const refresh = () => qc.invalidateQueries({ queryKey: ['bootstrap'] });

  const handleConfirmNewCategory = () => {
    const clean = newCategoryDraft.trim();
    if (!clean) return;
    saveCustomCategory(clean);
    setCustomCategories(loadCustomCategories());
    setV3(clean);
    setNewCategoryDraft('');
    setAddingCategory(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (modal.type === 'quick-capture') {
        if (!v1.trim()) {
          setBusy(false);
          return;
        }
        await api.createInbox({ title: v1.trim() });
        await refresh();
        showToast('Salvo no Inbox');
        close();
      } else if (modal.type === 'new-subject') {
        if (!v1.trim()) {
          setBusy(false);
          return;
        }
        const finalCategory = addingCategory && newCategoryDraft.trim() ? newCategoryDraft.trim() : v3;
        if (finalCategory && !DEFAULT_CATEGORIES.includes(finalCategory)) {
          saveCustomCategory(finalCategory);
          setCustomCategories(loadCustomCategories());
        }
        const created = await api.createSubject({ name: v1.trim(), category: finalCategory || 'Geral' });
        await refresh();
        showToast(`Matéria ${created.name} criada`);
        close();
        goToView('subject', { subjectId: created.id });
      } else if (modal.type === 'new-topic') {
        const targetSubId = topicSubjectId || modal.subjectId || data.subjects[0]?.id;
        if (!v1.trim() || !targetSubId) {
          setBusy(false);
          return;
        }
        const formattedDue = formatStructuredDue(dueAmount, dueUnit);
        const created = await api.createTopic({
          subjectId: targetSubId,
          title: v1.trim(),
          dueDate: formattedDue,
          todayQueue: addToTodayQueue,
        });
        await refresh();
        showToast('Tópico criado');
        close();
        goToView('topic', { subjectId: created.subjectId, topicId: created.id });
      } else if (modal.type === 'new-deadline') {
        if (!v1.trim()) {
          setBusy(false);
          return;
        }
        const targetSub = v3 && data.subjects.some((s) => s.id === v3) ? v3 : modal.subjectId || data.subjects[0]?.id || '';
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
        if (!v1.trim() || !v2.trim()) {
          setBusy(false);
          return;
        }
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
        if (!v1.trim()) {
          setBusy(false);
          return;
        }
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

  const previewDue = formatStructuredDue(dueAmount, dueUnit);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/72 backdrop-blur-[4px] flex items-center justify-center px-4"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <form
        onSubmit={handleSubmit}
        className="ax-panel-24 ax-modal-pop w-full max-w-md p-6 max-h-[88vh] overflow-y-auto"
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
            <div className="space-y-4 mb-5">
              <input
                autoFocus
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                placeholder="Nome (ex.: Cálculo II, Linux, Espanhol)"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />

              {/* Custom In-App Category Selector (No native OS dropdown) */}
              <div className="space-y-2">
                <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint block">Categoria</span>
                <div className="flex flex-wrap gap-2">
                  {allCategories.map((cat) => {
                    const selected = !addingCategory && v3 === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setV3(cat);
                          setAddingCategory(false);
                        }}
                        className={`h-9 px-3.5 rounded-full text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          selected ? 'ax-pill-primary' : 'ax-pill-ghost'
                        }`}
                        style={selected ? undefined : { border: '1px solid var(--ax-hairline)' }}
                      >
                        {selected && <Check className="w-3 h-3" strokeWidth={2.2} />}
                        {cat}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setAddingCategory((v) => !v)}
                    className={`h-9 px-3.5 rounded-full text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                      addingCategory ? 'ax-pill-primary' : 'ax-pill-ghost ax-text-muted'
                    }`}
                    style={addingCategory ? undefined : { border: '1px dashed var(--ax-hairline-strong)' }}
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                    Nova categoria
                  </button>
                </div>

                {addingCategory && (
                  <div className="flex items-center gap-2 pt-1.5 ax-reveal">
                    <input
                      autoFocus
                      value={newCategoryDraft}
                      onChange={(e) => setNewCategoryDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleConfirmNewCategory();
                        }
                      }}
                      placeholder="Ex.: Certificação, Música, Outro..."
                      className="ax-input flex-1 rounded-xl px-3.5 h-10 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleConfirmNewCategory}
                      disabled={!newCategoryDraft.trim()}
                      aria-label="Adicionar categoria"
                      className="ax-pill-primary w-10 h-10 shrink-0"
                    >
                      <Plus className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {modal.type === 'new-topic' && (
          <>
            <h3 className="font-serif-editorial text-[24px] ax-text-pure mb-1">Novo tópico</h3>
            <p className="text-xs ax-text-muted mb-4">
              {data.subjects.find((s) => s.id === (topicSubjectId || modal.subjectId))?.name || 'Escolha a matéria'}
            </p>
            <div className="space-y-4 mb-5">
              {/* Subject Pills (when user has multiple subjects, lets them switch right here) */}
              {data.subjects.length > 1 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint block">Matéria</span>
                  <div className="flex flex-wrap gap-1.5">
                    {data.subjects.map((sub) => {
                      const active = (topicSubjectId || modal.subjectId) === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setTopicSubjectId(sub.id)}
                          className={`h-8 px-3 rounded-full text-xs transition-all cursor-pointer ${
                            active ? 'ax-pill-primary' : 'ax-pill-ghost'
                          }`}
                          style={active ? undefined : { border: '1px solid var(--ax-hairline)' }}
                        >
                          {sub.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <input
                autoFocus
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                placeholder="Título do tópico ou tarefa"
                className="ax-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />

              {/* Structured Numeric Timeframe + Unit Bubble (Dias | Meses | Anos) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint">Prazo opcional</span>
                  {previewDue !== '—' && (
                    <span className="text-[11px] font-mono-code ax-text-heading">{previewDue}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={999}
                    value={dueAmount}
                    onChange={(e) => {
                      const onlyDigits = e.target.value.replace(/\D/g, '').slice(0, 3);
                      setDueAmount(onlyDigits);
                    }}
                    placeholder="Nº"
                    className="ax-input w-20 rounded-xl px-3 h-10 text-sm font-mono-code text-center"
                  />
                  <div
                    className="flex-1 grid grid-cols-3 p-1 rounded-full h-10"
                    style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}
                  >
                    {(
                      [
                        ['days', 'Dias'],
                        ['months', 'Meses'],
                        ['years', 'Anos'],
                      ] as [TimeUnit, string][]
                    ).map(([unitKey, label]) => {
                      const active = dueUnit === unitKey;
                      return (
                        <button
                          key={unitKey}
                          type="button"
                          onClick={() => setDueUnit(unitKey)}
                          className={`h-full rounded-full text-xs transition-all cursor-pointer ${
                            active ? 'ax-pill-primary' : 'ax-text-muted hover:text-[var(--ax-text-heading)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Add to Today's Queue Toggle */}
              <button
                type="button"
                onClick={() => setAddToTodayQueue((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-colors cursor-pointer"
                style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}
              >
                <span className="ax-text-heading">Incluir na fila de hoje</span>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                    addToTodayQueue ? 'ax-pill-primary' : ''
                  }`}
                  style={
                    addToTodayQueue
                      ? undefined
                      : { border: '1px solid var(--ax-hairline-strong)' }
                  }
                >
                  {addToTodayQueue && <Check className="w-3 h-3" strokeWidth={2.5} />}
                </span>
              </button>
            </div>
          </>
        )}

        {modal.type === 'new-deadline' && (
          <>
            <h3 className="font-serif-editorial text-[24px] ax-text-pure mb-4">Novo prazo</h3>
            <div className="space-y-3.5 mb-5">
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
              {data.subjects.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint block">Matéria</span>
                  <div className="flex flex-wrap gap-1.5">
                    {data.subjects.map((s) => {
                      const active = (data.subjects.some((item) => item.id === v3) ? v3 : modal.subjectId) === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setV3(s.id)}
                          className={`h-8 px-3 rounded-full text-xs transition-all cursor-pointer ${
                            active ? 'ax-pill-primary' : 'ax-pill-ghost'
                          }`}
                          style={active ? undefined : { border: '1px solid var(--ax-hairline)' }}
                        >
                          {s.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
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
