import { ArrowRight, BookPlus, CalendarPlus, ChevronRight, Inbox, Plus } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { formatWeekdayPtBR, getPhrase } from '../lib/atmospheres';
import type { BootstrapResponse } from '../lib/types';
import { useUIStore } from '../store/useUIStore';
import { CheckCircle, SpectralConstructionSVG, StatusIndicator } from '../components/Artwork';
import { WeatherFx } from '../components/WeatherFx';

export function TodayPage({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const {
    atmosphere,
    weatherLabel,
    phraseSeed,
    activeTopicId,
    goToView,
    setModal,
    timerRunning,
    startTimer,
    pauseTimer,
    showToast,
  } = useUIStore();

  const phrase = getPhrase(atmosphere, phraseSeed);
  const weekday = formatWeekdayPtBR();
  const dueCards = data.flashcards.filter((f) => f.due).length;

  const isFirstTime = data.subjects.length === 0 || data.topics.length === 0;
  const lastTopic = data.topics.find((t) => t.id === activeTopicId) ?? data.topics[0];
  const lastSub = data.subjects.find((s) => s.id === lastTopic?.subjectId) ?? data.subjects[0];
  const queueTopics = data.topics.filter((t) => t.todayQueue);
  const upcomingDeadlines = data.deadlines.filter((d) => !d.done).slice(0, 4);

  const studied = data.stats.studiedTodayMin;
  const goal = data.stats.dailyGoalMin;
  const pct = Math.min(100, Math.round((studied / Math.max(1, goal)) * 100));
  const h = Math.floor(studied / 60);
  const m = studied % 60;
  const gh = Math.floor(goal / 60);
  const gm = goal % 60;

  const toggleDone = async (topicId: string, current: boolean) => {
    await api.updateTopic(topicId, { doneToday: !current });
    await qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const handleFocusClick = () => {
    if (timerRunning) {
      pauseTimer();
      showToast('Modo foco pausado');
    } else if (lastTopic) {
      startTimer(lastTopic.id);
      showToast(`Modo foco ativo em ${lastTopic.title}`);
    } else {
      startTimer();
      showToast('Modo foco ativado');
    }
  };

  return (
    <div>
      <div className="ax-atmosphere border-b ax-hairline">
        <div className="ax-atmosphere-glow" />
        <WeatherFx atmosphere={atmosphere} />
        <div className="ax-grain" />

        <div className="relative max-w-[1120px] mx-auto px-4 sm:px-6 md:px-12 pt-8 md:pt-10 pb-8 md:pb-10">
          {/* Top Weekday + Live Weather + Mist-Reveal Headline + Daily Goal */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8 md:mb-10 min-w-0">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] sm:text-[12px] uppercase tracking-[0.06em] ax-text-muted mb-3">
                <span className="ax-text-heading">{weekday}</span>
                <span className="ax-text-faint">·</span>
                <span>{weatherLabel}</span>
              </div>
              <h1 key={`${atmosphere}-${phraseSeed}`} className="font-serif-editorial ax-hero-headline ax-text-pure">
                {phrase.split(' ').map((word, idx) => (
                  <span
                    key={`${word}-${idx}`}
                    className="ax-mist-word mr-[0.26em] last:mr-0"
                    style={{ animationDelay: `${idx * 75}ms` }}
                  >
                    {word}
                  </span>
                ))}
              </h1>
            </div>

            <div className="w-full sm:w-[220px] shrink-0 pb-1">
              <div className="flex items-baseline justify-between text-[13px] sm:text-xs mb-2">
                <span className="ax-text-muted">Meta de hoje</span>
                <span className="font-mono-code ax-text-heading">
                  {h}h {String(m).padStart(2, '0')}m{' '}
                  <span className="ax-text-faint">
                    / {gh}h {String(gm).padStart(2, '0')}m
                  </span>
                </span>
              </div>
              <div className="w-full h-[3px] sm:h-[2px] rounded-full overflow-hidden" style={{ background: 'var(--ax-hairline-strong)' }}>
                <div className="h-full transition-all duration-700" style={{ width: `${pct}%`, background: 'var(--ax-text-pure)' }} />
              </div>
            </div>
          </div>

          {/* 1-Tap Quick Actions Strip (short path to add subjects, topics/tasks & deadlines) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-6 md:mb-7 -mx-1 px-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setModal({ type: 'new-subject' })}
              className="ax-pill-ghost h-9 px-3.5 text-xs shrink-0"
              style={{ border: '1px solid var(--ax-hairline)' }}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.7} />
              Nova matéria
            </button>
            <button
              type="button"
              onClick={() =>
                data.subjects.length > 0
                  ? setModal({ type: 'new-topic', subjectId: lastSub?.id ?? data.subjects[0].id })
                  : setModal({ type: 'new-subject' })
              }
              className="ax-pill-ghost h-9 px-3.5 text-xs shrink-0"
              style={{ border: '1px solid var(--ax-hairline)' }}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.7} />
              Nova tarefa / tópico
            </button>
            <button
              type="button"
              onClick={() =>
                data.subjects.length > 0
                  ? setModal({ type: 'new-deadline', subjectId: lastSub?.id ?? data.subjects[0].id })
                  : setModal({ type: 'new-subject' })
              }
              className="ax-pill-ghost h-9 px-3.5 text-xs shrink-0"
              style={{ border: '1px solid var(--ax-hairline)' }}
            >
              <CalendarPlus className="w-3.5 h-3.5" strokeWidth={1.6} />
              Prazo
            </button>
            <button
              type="button"
              onClick={() => setModal({ type: 'quick-capture' })}
              className="ax-pill-ghost h-9 px-3.5 text-xs shrink-0"
              style={{ border: '1px solid var(--ax-hairline)' }}
            >
              <Inbox className="w-3.5 h-3.5" strokeWidth={1.6} />
              Captura rápida
            </button>
          </div>

          {/* First-Time Guided Onboarding Panel (when user starts with a clean empty workspace) */}
          {isFirstTime ? (
            <div className="ax-panel-24 p-5 sm:p-7 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-7 md:gap-8 items-center">
              <div className="lg:col-span-7 space-y-5 min-w-0">
                <div className="flex items-center gap-2.5 text-xs ax-text-muted">
                  <span>Primeiros passos</span>
                  {data.settings.userName && (
                    <>
                      <span className="ax-text-faint">/</span>
                      <span className="ax-text-heading">Espaço de {data.settings.userName}</span>
                    </>
                  )}
                </div>
                <div>
                  <h2 className="font-serif-editorial text-[24px] sm:text-[28px] md:text-[32px] leading-[1.22] tracking-[-0.015em] ax-text-pure">
                    {data.subjects.length === 0
                      ? 'Comece adicionando sua primeira matéria.'
                      : 'Agora crie seu primeiro tópico de estudo.'}
                  </h2>
                  <p className="text-[14px] sm:text-[14.5px] leading-[1.55] ax-text-body mt-2.5 max-w-lg">
                    Seu espaço começa limpo, sem nada pré-configurado. Organize suas matérias, anexe PDFs e registre seus ciclos de foco no seu ritmo.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {data.subjects.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'new-subject' })}
                      className="ax-pill-primary h-10 px-5 text-[14px]"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.6} />
                      Adicionar primeira matéria
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'new-topic', subjectId: data.subjects[0].id })}
                      className="ax-pill-primary h-10 px-5 text-[14px]"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.6} />
                      Criar primeiro tópico
                    </button>
                  )}
                  <button type="button" onClick={handleFocusClick} className="ax-pill-ghost h-10 px-5 text-[14px] group">
                    {timerRunning ? 'Pausar foco' : 'Iniciar foco livre'}
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 hidden sm:flex items-center justify-center">
                <SpectralConstructionSVG />
              </div>

              {/* 3 Guided First-Time Suggestions */}
              <div className="lg:col-span-12 grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 pt-5 sm:pt-6 mt-1 border-t ax-hairline">
                <button
                  type="button"
                  onClick={() => setModal({ type: 'new-subject' })}
                  className="text-left group cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs ax-text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <BookPlus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Passo 1
                    </span>
                    <span className="font-mono-code text-[10px]">
                      {data.subjects.length > 0 ? 'Concluído' : 'Começar →'}
                    </span>
                  </div>
                  <div className="text-[14px] ax-text-heading group-hover:text-[var(--ax-text-pure)] transition-colors">
                    Adicionar primeira matéria
                  </div>
                  <p className="text-xs ax-text-muted">Faculdade, programação, concursos ou idiomas.</p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    data.subjects.length > 0
                      ? setModal({ type: 'new-deadline', subjectId: data.subjects[0].id })
                      : setModal({ type: 'new-subject' })
                  }
                  className="text-left group pt-4 sm:pt-0 border-t sm:border-t-0 sm:border-l sm:pl-6 ax-hairline cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs ax-text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarPlus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Passo 2
                    </span>
                    <span className="font-mono-code text-[10px]">
                      {data.deadlines.length > 0 ? 'Concluído' : 'Opcional →'}
                    </span>
                  </div>
                  <div className="text-[14px] ax-text-heading group-hover:text-[var(--ax-text-pure)] transition-colors">
                    Registrar uma prova ou prazo
                  </div>
                  <p className="text-xs ax-text-muted">Mantenha entregas e datas importantes visíveis.</p>
                </button>

                <button
                  type="button"
                  onClick={() => setModal({ type: 'quick-capture' })}
                  className="text-left group pt-4 sm:pt-0 border-t sm:border-t-0 sm:border-l sm:pl-6 ax-hairline cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs ax-text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Inbox className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Passo 3
                    </span>
                    <span className="font-mono-code text-[10px]">
                      {data.inbox.length > 0 ? 'Concluído' : 'Capturar →'}
                    </span>
                  </div>
                  <div className="text-[14px] ax-text-heading group-hover:text-[var(--ax-text-pure)] transition-colors">
                    Salvar link ou nota no Inbox
                  </div>
                  <p className="text-xs ax-text-muted">Guarde referências rápidas para organizar depois.</p>
                </button>
              </div>
            </div>
          ) : (
            /* Regular Returning User Working Panel */
            lastTopic && (
              <div className="ax-panel-24 p-5 sm:p-7 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-7 md:gap-8 items-center">
                <div className="lg:col-span-7 space-y-5 min-w-0">
                  <div className="flex items-center gap-2.5 text-xs ax-text-muted flex-wrap">
                    <span>Continuar de onde parou</span>
                    <span className="ax-text-faint">/</span>
                    <span className="ax-text-heading">{lastSub?.name}</span>
                  </div>
                  <div>
                    <h2 className="font-serif-editorial text-[24px] sm:text-[28px] md:text-[32px] leading-[1.22] tracking-[-0.015em] ax-text-pure">
                      {lastTopic.title}
                    </h2>
                    <p className="text-[14px] sm:text-[14.5px] leading-[1.55] ax-text-body mt-2.5 max-w-lg">
                      Anotações salvas localmente e PDFs lado a lado. Retome o estudo com o cronômetro vinculado ao tópico.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => goToView('topic', { subjectId: lastTopic.subjectId, topicId: lastTopic.id })}
                      className="ax-pill-primary h-10 px-5 text-[14px]"
                    >
                      Abrir workspace
                    </button>
                    <button type="button" onClick={handleFocusClick} className="ax-pill-ghost h-10 px-5 text-[14px] group">
                      {timerRunning ? 'Pausar foco' : 'Iniciar foco'}
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 hidden sm:flex items-center justify-center">
                  <SpectralConstructionSVG />
                </div>

                <div className="lg:col-span-12 grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 pt-5 sm:pt-6 mt-1 border-t ax-hairline">
                  <button type="button" onClick={() => goToView('reviews')} className="text-left group cursor-pointer">
                    <div className="text-xs ax-text-muted mb-1">Revisão espaçada</div>
                    <div className="flex items-baseline justify-between">
                      <span className="font-serif-editorial text-[24px] sm:text-[26px] ax-text-pure">{dueCards} cards</span>
                      <span className="text-xs ax-text-muted group-hover:text-[var(--ax-text-pure)] transition-all group-hover:translate-x-0.5 inline-block">
                        Revisar →
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => goToView('inbox')}
                    className="text-left group pt-4 sm:pt-0 border-t sm:border-t-0 sm:border-l sm:pl-6 ax-hairline cursor-pointer"
                  >
                    <div className="text-xs ax-text-muted mb-1">Inbox de captura</div>
                    <div className="flex items-baseline justify-between">
                      <span className="font-serif-editorial text-[24px] sm:text-[26px] ax-text-pure">{data.inbox.length} itens</span>
                      <span className="text-xs ax-text-muted group-hover:text-[var(--ax-text-pure)] transition-all group-hover:translate-x-0.5 inline-block">
                        Triar →
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => goToView('stats')}
                    className="text-left group pt-4 sm:pt-0 border-t sm:border-t-0 sm:border-l sm:pl-6 ax-hairline cursor-pointer"
                  >
                    <div className="text-xs ax-text-muted mb-1">Constância</div>
                    <div className="flex items-baseline justify-between">
                      <span className="font-serif-editorial text-[24px] sm:text-[26px] ax-text-pure">
                        {data.stats.streakDays} dias
                      </span>
                      <span className="text-xs ax-text-muted group-hover:text-[var(--ax-text-pure)] transition-all group-hover:translate-x-0.5 inline-block">
                        Ver ritmo →
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>

      {/* Unboxed Working Lists */}
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 md:px-12 py-8 md:py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 ax-scroll-reveal">
        <section className="lg:col-span-7 min-w-0">
          <div className="flex items-baseline justify-between pb-3 border-b ax-hairline">
            <h3 className="font-serif-editorial text-[22px] tracking-[-0.015em] ax-text-heading">Fila de hoje</h3>
            <button
              type="button"
              onClick={() =>
                data.subjects.length > 0
                  ? setModal({ type: 'new-topic', subjectId: data.subjects[0].id })
                  : setModal({ type: 'new-subject' })
              }
              className="text-xs ax-text-muted hover:text-[var(--ax-text-pure)] transition-colors cursor-pointer"
            >
              {data.subjects.length > 0 ? 'Novo tópico' : 'Nova matéria'}
            </button>
          </div>
          {queueTopics.length > 0 ? (
            <div className="divide-y divide-[var(--ax-hairline)] ax-stagger">
              {queueTopics.map((t) => {
                const sub = data.subjects.find((s) => s.id === t.subjectId);
                const hasPdf = t.resources.some((r) => r.type === 'PDF');
                return (
                  <div key={t.id} className="py-3.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 ax-row-hover group">
                    <div className="flex items-center gap-3 min-w-0">
                      <CheckCircle checked={t.doneToday} onClick={() => toggleDone(t.id, t.doneToday)} label="Marcar concluído" />
                      <button
                        type="button"
                        onClick={() => goToView('topic', { subjectId: t.subjectId, topicId: t.id })}
                        className="text-left min-w-0 cursor-pointer"
                      >
                        <div className={`text-[14px] sm:text-[14.5px] truncate transition-colors ${t.doneToday ? 'line-through ax-text-faint' : 'ax-text-heading'}`}>
                          {t.title}
                        </div>
                        <div className="text-xs ax-text-muted mt-0.5 truncate">
                          {sub?.name}
                          {hasPdf ? ' · PDF anexado' : ''}
                        </div>
                      </button>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline">
                        <StatusIndicator status={t.status} />
                      </span>
                      <button
                        type="button"
                        onClick={() => goToView('topic', { subjectId: t.subjectId, topicId: t.id })}
                        className="ax-text-faint group-hover:text-[var(--ax-text-pure)] transition-all group-hover:translate-x-0.5 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" strokeWidth={1.4} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-xs ax-text-muted">
              Sua fila de hoje está vazia. Crie uma matéria e adicione tópicos para acompanhar seu estudo diário.
            </div>
          )}
        </section>

        <section className="lg:col-span-5 min-w-0">
          <div className="flex items-baseline justify-between pb-3 border-b ax-hairline">
            <h3 className="font-serif-editorial text-[22px] tracking-[-0.015em] ax-text-heading">Próximos prazos</h3>
            <button
              type="button"
              onClick={() => goToView('schedule')}
              className="text-xs ax-text-muted hover:text-[var(--ax-text-pure)] transition-colors cursor-pointer"
            >
              Ver todos
            </button>
          </div>
          {upcomingDeadlines.length > 0 ? (
            <div className="divide-y divide-[var(--ax-hairline)] ax-stagger">
              {upcomingDeadlines.map((d) => {
                const sub = data.subjects.find((s) => s.id === d.subjectId);
                return (
                  <div key={d.id} className="py-3.5 flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[14px] ax-text-heading leading-snug">{d.title}</div>
                      <div className="text-xs ax-text-muted mt-0.5">
                        {sub?.name} · {d.type}
                      </div>
                    </div>
                    <span className={`font-mono-code text-xs shrink-0 ${d.urgent ? 'ax-text-pure' : 'ax-text-muted'}`}>
                      {d.date}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-xs ax-text-muted">
              Nenhum prazo próximo. Quando cadastrar provas ou entregas, elas aparecerão aqui.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
