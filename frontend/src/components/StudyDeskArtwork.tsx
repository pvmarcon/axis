import { isRainAtmosphere, type AtmosphereKey } from '../lib/atmospheres';

interface StudyDeskArtworkProps {
  active: boolean;
  isBreak?: boolean;
  atmosphere: AtmosphereKey;
}

/**
 * Original Steep-inspired architectural line illustration of a person seated at a classroom study desk:
 * fine off-white outlines, one illuminated lamp plane, window backdrop reflecting live atmosphere,
 * and subtle meditative micro-animations while studying.
 */
export function StudyDeskArtwork({ active, isBreak = false, atmosphere }: StudyDeskArtworkProps) {
  const rainy = isRainAtmosphere(atmosphere);

  return (
    <div className="relative w-full max-w-[440px] mx-auto select-none" aria-hidden="true">
      <svg viewBox="0 0 440 270" className="w-full h-auto overflow-visible" fill="none">
        <defs>
          {/* Warm/Spectral volumetric lamp cone */}
          <linearGradient id="axDeskLampCone" x1="316" y1="96" x2="215" y2="205" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--atmo-svg-3)" stopOpacity={active ? '0.42' : '0.16'} />
            <stop offset="48%" stopColor="var(--atmo-svg-1)" stopOpacity={active ? '0.2' : '0.07'} />
            <stop offset="100%" stopColor="var(--atmo-svg-2)" stopOpacity="0" />
          </linearGradient>

          {/* Soft glow behind the study lamp & notebook */}
          <radialGradient id="axDeskGlow" cx="56%" cy="56%" r="42%">
            <stop offset="0%" stopColor="var(--atmo-svg-1)" stopOpacity={active ? '0.24' : '0.08'} />
            <stop offset="60%" stopColor="var(--atmo-svg-2)" stopOpacity={active ? '0.08' : '0.02'} />
            <stop offset="100%" stopColor="var(--atmo-svg-1)" stopOpacity="0" />
          </radialGradient>

          {/* Illuminated open book surface */}
          <linearGradient id="axBookLight" x1="210" y1="184" x2="282" y2="198" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--atmo-svg-3)" stopOpacity={active ? '0.32' : '0.12'} />
            <stop offset="100%" stopColor="var(--atmo-svg-1)" stopOpacity={active ? '0.16' : '0.05'} />
          </linearGradient>

          <filter id="axLampBlur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="12" />
          </filter>

          <clipPath id="axWindowClip">
            <rect x="44" y="28" width="108" height="126" rx="10" />
          </clipPath>
        </defs>

        {/* Ambient radial bloom behind desk */}
        <ellipse
          cx="236"
          cy="154"
          rx="158"
          ry="92"
          fill="url(#axDeskGlow)"
          className={active ? 'ax-lamp-breathe' : ''}
        />

        {/* Classroom Tall Window Outline (Left background) */}
        <g opacity="0.72">
          <rect
            x="44"
            y="28"
            width="108"
            height="126"
            rx="10"
            stroke="var(--ax-stroke-dim)"
            strokeWidth="1.05"
          />
          <line x1="98" y1="28" x2="98" y2="154" stroke="var(--ax-stroke-dim)" strokeWidth="0.9" />
          <line x1="44" y1="92" x2="152" y2="92" stroke="var(--ax-stroke-dim)" strokeWidth="0.9" />
          {/* Window sill */}
          <line x1="36" y1="154" x2="160" y2="154" stroke="var(--ax-stroke-dim)" strokeWidth="1.1" strokeLinecap="round" />

          {/* Inside window: stars or rain streaks matching live weather */}
          <g clipPath="url(#axWindowClip)">
            {rainy ? (
              <g stroke="var(--atmo-accent-light)" strokeWidth="0.9" strokeLinecap="round" opacity="0.55">
                <line x1="68" y1="36" x2="58" y2="62" className="ax-win-rain" />
                <line x1="88" y1="48" x2="78" y2="76" className="ax-win-rain" style={{ animationDelay: '0.4s' }} />
                <line x1="122" y1="38" x2="112" y2="66" className="ax-win-rain" style={{ animationDelay: '0.8s' }} />
                <line x1="140" y1="68" x2="128" y2="98" className="ax-win-rain" style={{ animationDelay: '0.2s' }} />
                <line x1="74" y1="102" x2="64" y2="130" className="ax-win-rain" style={{ animationDelay: '0.6s' }} />
                <line x1="116" y1="106" x2="106" y2="136" className="ax-win-rain" style={{ animationDelay: '1s' }} />
              </g>
            ) : (
              <g fill="var(--ax-stroke)" opacity="0.65">
                <circle cx="64" cy="52" r="1.2" className="ax-star-1" />
                <circle cx="84" cy="42" r="0.9" />
                <circle cx="128" cy="58" r="1.4" className="ax-star-2" />
                <circle cx="114" cy="76" r="1" />
                <circle cx="70" cy="116" r="1.1" className="ax-star-2" />
                {/* Small crescent moon / starlight spark */}
                <path
                  d="M126 39 L127.1 42.3 L130.4 43.4 L127.1 44.5 L126 47.8 L124.9 44.5 L121.6 43.4 L124.9 42.3 Z"
                  fill="var(--atmo-accent-light)"
                  className="ax-star-1"
                />
              </g>
            )}
          </g>
        </g>

        {/* Minimalist Classroom Wall Shelf & Books (Upper Right) */}
        <g stroke="var(--ax-stroke-dim)" strokeWidth="1" opacity="0.65">
          <line x1="330" y1="64" x2="404" y2="64" strokeLinecap="round" />
          <rect x="338" y="42" width="9" height="22" rx="1.5" />
          <rect x="349" y="46" width="8" height="18" rx="1.5" />
          <rect x="359" y="40" width="10" height="24" rx="1.5" />
          <path d="M372 64 L377 45 L384 47 L379 64" />
        </g>

        {/* Volumetric Desk Lamp Cone (Illuminated Focal Plane) */}
        <path
          d="M311 103 L194 198 L338 198 L328 103 Z"
          fill="url(#axDeskLampCone)"
          className="transition-opacity duration-700"
        />
        {active && (
          <ellipse
            cx="260"
            cy="196"
            rx="56"
            ry="7"
            fill="var(--atmo-svg-3)"
            opacity="0.16"
            filter="url(#axLampBlur)"
          />
        )}

        {/* Study Desk Lamp (Right side of desk) */}
        <g stroke="var(--ax-stroke)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Base */}
          <path d="M336 198 L366 198" strokeWidth="1.8" />
          <path d="M342 198 L345 193 L359 193 L362 198" />
          {/* Articulated Arm */}
          <path d="M352 193 L364 142 L329 98" />
          <circle cx="364" cy="142" r="2.2" fill="var(--ax-canvas)" />
          {/* Lamp Shade */}
          <path
            d="M334 96 L310 103 L325 113 L336 101 Z"
            fill="var(--ax-panel)"
          />
          {/* Warm Bulb Dot */}
          <circle
            cx="321"
            cy="106"
            r="2.6"
            fill={active ? 'var(--atmo-svg-3)' : 'var(--ax-stroke-dim)'}
            stroke="none"
            className="transition-all duration-500"
          />
        </g>

        {/* Classroom Desk */}
        <g stroke="var(--ax-stroke)" strokeLinecap="round" strokeLinejoin="round">
          {/* Desk Tabletop */}
          <line x1="168" y1="198" x2="378" y2="198" strokeWidth="1.5" />
          <line x1="172" y1="204" x2="374" y2="204" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
          {/* Desk Legs */}
          <line x1="184" y1="204" x2="184" y2="246" strokeWidth="1.25" />
          <line x1="360" y1="204" x2="360" y2="246" strokeWidth="1.25" />
          {/* Under-desk cross shelf / drawer detail */}
          <rect x="304" y="204" width="46" height="15" rx="2" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
          <line x1="322" y1="211.5" x2="332" y2="211.5" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
        </g>

        {/* Open Notebook & Pen on Desk (Illuminated Plane) */}
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M214 198 L223 189 L252 192 L280 189 L288 198 Z"
            fill="url(#axBookLight)"
            stroke="var(--ax-stroke)"
            strokeWidth="1.15"
          />
          <line x1="252" y1="192" x2="252" y2="198" stroke="var(--ax-stroke-dim)" strokeWidth="1" />
          {/* Subtle notebook lines */}
          <line x1="227" y1="194" x2="245" y2="195" stroke="var(--ax-stroke-dim)" strokeWidth="0.9" />
          <line x1="259" y1="195" x2="275" y2="194" stroke="var(--ax-stroke-dim)" strokeWidth="0.9" />
        </g>

        {/* Steaming Coffee / Tea Mug on Desk */}
        <g stroke="var(--ax-stroke)" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
          <path d="M298 184 L311 184 L310 198 L299 198 Z" fill="var(--ax-panel)" />
          <path d="M311 187 C316 187 316 194 310.5 194" />
          {/* Gentle animated steam */}
          <g
            stroke="var(--ax-stroke-dim)"
            strokeWidth="1"
            className={active ? 'ax-steam-rise' : 'opacity-35'}
          >
            <path d="M302 180 C300 175 304 172 302 167" />
            <path d="M307 179 C305 174 309 171 307 166" />
          </g>
        </g>

        {/* Seated Student Silhouette (Calm minimalist editorial line art) */}
        <g
          stroke="var(--ax-stroke)"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={active && !isBreak ? 'ax-student-focus' : ''}
        >
          {/* Chair Backrest & Seat */}
          <path d="M118 150 L125 210 L166 210" stroke="var(--ax-stroke-dim)" strokeWidth="1.25" />
          <line x1="127" y1="210" x2="122" y2="246" stroke="var(--ax-stroke-dim)" strokeWidth="1.2" />
          <line x1="160" y1="210" x2="165" y2="246" stroke="var(--ax-stroke-dim)" strokeWidth="1.2" />

          {/* Head — gently tilted toward the open notebook */}
          <circle cx="174" cy="126" r="14" fill="var(--ax-canvas)" />
          {/* Subtle headphone band detail (study studio touch) */}
          <path d="M161 124 C161 112 184 111 186 122" stroke="var(--atmo-accent-light)" strokeWidth="1.25" opacity="0.85" />
          <rect x="159" y="122" width="4.5" height="9" rx="2" fill="var(--ax-panel)" stroke="var(--atmo-accent-light)" strokeWidth="1.1" />

          {/* Torso / Shoulders leaning calmly forward */}
          <path
            d="M162 142 C148 148 136 168 136 196 C136 204 143 207 154 207 L176 207"
            fill="var(--ax-canvas)"
          />
          <path d="M174 143 C186 150 194 166 204 180 L232 191" />
          {/* Forearm resting on desk writing/reading */}
          <path d="M166 160 C176 172 190 184 206 192 L228 194" />
          {/* Stylus / Pen in hand */}
          <line x1="226" y1="192" x2="236" y2="186" stroke="var(--atmo-accent-light)" strokeWidth="1.3" />

          {/* Legs seated under desk */}
          <path d="M164 207 C178 207 188 212 192 224 L196 244 L208 246" />
          <path d="M150 207 C162 214 170 222 174 244 L184 246" stroke="var(--ax-stroke-dim)" />
        </g>

        {/* Signature Starlight Sparks */}
        <path
          d="M272 72 L273.5 76.5 L278 78 L273.5 79.5 L272 84 L270.5 79.5 L266 78 L270.5 76.5 Z"
          fill="var(--atmo-accent-light)"
          className="ax-star-1"
          opacity={active ? '0.9' : '0.45'}
        />
        <circle cx="294" cy="64" r="1.4" fill="var(--ax-stroke)" className="ax-star-2" opacity="0.55" />

        {/* Editorial Ground Horizon Line */}
        <line x1="34" y1="247" x2="406" y2="247" stroke="var(--ax-stroke-dim)" strokeWidth="1" strokeLinecap="round" />
      </svg>
    </div>
  );
}
