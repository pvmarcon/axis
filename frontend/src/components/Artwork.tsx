import React from 'react';

export function AxisMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <line x1="32" y1="8" x2="32" y2="56" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" opacity="0.45" />
      <line x1="8" y1="32" x2="56" y2="32" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" opacity="0.45" />
      <path
        d="M32 16 L35.6 28.4 L48 32 L35.6 35.6 L32 48 L28.4 35.6 L16 32 L28.4 28.4 Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SpectralConstructionSVG() {
  return (
    <svg
      viewBox="0 0 360 220"
      className="w-full h-full max-w-[320px]"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ax-spectral-face" x1="165" y1="36" x2="250" y2="178" gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: 'var(--atmo-svg-1)' }} stopOpacity="0.76" />
          <stop offset="55%" style={{ stopColor: 'var(--atmo-svg-2)' }} stopOpacity="0.38" />
          <stop offset="100%" style={{ stopColor: 'var(--atmo-svg-3)' }} stopOpacity="0.54" />
        </linearGradient>
        <filter id="ax-spectral-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      <polygon
        points="182,42 246,74 246,162 182,130"
        fill="url(#ax-spectral-face)"
        filter="url(#ax-spectral-glow)"
        opacity="0.65"
      />
      <line x1="24" y1="184" x2="336" y2="184" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
      <polygon points="118,54 182,22 246,54 182,86" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
      <line x1="118" y1="54" x2="118" y2="142" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
      <line x1="182" y1="86" x2="182" y2="174" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
      <line x1="246" y1="54" x2="246" y2="142" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
      <polygon points="182,42 246,74 246,162 182,130" fill="url(#ax-spectral-face)" opacity="0.72" />
      <polygon points="118,74 182,42 246,74 182,106" stroke="var(--ax-stroke)" strokeWidth="1" />
      <polygon points="118,74 182,106 182,184 118,152" stroke="var(--ax-stroke)" strokeWidth="1" />
      <polygon points="182,106 246,74 246,162 182,184" stroke="var(--ax-stroke)" strokeWidth="1" />
      <g className="ax-float-plane">
        <polygon
          points="74,116 142,82 210,116 142,150"
          stroke="var(--ax-stroke)"
          strokeWidth="1"
          strokeDasharray="2 3"
          opacity="0.65"
        />
      </g>
      <path
        className="ax-star-1"
        d="M278 44 L280 51 L287 53 L280 55 L278 62 L276 55 L269 53 L276 51 Z"
        fill="var(--ax-stroke)"
      />
      <path
        className="ax-star-2"
        d="M84 56 L85.2 60 L89 61.2 L85.2 62.4 L84 66.4 L82.8 62.4 L79 61.2 L82.8 60 Z"
        fill="var(--ax-stroke)"
      />
      <circle cx="298" cy="82" r="1.2" fill="var(--ax-stroke)" opacity="0.5" />
      <circle cx="62" cy="92" r="1.2" fill="var(--ax-stroke)" opacity="0.4" />
    </svg>
  );
}

export function ThresholdDoorSVG() {
  return (
    <svg
      viewBox="0 0 320 220"
      className="w-60 h-44 mx-auto"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <line x1="20" y1="194" x2="300" y2="194" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
      <path d="M114 194 V42 H206 V194" stroke="var(--ax-stroke)" strokeWidth="1" />
      <polygon points="154,42 206,42 206,194 154,194" style={{ fill: 'var(--atmo-glow-a)' }} opacity="0.45" />
      <polygon points="114,42 154,56 154,182 114,194" stroke="var(--ax-stroke)" strokeWidth="1" fill="var(--ax-canvas)" />
      <circle cx="145" cy="122" r="2.2" stroke="var(--ax-stroke)" strokeWidth="1" />
      <path
        className="ax-star-1"
        d="M180 86 L181.5 91 L186.5 92.5 L181.5 94 L180 99 L178.5 94 L173.5 92.5 L178.5 91 Z"
        fill="var(--ax-stroke)"
      />
      <circle cx="192" cy="118" r="1.3" fill="var(--ax-stroke)" opacity="0.55" />
      <circle cx="171" cy="144" r="1" fill="var(--ax-stroke)" opacity="0.45" />
      <circle cx="188" cy="68" r="1" fill="var(--ax-stroke)" opacity="0.4" />
    </svg>
  );
}

export function StatusIndicator({ status }: { status: string }) {
  let dot: React.ReactNode = (
    <span className="w-2 h-2 rounded-full border border-[var(--ax-text-faint)] inline-block" />
  );
  if (status === 'Estudando') {
    dot = (
      <span className="w-2 h-2 rounded-full border border-[var(--ax-text-heading)] inline-block relative overflow-hidden">
        <span className="absolute inset-y-0 left-0 w-1/2 bg-[var(--ax-text-heading)]" />
      </span>
    );
  } else if (status === 'Revisando') {
    dot = (
      <span
        className="w-2 h-2 rounded-full inline-block"
        style={{
          border: '1px solid var(--atmo-accent-light)',
          background: 'color-mix(in srgb, var(--atmo-accent-light) 35%, transparent)',
        }}
      />
    );
  } else if (status === 'Dominado') {
    dot = <span className="w-2 h-2 rounded-full bg-[var(--ax-text-heading)] inline-block" />;
  }

  return (
    <span className="inline-flex items-center gap-2 text-[12px] ax-text-muted">
      {dot}
      <span>{status}</span>
    </span>
  );
}

export function CheckCircle({ checked, onClick, label }: { checked: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={`ax-check ${checked ? 'is-checked' : ''}`}>
      {checked && (
        <svg className="w-2.5 h-2.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 8.5 6.5 11.5 12.5 5" />
        </svg>
      )}
    </button>
  );
}
