import { useEffect, useState } from 'react';
import { AxisMark } from './Artwork';

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    // Hide Capacitor native splash smoothly if running on iOS/Android
    import('@capacitor/splash-screen')
      .then(({ SplashScreen: NativeSplash }) => NativeSplash.hide())
      .catch(() => {});

    const fadeTimer = setTimeout(() => setFadingOut(true), 1350);
    const doneTimer = setTimeout(() => onComplete(), 2050);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden transition-opacity duration-700 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ background: '#070709' }}
    >
      {/* Subtle spectral light emerging behind the mark and melting into the canvas */}
      <div
        className="ax-splash-glow absolute w-[320px] h-[320px] rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, var(--atmo-glow-a) 0%, var(--atmo-glow-b) 48%, transparent 72%)',
          filter: 'blur(34px)',
        }}
      />

      {/* Centered Eixo Estelar mark that melts into the background */}
      <div className="ax-splash-mark relative flex flex-col items-center gap-4 text-white select-none">
        <AxisMark className="w-20 h-20" />
        <span className="font-serif-editorial text-[22px] tracking-[0.04em] text-white/85">Axis</span>
      </div>
    </div>
  );
}
