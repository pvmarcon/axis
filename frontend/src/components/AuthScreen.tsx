import { useState } from 'react';
import { ArrowRight, Server } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api, getApiBaseUrl, setApiBaseUrl } from '../lib/api';
import { useUIStore } from '../store/useUIStore';
import { AxisMark } from './Artwork';
import { WeatherFx } from './WeatherFx';

interface AuthScreenProps {
  initialName?: string;
  onAuthenticated: () => void;
}

export function AuthScreen({ initialName = '', onAuthenticated }: AuthScreenProps) {
  const qc = useQueryClient();
  const { atmosphere, showToast } = useUIStore();

  const [mode, setMode] = useState<'quick' | 'login' | 'signup'>('quick');
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  // Optional Docker server URL config (helpful on Capacitor Android/iOS builds)
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());

  const handleSimplifiedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      if (showServerConfig) {
        setApiBaseUrl(serverUrl);
      }
      await api.updateSettings({ userName: clean, onboarded: true });
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      onAuthenticated();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível conectar ao servidor');
      setBusy(false);
    }
  };

  const handleVisualAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const derivedName =
      name.trim() ||
      (email.includes('@') ? email.split('@')[0].replace(/[._-]+/g, ' ') : '') ||
      'Estudante';
    const capitalized = derivedName.charAt(0).toUpperCase() + derivedName.slice(1);
    setBusy(true);
    try {
      if (showServerConfig) {
        setApiBaseUrl(serverUrl);
      }
      await api.updateSettings({ userName: capitalized, onboarded: true });
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      showToast('Modo local offline ativo — conta sincronizada localmente');
      onAuthenticated();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao conectar ao backend');
      setBusy(false);
    }
  };

  const handleOAuthClick = (provider: string) => {
    showToast(`${provider} OAuth será conectado no modo nuvem — use o acesso simplificado por enquanto`);
  };

  return (
    <div className="min-h-screen w-full ax-atmosphere flex flex-col justify-between px-5 py-8 sm:py-12 ax-auth-enter">
      <div className="ax-atmosphere-glow" />
      <WeatherFx atmosphere={atmosphere} />
      <div className="ax-grain" />

      {/* Top quiet brand bar */}
      <div className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <AxisMark className="w-5 h-5 ax-text-pure" />
          <span className="font-serif-editorial text-[19px] tracking-[-0.015em] ax-text-pure">Axis</span>
        </div>
        <button
          type="button"
          onClick={() => setShowServerConfig((v) => !v)}
          className="ax-pill-ghost h-8 px-3 text-[11px] ax-text-muted"
          style={{ border: '1px solid var(--ax-hairline)' }}
        >
          <Server className="w-3 h-3" strokeWidth={1.5} />
          Servidor
        </button>
      </div>

      {/* Centered Auth Card */}
      <div className="relative z-10 w-full max-w-[420px] mx-auto my-auto py-8 space-y-6">
        <div className="text-center space-y-2.5">
          <div className="flex justify-center mb-4">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center ax-text-pure"
              style={{ background: 'var(--ax-panel)', border: '1px solid var(--ax-hairline-strong)' }}
            >
              <AxisMark className="w-7 h-7" />
            </div>
          </div>
          <h1 className="font-serif-editorial text-[32px] sm:text-[36px] leading-[1.16] tracking-[-0.02em] ax-text-pure">
            {mode === 'quick' && 'Comece seu eixo.'}
            {mode === 'login' && 'Entrar no Axis.'}
            {mode === 'signup' && 'Criar sua conta.'}
          </h1>
          <p className="text-[13.5px] leading-relaxed ax-text-muted max-w-xs mx-auto">
            {mode === 'quick' && 'Modo local sem fricção. Informe apenas seu nome para preparar seu espaço.'}
            {mode === 'login' && 'Acesse suas matérias, notas e revisões espaçadas.'}
            {mode === 'signup' && 'Interface visual pronta para sincronização em nuvem futura.'}
          </p>
        </div>

        {/* Mode Selector Capsule */}
        <div
          className="grid grid-cols-3 p-1 rounded-full text-xs"
          style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}
        >
          <button
            type="button"
            onClick={() => setMode('quick')}
            className={`h-8 rounded-full transition-all cursor-pointer ${mode === 'quick' ? 'ax-pill-primary' : 'ax-text-muted hover:text-[var(--ax-text-heading)]'}`}
          >
            Simplificado
          </button>
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`h-8 rounded-full transition-all cursor-pointer ${mode === 'login' ? 'ax-pill-primary' : 'ax-text-muted hover:text-[var(--ax-text-heading)]'}`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`h-8 rounded-full transition-all cursor-pointer ${mode === 'signup' ? 'ax-pill-primary' : 'ax-text-muted hover:text-[var(--ax-text-heading)]'}`}
          >
            Criar conta
          </button>
        </div>

        {/* Optional Remote Docker Server URL (for Capacitor Mobile) */}
        {showServerConfig && (
          <div className="ax-panel-16 p-4 space-y-2 ax-reveal">
            <label className="text-[11px] uppercase tracking-[0.06em] ax-text-muted block">
              URL do container Docker (opcional no mobile)
            </label>
            <input
              type="url"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="Ex.: http://192.168.1.50:4729 (vazio = local)"
              className="ax-input w-full rounded-xl px-3.5 py-2 text-xs font-mono-code"
            />
          </div>
        )}

        {/* Panel Body */}
        <div className="ax-panel-24 p-6 space-y-5">
          {mode === 'quick' ? (
            <form onSubmit={handleSimplifiedSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs ax-text-muted block">Como devemos te chamar?</label>
                <input
                  autoFocus
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                  className="ax-input w-full rounded-xl px-4 h-11 text-sm"
                />
              </div>
              <button type="submit" disabled={busy || !name.trim()} className="ax-pill-primary w-full h-11 text-sm group">
                {busy ? 'Preparando espaço...' : 'Entrar no Axis'}
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
              </button>
              <p className="text-[11.5px] ax-text-faint text-center leading-relaxed">
                Seus estudos ficam salvos localmente no seu container SQLite sem necessidade de senha agora.
              </p>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Visual OAuth Options */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleOAuthClick('Google')}
                  className="ax-pill-ghost h-10 text-xs gap-2"
                  style={{ border: '1px solid var(--ax-hairline)' }}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.69 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.15 14.69 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.17s4.01 8.97 8.97 8.97c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.27z" />
                  </svg>
                  Google
                </button>
                <button
                  type="button"
                  onClick={() => handleOAuthClick('GitHub')}
                  className="ax-pill-ghost h-10 text-xs gap-2"
                  style={{ border: '1px solid var(--ax-hairline)' }}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.39 6.84 9.75.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.36 9.36 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.26C22 6.58 17.52 2 12 2z" />
                  </svg>
                  GitHub
                </button>
                <button
                  type="button"
                  onClick={() => handleOAuthClick('Apple')}
                  className="ax-pill-ghost h-10 text-xs gap-2"
                  style={{ border: '1px solid var(--ax-hairline)' }}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M16.37 12.68c-.02-2.04 1.66-3.02 1.74-3.07-.95-1.39-2.42-1.58-2.95-1.6-1.25-.13-2.45.74-3.09.74-.64 0-1.62-.72-2.66-.7-1.37.02-2.63.8-3.34 2.02-1.43 2.48-.36 6.15 1.02 8.16.68.98 1.49 2.08 2.55 2.04 1.02-.04 1.41-.66 2.65-.66 1.24 0 1.59.66 2.67.64 1.1-.02 1.8-.99 2.47-1.98.78-1.14 1.1-2.25 1.12-2.31-.02-.01-2.16-.83-2.18-3.28zM14.35 6.62c.56-.69.94-1.63.84-2.58-.81.03-1.8.54-2.38 1.23-.52.6-.98 1.57-.86 2.5.91.07 1.84-.46 2.4-1.15z" />
                  </svg>
                  Apple
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px] ax-text-faint">
                <div className="h-[1px] flex-1 bg-[var(--ax-hairline)]" />
                <span>ou com e-mail</span>
                <div className="h-[1px] flex-1 bg-[var(--ax-hairline)]" />
              </div>

              <form onSubmit={handleVisualAuthSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Seu nome"
                    className="ax-input w-full rounded-xl px-4 h-10 text-sm"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="ax-input w-full rounded-xl px-4 h-10 text-sm"
                />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Senha"
                  className="ax-input w-full rounded-xl px-4 h-10 text-sm"
                />
                <button type="submit" disabled={busy} className="ax-pill-primary w-full h-11 text-sm mt-1">
                  {busy ? 'Entrando...' : mode === 'login' ? 'Entrar' : 'Criar conta'}
                </button>
              </form>

              <p className="text-[11px] ax-text-faint text-center">
                Autenticação remota em desenvolvimento · acesso salvo no container local.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Footer note */}
      <div className="relative z-10 text-center text-[11px] ax-text-faint">
        Axis · Armazenamento local em SQLite
      </div>
    </div>
  );
}
