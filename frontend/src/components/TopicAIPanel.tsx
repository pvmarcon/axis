import { useState } from 'react';
import { ArrowUp, Check, FileText, Layers, Loader2, MessageSquare, Plus, Settings, Sparkles, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { AI_PROVIDERS, loadAIConfig } from '../lib/aiConfig';
import {
  askFeynmanTutor,
  generateFlashcardsFromTopic,
  organizeNoteWithAI,
  type ChatTurn,
  type GeneratedFlashcard,
} from '../lib/aiClient';
import { useUIStore } from '../store/useUIStore';
import { ProviderLogo } from './ProviderLogos';

interface TopicAIPanelProps {
  topicId: string;
  subjectId: string;
  subjectName: string;
  topicTitle: string;
  noteHtml: string;
  onApplyNoteHtml: (html: string, mode: 'replace' | 'append') => Promise<void>;
  onClose?: () => void;
}

type AITab = 'cards' | 'note' | 'tutor';

export function TopicAIPanel({
  topicId,
  subjectId,
  subjectName,
  topicTitle,
  noteHtml,
  onApplyNoteHtml,
  onClose,
}: TopicAIPanelProps) {
  const qc = useQueryClient();
  const { goToView, showToast } = useUIStore();

  const cfg = loadAIConfig();
  const providerMeta = AI_PROVIDERS.find((p) => p.id === cfg.provider) ?? AI_PROVIDERS[0];

  const [tab, setTab] = useState<AITab>('cards');

  // Flashcard generation state
  const [genCards, setGenCards] = useState<GeneratedFlashcard[]>([]);
  const [savedIndices, setSavedIndices] = useState<Set<number>>(new Set());
  const [loadingCards, setLoadingCards] = useState(false);

  // Note structuring state
  const [draftHtml, setDraftHtml] = useState('');
  const [loadingNote, setLoadingNote] = useState(false);

  // Feynman tutor state
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [promptInput, setPromptInput] = useState('');
  const [loadingTutor, setLoadingTutor] = useState(false);

  if (!cfg.enabled) {
    return (
      <div className="flex flex-col h-full p-5 justify-between">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--atmo-accent-light)' }} strokeWidth={1.6} />
              <span className="text-xs uppercase tracking-[0.06em] ax-text-heading">Assistente IA</span>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-full flex items-center justify-center ax-text-faint hover:text-[var(--ax-text-pure)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="ax-panel-16 p-4 space-y-3">
            <h3 className="font-serif-editorial text-[20px] leading-snug ax-text-pure">
              Ative a IA neste tópico.
            </h3>
            <p className="text-xs ax-text-muted leading-relaxed">
              Adicione sua chave do Gemini, Claude, ChatGPT ou DeepSeek nas Configurações para gerar flashcards, estruturar suas notas e revisar no método Feynman.
            </p>
            <button
              type="button"
              onClick={() => goToView('settings')}
              className="ax-pill-primary h-9 px-4 text-xs w-full"
            >
              <Settings className="w-3.5 h-3.5" strokeWidth={1.6} />
              Configurar IA
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGenerateCards = async () => {
    if (loadingCards) return;
    setLoadingCards(true);
    setSavedIndices(new Set());
    try {
      const cards = await generateFlashcardsFromTopic({
        subjectName,
        topicTitle,
        noteHtml,
        count: 5,
      });
      setGenCards(cards);
      showToast(`${cards.length} flashcards gerados`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao gerar flashcards');
    } finally {
      setLoadingCards(false);
    }
  };

  const handleSaveCard = async (idx: number) => {
    const card = genCards[idx];
    if (!card || savedIndices.has(idx)) return;
    await api.createFlashcard({
      subjectId,
      topicId,
      front: card.front,
      back: card.back,
    });
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
    setSavedIndices((prev) => new Set(prev).add(idx));
    showToast('Flashcard salvo na fila');
  };

  const handleSaveAllCards = async () => {
    let added = 0;
    const next = new Set(savedIndices);
    for (let i = 0; i < genCards.length; i++) {
      if (next.has(i)) continue;
      await api.createFlashcard({
        subjectId,
        topicId,
        front: genCards[i].front,
        back: genCards[i].back,
      });
      next.add(i);
      added++;
    }
    if (added > 0) {
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      setSavedIndices(next);
      showToast(`${added} flashcards adicionados à revisão`);
    }
  };

  const handleOrganizeNote = async () => {
    if (loadingNote) return;
    setLoadingNote(true);
    try {
      const html = await organizeNoteWithAI({ subjectName, topicTitle, noteHtml });
      setDraftHtml(html);
      showToast('Estrutura editorial pronta');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao organizar nota');
    } finally {
      setLoadingNote(false);
    }
  };

  const handleAskTutor = async (customText?: string) => {
    const text = (customText ?? promptInput).trim();
    if (!text || loadingTutor) return;
    setPromptInput('');
    const nextHistory: ChatTurn[] = [...messages, { role: 'user', content: text }];
    setMessages(nextHistory);
    setLoadingTutor(true);
    try {
      const reply = await askFeynmanTutor({
        subjectName,
        topicTitle,
        noteHtml,
        history: messages,
        userMessage: text,
      });
      setMessages([...nextHistory, { role: 'assistant', content: reply }]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao consultar tutor');
    } finally {
      setLoadingTutor(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Panel Header */}
      <div className="px-4 py-3 border-b ax-hairline flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <ProviderLogo provider={cfg.provider} className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-medium ax-text-pure truncate">Assistente IA</div>
            <div className="text-[10.5px] ax-text-faint truncate">
              {providerMeta.name} · {cfg.model}
            </div>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel de IA"
            className="w-7 h-7 rounded-full flex items-center justify-center ax-text-faint hover:text-[var(--ax-text-pure)] hover:bg-[var(--ax-ghost)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mode Switcher Pills */}
      <div className="px-4 py-2.5 border-b ax-hairline shrink-0">
        <div
          className="grid grid-cols-3 p-1 rounded-full text-[11px]"
          style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}
        >
          {(
            [
              ['cards', 'Cards', Layers],
              ['note', 'Nota', FileText],
              ['tutor', 'Feynman', MessageSquare],
            ] as [AITab, string, typeof Layers][]
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`h-7 rounded-full flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  active ? 'ax-pill-primary' : 'ax-text-muted hover:text-[var(--ax-text-heading)]'
                }`}
              >
                <Icon className="w-3 h-3" strokeWidth={1.6} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {tab === 'cards' && (
          <>
            <div className="space-y-2.5">
              <p className="text-xs ax-text-muted leading-relaxed">
                Cria cartões de pergunta e resposta com base nas suas anotações de <span className="ax-text-heading">{topicTitle}</span>.
              </p>
              <button
                type="button"
                disabled={loadingCards}
                onClick={handleGenerateCards}
                className="ax-pill-primary h-9 px-4 text-xs w-full"
              >
                {loadingCards ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Gerando flashcards...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={1.6} />
                    {genCards.length ? 'Gerar novos flashcards' : 'Gerar 5 flashcards'}
                  </>
                )}
              </button>
            </div>

            {genCards.length > 0 && (
              <div className="space-y-3 ax-reveal">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-[0.06em] ax-text-faint">
                    Sugestões ({genCards.length})
                  </span>
                  {savedIndices.size < genCards.length && (
                    <button
                      type="button"
                      onClick={handleSaveAllCards}
                      className="text-xs ax-text-heading hover:text-[var(--ax-text-pure)] cursor-pointer"
                    >
                      Salvar todos
                    </button>
                  )}
                </div>
                <div className="space-y-2.5">
                  {genCards.map((c, idx) => {
                    const saved = savedIndices.has(idx);
                    return (
                      <div key={idx} className="ax-panel-16 p-3.5 space-y-2">
                        <div className="text-[12.5px] ax-text-pure leading-snug">{c.front}</div>
                        <div className="text-[11.5px] ax-text-muted leading-relaxed border-t ax-hairline pt-2">
                          {c.back}
                        </div>
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            disabled={saved}
                            onClick={() => handleSaveCard(idx)}
                            className={`h-7 px-3 rounded-full text-[11px] inline-flex items-center gap-1 transition-all cursor-pointer ${
                              saved ? 'ax-text-faint' : 'ax-pill-ghost'
                            }`}
                            style={saved ? undefined : { border: '1px solid var(--ax-hairline)' }}
                          >
                            {saved ? (
                              <>
                                <Check className="w-3 h-3" />
                                Salvo
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                Adicionar
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'note' && (
          <>
            <div className="space-y-2.5">
              <p className="text-xs ax-text-muted leading-relaxed">
                Refina e organiza suas anotações em formato editorial limpo — ou cria um guia inicial se a página estiver vazia.
              </p>
              <button
                type="button"
                disabled={loadingNote}
                onClick={handleOrganizeNote}
                className="ax-pill-primary h-9 px-4 text-xs w-full"
              >
                {loadingNote ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Estruturando nota...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={1.6} />
                    {draftHtml ? 'Gerar novamente' : 'Estruturar nota'}
                  </>
                )}
              </button>
            </div>

            {draftHtml && (
              <div className="space-y-3 ax-reveal">
                <div
                  className="ax-panel-16 p-3.5 text-xs ax-text-body max-h-64 overflow-y-auto prose-mini space-y-2"
                  dangerouslySetInnerHTML={{ __html: draftHtml }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onApplyNoteHtml(draftHtml, 'append');
                      setDraftHtml('');
                      showToast('Trecho anexado ao final da nota');
                    }}
                    className="ax-pill-ghost h-8 px-3 text-xs"
                    style={{ border: '1px solid var(--ax-hairline)' }}
                  >
                    Anexar ao final
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onApplyNoteHtml(draftHtml, 'replace');
                      setDraftHtml('');
                      showToast('Nota atualizada');
                    }}
                    className="ax-pill-primary h-8 px-3 text-xs"
                  >
                    Substituir nota
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'tutor' && (
          <div className="flex flex-col h-full space-y-3">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs ax-text-muted leading-relaxed">
                  Teste seu domínio no método Feynman: explique com suas palavras ou peça perguntas progressivas sobre <span className="ax-text-heading">{topicTitle}</span>.
                </p>
                <div className="flex flex-col gap-1.5">
                  {[
                    'Me faça 3 perguntas progressivas sobre este tópico',
                    'Explique este assunto de forma simples com uma analogia',
                    'Quais lacunas faltam nas minhas anotações atuais?',
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={loadingTutor}
                      onClick={() => void handleAskTutor(q)}
                      className="text-left px-3 py-2 rounded-xl text-xs ax-text-heading hover:bg-[var(--ax-ghost-hover)] transition-colors cursor-pointer"
                      style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 flex-1">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user' ? 'ml-5 ax-text-pure' : 'mr-2 ax-text-body'
                    }`}
                    style={{
                      background: m.role === 'user' ? 'var(--ax-ghost-hover)' : 'var(--ax-panel)',
                      border: '1px solid var(--ax-hairline)',
                    }}
                  >
                    {m.content}
                  </div>
                ))}
                {loadingTutor && (
                  <div className="flex items-center gap-2 text-xs ax-text-faint px-2 py-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Pensando...
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tutor Input Bar */}
      {tab === 'tutor' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAskTutor();
          }}
          className="p-3 border-t ax-hairline flex items-center gap-2 shrink-0"
        >
          <input
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder="Explique o conceito ou pergunte..."
            className="ax-input flex-1 rounded-full px-3.5 h-9 text-xs"
          />
          <button
            type="submit"
            disabled={loadingTutor || !promptInput.trim()}
            aria-label="Enviar"
            className="ax-pill-primary w-9 h-9 shrink-0"
          >
            <ArrowUp className="w-4 h-4" strokeWidth={1.8} />
          </button>
        </form>
      )}
    </div>
  );
}
