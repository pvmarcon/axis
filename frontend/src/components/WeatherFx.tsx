import React, { useMemo } from 'react';
import { isRainAtmosphere, type AtmosphereKey } from '../lib/atmospheres';

export function WeatherFx({ atmosphere }: { atmosphere: AtmosphereKey }) {
  const stars = useMemo(() => {
    const count = atmosphere === 'dusk-warm' ? 14 : 42;
    return Array.from({ length: count }, (_, i) => ({
      left: ((i * 37 + 11) % 96) + 2,
      top: ((i * 23 + 7) % (atmosphere === 'dusk-warm' ? 40 : 68)) + 4,
      size: i % 7 === 0 ? 2.2 : i % 3 === 0 ? 1.5 : 1.1,
      dur: (3.2 + (i % 5) * 0.9).toFixed(1),
      del: ((i % 8) * 0.45).toFixed(2),
      minOp: (0.14 + (i % 3) * 0.06).toFixed(2),
      maxOp: (0.58 + (i % 4) * 0.1).toFixed(2),
    }));
  }, [atmosphere]);

  const drops = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => ({
        left: ((i * 29 + 5) % 104) - 2,
        height: 28 + (i % 5) * 14,
        dur: (0.85 + (i % 6) * 0.19).toFixed(2),
        del: (-((i * 0.17) % 2.1)).toFixed(2),
        op: (0.24 + (i % 4) * 0.11).toFixed(2),
      })),
    []
  );

  if (atmosphere === 'night-clear' || atmosphere === 'dawn-aurora' || atmosphere === 'dusk-warm') {
    return (
      <div className="ax-weather-fx" aria-hidden="true">
        {stars.map((s, idx) => (
          <span
            key={idx}
            className="ax-star-dot"
            style={
              {
                left: `${s.left}%`,
                top: `${s.top}%`,
                width: `${s.size}px`,
                height: `${s.size}px`,
                '--s-dur': `${s.dur}s`,
                '--s-del': `${s.del}s`,
                '--s-min': s.minOp,
                '--s-max': s.maxOp,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    );
  }

  if (isRainAtmosphere(atmosphere)) {
    return (
      <div className="ax-weather-fx" aria-hidden="true">
        {drops.map((d, idx) => (
          <span
            key={idx}
            className="ax-rain-drop"
            style={
              {
                left: `${d.left}%`,
                height: `${d.height}px`,
                '--r-dur': `${d.dur}s`,
                '--r-del': `${d.del}s`,
                '--r-op': d.op,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    );
  }

  if (atmosphere === 'morning-sun') {
    return (
      <div className="ax-weather-fx" aria-hidden="true">
        <div className="ax-sun-ray" />
      </div>
    );
  }

  return null;
}
