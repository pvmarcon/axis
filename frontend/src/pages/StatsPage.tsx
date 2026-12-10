import { useState } from 'react';
import { formatBytes, formatMins } from '../lib/atmospheres';
import type { BootstrapResponse } from '../lib/types';
import { StudyTrendChart } from '../components/StudyTrendChart';

function formatSessionDate(iso: string) {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d);
  } catch {
    return iso;
  }
}

export function StatsPage({ data }: { data: BootstrapResponse }) {
  const [range, setRange] = useState<'14d' | '4w'>('14d');
  const { stats } = data;
  const chartData = range === '14d' ? stats.chart14d : stats.chart4w;

  const deltaPrefix = stats.weekDeltaPct >= 0 ? '+' : '';

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 md:px-12 py-8 md:py-10 space-y-9 w-full min-w-0">
      <div className="pb-6 border-b ax-hairline">
        <p className="text-[11px] sm:text-[12px] uppercase tracking-[0.06em] ax-text-muted mb-2">Métricas de ritmo</p>
        <h1 className="font-serif-editorial text-[30px] sm:text-[34px] leading-[1.2] tracking-[-0.02em] ax-text-pure">Constância</h1>
      </div>

      {/* Unboxed Editorial Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8 pb-7 border-b ax-hairline ax-stagger">
        <div className="min-w-0">
          <div className="text-xs ax-text-muted mb-1">Esta semana</div>
          <div className="font-serif-editorial text-[26px] sm:text-[34px] leading-none ax-text-pure">
            {formatMins(stats.studiedWeekMin)}
          </div>
          <div className="text-[11.5px] ax-text-faint mt-2">
            {deltaPrefix}
            {stats.weekDeltaPct}% vs. anterior
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-xs ax-text-muted mb-1">Sequência</div>
          <div className="font-serif-editorial text-[26px] sm:text-[34px] leading-none ax-text-pure">
            {stats.streakDays} dias
          </div>
          <div className="text-[11.5px] ax-text-faint mt-2">Recorde de {stats.bestStreakDays} dias</div>
        </div>
        <div className="min-w-0">
          <div className="text-xs ax-text-muted mb-1">Retenção SRS</div>
          <div className="font-serif-editorial text-[26px] sm:text-[34px] leading-none ax-text-pure">{stats.retentionPct}%</div>
          <div className="text-[11.5px] ax-text-faint mt-2">Histórico de cards</div>
        </div>
        <div className="min-w-0">
          <div className="text-xs ax-text-muted mb-1">Volume /data</div>
          <div className="font-serif-editorial text-[26px] sm:text-[34px] leading-none ax-text-pure">
            {formatBytes(stats.storageBytes)}
          </div>
          <div className="text-[11.5px] ax-text-faint mt-2">
            SQLite e {stats.pdfCount} {stats.pdfCount === 1 ? 'arquivo' : 'arquivos'}
          </div>
        </div>
      </div>

      {/* Interactive Trend Chart */}
      <div className="ax-panel-24 p-5 sm:p-7 space-y-5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium ax-text-heading">Tempo líquido estudado</h3>
            <p className="text-xs ax-text-muted mt-0.5">Sessões persistidas no SQLite via Go</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-full" style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}>
            <button
              type="button"
              onClick={() => setRange('14d')}
              className={`h-6 px-3 rounded-full text-[11px] transition-all cursor-pointer ${range === '14d' ? 'ax-pill-primary' : 'ax-text-muted'}`}
            >
              14 dias
            </button>
            <button
              type="button"
              onClick={() => setRange('4w')}
              className={`h-6 px-3 rounded-full text-[11px] transition-all cursor-pointer ${range === '4w' ? 'ax-pill-primary' : 'ax-text-muted'}`}
            >
              4 semanas
            </button>
          </div>
        </div>
        <StudyTrendChart key={range} data={chartData} />
      </div>

      {/* 16-week Heatmap */}
      <div className="ax-panel-24 p-5 sm:p-7 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium ax-text-heading">Mapa de atividade · 16 semanas</h3>
          <div className="flex items-center gap-1.5 text-[11px] ax-text-faint">
            <span>Menos</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className="w-2.5 h-2.5 rounded-[2px]" style={{ background: `var(--ax-heat-${l})` }} />
            ))}
            <span>Mais</span>
          </div>
        </div>
        <div className="w-full overflow-x-auto pb-1">
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-max">
            {stats.heatmap.map((cell) => (
              <div
                key={cell.date}
                title={`${cell.label} · ${formatMins(cell.mins)}`}
                className="ax-heat-cell w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-[3px] cursor-default"
                style={{ background: `var(--ax-heat-${cell.level})` }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Subject Distribution + Recent Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-6 space-y-4 min-w-0">
          <h3 className="font-serif-editorial text-[22px] ax-text-heading">Distribuição semanal</h3>
          <div className="divide-y divide-[var(--ax-hairline)] border-t ax-hairline ax-stagger">
            {stats.distribution.length > 0 ? (
              stats.distribution.map((d) => {
                const pct = Math.min(100, Math.round((d.studiedWeekH / Math.max(0.5, d.weeklyGoalH)) * 100));
                return (
                  <div key={d.subjectId} className="py-3.5 space-y-2">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="ax-text-heading truncate">{d.name}</span>
                      <span className="font-mono-code text-xs ax-text-muted shrink-0">
                        {d.studiedWeekH}h / {d.weeklyGoalH}h
                      </span>
                    </div>
                    <div className="w-full h-[2px] rounded-full overflow-hidden" style={{ background: 'var(--ax-hairline-strong)' }}>
                      <div className="h-full transition-all duration-700" style={{ width: `${pct}%`, background: 'var(--ax-text-heading)' }} />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="py-6 text-xs ax-text-muted">Adicione matérias para acompanhar a distribuição semanal.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4 min-w-0">
          <h3 className="font-serif-editorial text-[22px] ax-text-heading">Sessões recentes</h3>
          <div className="divide-y divide-[var(--ax-hairline)] border-t ax-hairline ax-stagger">
            {stats.recentSessions.length > 0 ? (
              stats.recentSessions.map((ses) => (
                <div key={ses.id} className="py-3.5 flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13.5px] ax-text-heading truncate">{ses.topicTitle}</div>
                    <div className="text-xs ax-text-muted mt-0.5 truncate">
                      {ses.subjectName} · {formatSessionDate(ses.startedAt)}
                    </div>
                  </div>
                  <span className="font-mono-code text-xs ax-text-pure shrink-0">{ses.durationMin} min</span>
                </div>
              ))
            ) : (
              <p className="py-6 text-xs ax-text-muted">Nenhuma sessão concluída ainda. Inicie o modo foco para registrar seu ritmo.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
