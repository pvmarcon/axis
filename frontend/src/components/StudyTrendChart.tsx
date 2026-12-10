import { useState } from 'react';
import type { ChartPoint } from '../lib/types';
import { formatMins } from '../lib/atmospheres';

export function StudyTrendChart({ data }: { data: ChartPoint[] }) {
  const [selectedIdx, setSelectedIdx] = useState(Math.max(0, data.length - 1));

  if (!data.length) {
    return <p className="text-xs ax-text-muted">Nenhuma sessão registrada neste período.</p>;
  }

  const safeIdx = Math.min(selectedIdx, data.length - 1);
  const W = 720;
  const H = 200;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const maxVal = Math.max(...data.map((d) => d.mins), 120);
  const stepX = data.length > 1 ? innerW / (data.length - 1) : innerW;

  const pts = data.map((d, i) => ({
    x: padL + i * stepX,
    y: padT + innerH - (d.mins / maxVal) * innerH,
    ...d,
  }));

  let lineD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    lineD += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const yTicks = [0, Math.round(maxVal / 2), maxVal];
  const activePt = pts[safeIdx];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <div className="flex items-baseline gap-2.5">
          <span className="font-serif-editorial text-[24px] ax-text-pure leading-none">
            {formatMins(activePt.mins)}
          </span>
          <span className="ax-text-muted">
            {activePt.day} · {activePt.subject}
          </span>
        </div>
        <span className="text-[11px] ax-text-faint">Toque ou passe nos pontos para inspecionar</span>
      </div>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="ax-chart-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: 'var(--atmo-accent-light)' }} stopOpacity="0.28" />
              <stop offset="100%" style={{ stopColor: 'var(--atmo-accent-light)' }} stopOpacity="0" />
            </linearGradient>
          </defs>

          {yTicks.map((v) => {
            const y = padT + innerH - (v / maxVal) * innerH;
            const label = v >= 60 ? `${(v / 60).toFixed(v % 60 === 0 ? 0 : 1)}h` : `${v}m`;
            return (
              <g key={v}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--ax-hairline)" strokeWidth="1" />
                <text x={0} y={y + 4} fill="var(--ax-text-faint)" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  {label}
                </text>
              </g>
            );
          })}

          <line
            x1={activePt.x}
            y1={padT}
            x2={activePt.x}
            y2={padT + innerH}
            stroke="var(--ax-hairline-strong)"
            strokeDasharray="2 3"
            strokeWidth="1"
          />

          <path d={areaD} fill="url(#ax-chart-area)" />
          <path d={lineD} fill="none" stroke="var(--ax-text-pure)" strokeWidth="1.6" strokeLinecap="round" className="ax-chart-line" />

          {pts.map((p, i) => {
            const isSel = i === safeIdx;
            const showLabel = data.length <= 6 || i % 2 === 0 || i === data.length - 1;
            return (
              <g key={p.day} className="cursor-pointer" onMouseEnter={() => setSelectedIdx(i)} onClick={() => setSelectedIdx(i)}>
                <circle cx={p.x} cy={p.y} r={14} fill="transparent" />
                {isSel && <circle cx={p.x} cy={p.y} r={7} style={{ fill: 'var(--atmo-accent-light)' }} opacity="0.22" />}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isSel ? 3.8 : 2.3}
                  fill={isSel ? 'var(--ax-text-pure)' : 'var(--ax-panel)'}
                  stroke="var(--ax-text-pure)"
                  strokeWidth="1.4"
                />
                {showLabel && (
                  <text
                    x={p.x}
                    y={H - 6}
                    textAnchor="middle"
                    fill={isSel ? 'var(--ax-text-pure)' : 'var(--ax-text-faint)'}
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {p.short}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
