import { useRef, useState } from 'react';
import { ExternalLink, PanelRight, Sparkles, Trash2, Upload } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api, resolveFileUrl } from '../lib/api';
import type { BootstrapResponse } from '../lib/types';
import { useUIStore } from '../store/useUIStore';
import { TiptapEditor } from '../components/TiptapEditor';
import { TopicAIPanel } from '../components/TopicAIPanel';

export function TopicWorkspacePage({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const { activeTopicId, goToView, setModal, timerRunning, startTimer, pauseTimer, showToast } = useUIStore();

  const [splitView, setSplitView] = useState(true);
  const [rightPanel, setRightPanel] = useState<'closed' | 'resources' | 'ai'>('resources');
  const [mobileTab, setMobileTab] = useState<'notes' | 'pdf' | 'resources' | 'ai'>('notes');
  const [uploading, setUploading] = useState(false);
  const [noteRevision, setNoteRevision] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const topic = data.topics.find((t) => t.id === activeTopicId) ?? data.topics[0];
  if (!topic) return null;

  const sub = data.subjects.find((s) => s.id === topic.subjectId) ?? data.subjects[0];
  const pdfResource = topic.resources.find((r) => r.type === 'PDF' && r.url);
  const topicCards = data.flashcards.filter((f) => f.topicId === topic.id);

  const handleStatusChange = async (status: string) => {
    await api.updateTopic(topic.id, { status });
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
    showToast(`Estado atualizado para ${status}`);
  };

  const handleSaveNote = async (html: string) => {
    await api.updateTopic(topic.id, { noteHtml: html });
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const handleApplyAINote = async (generatedHtml: string, mode: 'replace' | 'append') => {
    const nextHtml = mode === 'replace' ? generatedHtml : `${topic.noteHtml || ''}\n${generatedHtml}`;
    await api.updateTopic(topic.id, { noteHtml: nextHtml });
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
    setNoteRevision((r) => r + 1);
    setMobileTab('notes');
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await api.uploadPDF(topic.id, file);
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      setSplitView(true);
      showToast(`Arquivo ${file.name} anexado ao tópico`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível anexar o arquivo');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteResource = async (resId: string) => {
    await api.deleteResource(resId);
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
    showToast('Recurso removido');
  };

  const showPdfDesktop = Boolean(pdfResource) && splitView;

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] md:h-[calc(100vh-var(--ax-focus-bar-h,0px))]">
      <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={handlePdfUpload} />

      {/* Topbar */}
      <div
        className="min-h-14 px-4 md:px-6 py-2 border-b ax-hairline flex flex-wrap items-center justify-between gap-2.5 shrink-0"
        style={{ background: 'var(--ax-canvas)' }}
      >
        <div className="flex items-center gap-2 text-xs min-w-0">
          <button
            type="button"
            onClick={() => goToView('subject', { subjectId: sub.id })}
            className="ax-text-muted hover:text-[var(--ax-text-pure)] transition-colors shrink-0 cursor-pointer"
          >
            {sub.name}
          </button>
          <span className="ax-text-faint">/</span>
          <span className="ax-text-heading truncate max-w-[160px] sm:max-w-sm">{topic.title}</span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={topic.status}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="h-8 px-3 rounded-full text-xs cursor-pointer ax-input"
          >
            {['A estudar', 'Estudando', 'Revisando', 'Dominado'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {pdfResource ? (
            <button
              type="button"
              onClick={() => setSplitView((v) => !v)}
              className={`hidden md:inline-flex h-8 px-3.5 text-xs ax-pill-ghost ${splitView ? 'ax-text-pure' : 'ax-text-muted'}`}
              style={splitView ? { border: '1px solid var(--ax-hairline-strong)' } : undefined}
            >
              PDF + Notas
            </button>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="hidden md:inline-flex h-8 px-3.5 text-xs ax-pill-ghost"
            >
              <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
              {uploading ? 'Enviando...' : 'Anexar PDF'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setRightPanel((cur) => (cur === 'ai' ? 'resources' : 'ai'));
              setMobileTab((cur) => (cur === 'ai' ? 'notes' : 'ai'));
            }}
            className={`h-8 px-3 text-xs ax-pill-ghost ${rightPanel === 'ai' || mobileTab === 'ai' ? 'ax-text-pure' : 'ax-text-muted'}`}
            style={{
              border:
                rightPanel === 'ai' || mobileTab === 'ai'
                  ? '1px solid var(--ax-hairline-strong)'
                  : '1px solid var(--ax-hairline)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--atmo-accent-light)' }} strokeWidth={1.6} />
            IA
          </button>

          <button
            type="button"
            onClick={() => {
              if (timerRunning) {
                pauseTimer();
                showToast('Modo foco pausado');
              } else {
                startTimer(topic.id);
                showToast(`Modo foco ativo em ${topic.title}`);
              }
            }}
            className="ax-pill-primary h-8 px-3.5 text-xs"
          >
            {timerRunning ? 'Pausar' : 'Foco'}
          </button>

          <button
            type="button"
            onClick={() => setRightPanel((cur) => (cur === 'closed' ? 'resources' : 'closed'))}
            title="Painel lateral"
            className="hidden lg:inline-flex w-8 h-8 rounded-full items-center justify-center ax-pill-ghost"
          >
            <PanelRight className="w-3.5 h-3.5" strokeWidth={1.4} />
          </button>
        </div>
      </div>

      {/* Mobile Tabs */}
      <div className="flex md:hidden border-b ax-hairline px-4 gap-5 text-xs shrink-0 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setMobileTab('notes')}
          className={`py-2.5 border-b shrink-0 ${mobileTab === 'notes' ? 'border-[var(--ax-text-pure)] ax-text-pure' : 'border-transparent ax-text-muted'}`}
        >
          Notas
        </button>
        {pdfResource && (
          <button
            type="button"
            onClick={() => setMobileTab('pdf')}
            className={`py-2.5 border-b shrink-0 ${mobileTab === 'pdf' ? 'border-[var(--ax-text-pure)] ax-text-pure' : 'border-transparent ax-text-muted'}`}
          >
            PDF
          </button>
        )}
        <button
          type="button"
          onClick={() => setMobileTab('resources')}
          className={`py-2.5 border-b shrink-0 ${mobileTab === 'resources' ? 'border-[var(--ax-text-pure)] ax-text-pure' : 'border-transparent ax-text-muted'}`}
        >
          Recursos ({topic.resources.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('ai')}
          className={`py-2.5 border-b shrink-0 inline-flex items-center gap-1 ${mobileTab === 'ai' ? 'border-[var(--ax-text-pure)] ax-text-pure' : 'border-transparent ax-text-muted'}`}
        >
          <Sparkles className="w-3 h-3" style={{ color: 'var(--atmo-accent-light)' }} />
          IA
        </button>
      </div>

      {/* Workspace Panes */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Pane: Real PDF Viewer */}
        {pdfResource && (
          <div
            className={`${showPdfDesktop ? 'md:flex md:w-[46%]' : 'md:hidden'} ${mobileTab === 'pdf' ? 'flex w-full' : 'hidden'} flex-col border-r ax-hairline min-w-0`}
            style={{ background: 'var(--ax-sidebar)' }}
          >
            <div className="h-11 px-4 border-b ax-hairline flex items-center justify-between text-xs shrink-0 gap-2">
              <span className="truncate ax-text-muted">{pdfResource.title}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] ax-text-muted hover:text-[var(--ax-text-pure)] cursor-pointer"
                >
                  + PDF
                </button>
                <a
                  href={resolveFileUrl(pdfResource.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="ax-text-muted hover:text-[var(--ax-text-pure)]"
                  title="Abrir PDF em nova aba"
                >
                  <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.4} />
                </a>
              </div>
            </div>
            <div className="flex-1 min-h-0 bg-[#18181b]">
              <iframe title={pdfResource.title} src={resolveFileUrl(pdfResource.url)} className="w-full h-full border-0" />
            </div>
          </div>
        )}

        {/* Center Pane: Real Tiptap Editor */}
        <div className={`${mobileTab === 'notes' ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 overflow-hidden`}>
          <TiptapEditor
            topicId={topic.id}
            initialHtml={topic.noteHtml}
            externalRevision={noteRevision}
            onSave={handleSaveNote}
            onCreateFlashcard={() =>
              setModal({
                type: 'new-flashcard',
                topicId: topic.id,
                topicTitle: topic.title,
                subjectId: topic.subjectId,
              })
            }
          />
        </div>

        {/* Right AI Panel (desktop when rightPanel==='ai' or mobile when mobileTab==='ai') */}
        <aside
          className={`${rightPanel === 'ai' ? 'md:flex md:w-80 lg:w-[340px]' : 'md:hidden'} ${
            mobileTab === 'ai' ? 'flex w-full' : 'hidden'
          } flex-col border-l ax-hairline ax-sidebar min-h-0 shrink-0`}
        >
          <TopicAIPanel
            topicId={topic.id}
            subjectId={topic.subjectId}
            subjectName={sub?.name ?? 'Estudos'}
            topicTitle={topic.title}
            noteHtml={topic.noteHtml}
            onApplyNoteHtml={handleApplyAINote}
            onClose={() => {
              setRightPanel('resources');
              setMobileTab('notes');
            }}
          />
        </aside>

        {/* Right Inspector: Resources & Flashcards */}
        <aside
          className={`${rightPanel === 'resources' ? 'lg:flex lg:w-72' : 'lg:hidden'} ${
            mobileTab === 'resources' ? 'flex w-full' : 'hidden'
          } flex-col border-l ax-hairline ax-sidebar overflow-y-auto p-5 space-y-8 shrink-0`}
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint">Recursos</span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="text-xs ax-text-muted hover:text-[var(--ax-text-pure)] cursor-pointer"
                >
                  {uploading ? '...' : '+ PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setModal({ type: 'new-resource', topicId: topic.id })}
                  className="text-xs ax-text-muted hover:text-[var(--ax-text-pure)] cursor-pointer"
                >
                  + Link
                </button>
              </div>
            </div>
            <div className="divide-y divide-[var(--ax-hairline)]">
              {topic.resources.length ? (
                topic.resources.map((r) => (
                  <div key={r.id} className="py-2.5 group flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {r.url ? (
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[13px] ax-text-heading hover:underline truncate block"
                        >
                          {r.title}
                        </a>
                      ) : (
                        <div className="text-[13px] ax-text-heading truncate">{r.title}</div>
                      )}
                      <div className="text-[11.5px] ax-text-muted mt-0.5 truncate">
                        <span className="font-mono-code text-[10px] mr-1.5">{r.type}</span>
                        {r.meta}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteResource(r.id)}
                      className="opacity-0 group-hover:opacity-100 ax-text-faint hover:text-[var(--ax-text-pure)] p-1 transition-opacity cursor-pointer"
                      title="Remover"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.4} />
                    </button>
                  </div>
                ))
              ) : (
                <p className="text-xs ax-text-faint">Envie um PDF ou anexe links deste tópico.</p>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint">Flashcards ({topicCards.length})</span>
              <button
                type="button"
                onClick={() =>
                  setModal({
                    type: 'new-flashcard',
                    topicId: topic.id,
                    topicTitle: topic.title,
                    subjectId: topic.subjectId,
                  })
                }
                className="text-xs ax-text-muted hover:text-[var(--ax-text-pure)] cursor-pointer"
              >
                Novo
              </button>
            </div>
            <div className="divide-y divide-[var(--ax-hairline)]">
              {topicCards.length ? (
                topicCards.map((c) => (
                  <div key={c.id} className="py-2.5 space-y-1">
                    <div className="text-[12.5px] ax-text-heading leading-snug">{c.front}</div>
                    <div className="text-[11.5px] ax-text-muted line-clamp-2">{c.back}</div>
                  </div>
                ))
              ) : (
                <p className="text-xs ax-text-faint">Nenhum flashcard neste tópico.</p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
