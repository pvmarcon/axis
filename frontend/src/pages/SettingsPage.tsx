import { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Loader2, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  api,
  getApiBaseUrl,
  getSyncStatus,
  saveAndTestSyncEndpoint,
  subscribeSyncStatus,
  syncWithServer,
  type SyncStatus,
} from '../lib/api';
import {
  AI_PROVIDERS,
  clearAIConfig,
  loadAIConfig,
  saveAIConfig,
  type AIConfig,
  type AIProviderId,
} from '../lib/aiConfig';
import { testAIConnection } from '../lib/aiClient';
import type { BootstrapResponse } from '../lib/types';
import { useUIStore } from '../store/useUIStore';
import { ProviderLogo } from '../components/ProviderLogos';

const GOAL_PRESETS = [
  { label: '1h', min: 60 },
  { label: '2h', min: 120 },
  { label: '3h', min: 180 },
  { label: '4h', min: 240 },
  { label: '5h', min: 300 },
];

const SYNC_STATUS_COPY: Record<SyncStatus, { label: string; helper: string; active: boolean }> = {
  synced: {
    label: 'Sincronizado',
    helper: 'Celular e computador estão alinhados com o mesmo estado.',
    active: true,
  },
  syncing: {
    label: 'Sincronizando...',
    helper: 'Atualizando alterações mais recentes entre dispositivos.',
    active: true,
  },
  offline: {
    label: 'Modo offline ativo',
    helper: 'Sem conexão no momento. Tudo segue salvo neste dispositivo e sincroniza assim que reconectar.',
    active: false,
  },
  'local-only': {
    label: 'Apenas neste dispositivo',
    helper: 'Adicione um endereço de sincronização para manter celular e computador sempre iguais.',
    active: false,
  },
};

export function SettingsPage({ data }: { data: BootstrapResponse }) {
  const qc = useQueryClient();
  const { showToast } = useUIStore();

  // Profile & Goal
  const [userName, setUserName] = useState(data.settings.userName);
  const [dailyGoalMin, setDailyGoalMin] = useState(data.settings.dailyGoalMin || 180);
  const [savingProfile, setSavingProfile] = useState(false);

  // Sync server
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(getSyncStatus);
  const [testingSync, setTestingSync] = useState(false);

  // AI provider config
  const [ai, setAi] = useState<AIConfig>(loadAIConfig);
  const [showKey, setShowKey] = useState(false);
  const [testingAI, setTestingAI] = useState(false);

  useEffect(() => subscribeSyncStatus(setSyncStatus), []);

  useEffect(() => {
    setUserName(data.settings.userName);
    setDailyGoalMin(data.settings.dailyGoalMin || 180);
  }, [data.settings.userName, data.settings.dailyGoalMin]);

  const activeProvider = AI_PROVIDERS.find((p) => p.id === ai.provider) ?? AI_PROVIDERS[0];
  const syncMeta = SYNC_STATUS_COPY[syncStatus];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.updateSettings({
        userName: userName.trim() || data.settings.userName,
        dailyGoalMin,
      });
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      showToast('Perfil atualizado');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestingSync(true);
    try {
      const clean = serverUrl.trim();
      const res = await saveAndTestSyncEndpoint(clean);
      setServerUrl(getApiBaseUrl());
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      if (!clean) {
        showToast('Sincronização removida · usando modo local');
      } else if (res.reachable) {
        showToast('Conectado e sincronizado');
      } else {
        showToast('Endereço salvo · continuando offline até reconectar');
      }
    } finally {
      setTestingSync(false);
    }
  };

  const handleManualSync = async () => {
    setTestingSync(true);
    try {
      await syncWithServer(true);
      await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      const status = getSyncStatus();
      showToast(status === 'synced' ? 'Tudo sincronizado' : 'Sem alcance agora · dados salvos localmente');
    } finally {
      setTestingSync(false);
    }
  };

  const handleSelectProvider = (providerId: AIProviderId) => {
    const meta = AI_PROVIDERS.find((p) => p.id === providerId)!;
    setAi((prev) => ({
      ...prev,
      provider: providerId,
      model: meta.defaultModel,
    }));
  };

  const handleSaveAI = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveAIConfig(ai);
    setAi(saved);
    showToast(saved.enabled ? `IA conectada (${activeProvider.name})` : 'Configuração de IA salva');
  };

  const handleTestAI = async () => {
    if (!ai.apiKey.trim() || testingAI) return;
    setTestingAI(true);
    try {
      const saved = saveAIConfig(ai);
      setAi(saved);
      await testAIConnection(saved);
      showToast(`${activeProvider.name} respondeu normalmente`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao testar conexão com a IA');
    } finally {
      setTestingAI(false);
    }
  };

  const handleRemoveAI = () => {
    const reset = clearAIConfig();
    setAi(reset);
    showToast('Chave de IA removida deste dispositivo');
  };

  return (
    <div className="max-w-[820px] mx-auto px-4 sm:px-6 md:px-12 py-8 md:py-10 space-y-8 w-full min-w-0">
      <div className="pb-6 border-b ax-hairline">
        <p className="text-[11px] sm:text-[12px] uppercase tracking-[0.06em] ax-text-muted mb-2">Preferências</p>
        <h1 className="font-serif-editorial text-[30px] sm:text-[34px] leading-[1.2] tracking-[-0.02em] ax-text-pure">
          Configurações
        </h1>
      </div>

      {/* 1. AI Integration (BYOK) */}
      <section className="ax-panel-24 p-5 sm:p-7 space-y-6 ax-scroll-reveal">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--atmo-accent-light)' }} strokeWidth={1.6} />
              <h2 className="font-serif-editorial text-[22px] leading-tight ax-text-pure">Inteligência Artificial</h2>
            </div>
            <p className="text-xs ax-text-muted leading-relaxed max-w-lg">
              Conecte sua própria chave para resumir anotações, gerar flashcards automáticos e tirar dúvidas direto no seu espaço.
            </p>
          </div>
          {ai.enabled && (
            <span
              className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[11px] ax-text-heading"
              style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline-strong)' }}
            >
              <ProviderLogo provider={ai.provider} className="w-3.5 h-3.5" />
              <span>{activeProvider.name} ativo</span>
            </span>
          )}
        </div>

        {/* Provider Selector Cards with Brand Logos */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {AI_PROVIDERS.map((p) => {
            const selected = ai.provider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectProvider(p.id)}
                className="relative flex flex-col items-start gap-2.5 p-3.5 rounded-2xl text-left transition-all cursor-pointer active:scale-[0.98]"
                style={{
                  background: selected ? 'var(--ax-ghost-hover)' : 'var(--ax-ghost)',
                  border: selected ? '1px solid var(--ax-hairline-strong)' : '1px solid var(--ax-hairline)',
                }}
              >
                <div className="w-full flex items-center justify-between">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center"
                    style={{ background: 'var(--ax-canvas)', border: '1px solid var(--ax-hairline)' }}
                  >
                    <ProviderLogo provider={p.id} className="w-4.5 h-4.5" />
                  </div>
                  {selected && (
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center"
                      style={{ background: 'var(--ax-primary-bg)', color: 'var(--ax-primary-fg)' }}
                    >
                      <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                    </span>
                  )}
                </div>
                <div className="min-w-0 w-full">
                  <div className={`text-[13px] truncate ${selected ? 'ax-text-pure font-medium' : 'ax-text-heading'}`}>
                    {p.name}
                  </div>
                  <div className="text-[10.5px] ax-text-faint truncate">{p.company}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Provider Details + Key Input */}
        <form onSubmit={handleSaveAI} className="space-y-4 pt-1">
          <div className="flex items-center gap-2.5 text-xs ax-text-muted">
            <ProviderLogo provider={activeProvider.id} className="w-4 h-4 shrink-0" />
            <span>{activeProvider.tagline}</span>
          </div>

          {/* Model Pills */}
          <div className="space-y-2">
            <label className="text-[11px] uppercase tracking-[0.06em] ax-text-faint block">Modelo</label>
            <div className="flex flex-wrap gap-1.5">
              {activeProvider.models.map((m) => {
                const isSelected = ai.model === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAi((prev) => ({ ...prev, model: m }))}
                    className={`h-8 px-3 rounded-full text-xs font-mono-code transition-all cursor-pointer ${
                      isSelected ? 'ax-pill-primary' : 'ax-pill-ghost'
                    }`}
                    style={isSelected ? undefined : { border: '1px solid var(--ax-hairline)' }}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          {ai.provider === 'custom' && (
            <div className="space-y-1.5">
              <label className="text-xs ax-text-muted block">Endereço do provedor (URL base)</label>
              <input
                type="url"
                value={ai.customBaseUrl ?? ''}
                onChange={(e) => setAi((prev) => ({ ...prev, customBaseUrl: e.target.value }))}
                placeholder="Ex.: https://openrouter.ai/api/v1"
                className="ax-input w-full rounded-xl px-3.5 h-10 text-xs font-mono-code"
              />
            </div>
          )}

          {/* API Key Input */}
          <div className="space-y-1.5">
            <label className="text-xs ax-text-muted block">Chave de acesso ({activeProvider.name})</label>
            <div className="relative flex items-center">
              <input
                type={showKey ? 'text' : 'password'}
                value={ai.apiKey}
                onChange={(e) => setAi((prev) => ({ ...prev, apiKey: e.target.value }))}
                placeholder={activeProvider.keyPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className="ax-input w-full rounded-xl pl-3.5 pr-11 h-11 text-xs font-mono-code"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
                className="absolute right-2 w-8 h-8 rounded-full flex items-center justify-center ax-text-muted hover:text-[var(--ax-text-pure)] cursor-pointer"
              >
                {showKey ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
              </button>
            </div>
            <p className="text-[11px] ax-text-faint">
              Sua chave fica guardada apenas neste dispositivo e nunca é compartilhada com terceiros.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="submit" className="ax-pill-primary h-9 px-5 text-xs">
              Salvar configuração
            </button>
            {ai.apiKey.trim() && (
              <button
                type="button"
                disabled={testingAI}
                onClick={() => void handleTestAI()}
                className="ax-pill-ghost h-9 px-4 text-xs"
                style={{ border: '1px solid var(--ax-hairline)' }}
              >
                {testingAI ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />}
                {testingAI ? 'Testando...' : 'Testar conexão'}
              </button>
            )}
            {ai.enabled && (
              <button
                type="button"
                onClick={handleRemoveAI}
                className="ax-pill-ghost h-9 px-3.5 text-xs ax-text-muted"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                Remover chave
              </button>
            )}
          </div>
        </form>
      </section>

      {/* 2. Sync & Server Address (with guaranteed non-blocking offline fallback) */}
      <section className="ax-panel-24 p-5 sm:p-7 space-y-5 ax-scroll-reveal">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-serif-editorial text-[22px] leading-tight ax-text-pure">Sincronização</h2>
            <p className="text-xs ax-text-muted leading-relaxed max-w-lg">
              Conecte seu endereço de sincronização para manter celular e computador sempre idênticos.
            </p>
          </div>
          <span
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[11px] ax-text-heading"
            style={{ background: 'var(--ax-ghost)', border: '1px solid var(--ax-hairline)' }}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${syncStatus === 'syncing' ? 'animate-pulse' : ''}`}
              style={{
                background: syncMeta.active ? 'var(--atmo-accent-light)' : 'var(--ax-text-faint)',
              }}
            />
            {syncMeta.label}
          </span>
        </div>

        <form onSubmit={handleSaveServer} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="text-xs ax-text-muted block">Endereço do servidor (opcional)</label>
            <input
              type="text"
              inputMode="url"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="Ex.: http://192.168.1.50:4729"
              className="ax-input w-full rounded-xl px-3.5 h-11 text-xs font-mono-code"
            />
            <p className="text-[11px] ax-text-faint leading-relaxed">{syncMeta.helper}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="submit" disabled={testingSync} className="ax-pill-primary h-9 px-5 text-xs">
              {testingSync ? 'Verificando...' : 'Salvar endereço'}
            </button>
            {getApiBaseUrl() && (
              <button
                type="button"
                disabled={testingSync}
                onClick={handleManualSync}
                className="ax-pill-ghost h-9 px-4 text-xs"
                style={{ border: '1px solid var(--ax-hairline)' }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testingSync ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                Sincronizar agora
              </button>
            )}
            {serverUrl && (
              <button
                type="button"
                onClick={async () => {
                  setServerUrl('');
                  await saveAndTestSyncEndpoint('');
                  showToast('Usando apenas neste dispositivo');
                }}
                className="ax-pill-ghost h-9 px-3.5 text-xs ax-text-muted"
              >
                Limpar
              </button>
            )}
          </div>
        </form>
      </section>

      {/* 3. Profile & Daily Goal */}
      <section className="ax-panel-24 p-5 sm:p-7 space-y-5 ax-scroll-reveal">
        <div className="space-y-1">
          <h2 className="font-serif-editorial text-[22px] leading-tight ax-text-pure">Perfil e meta</h2>
          <p className="text-xs ax-text-muted">Ajuste seu nome e quanto tempo deseja estudar por dia.</p>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs ax-text-muted block">Seu nome</label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="Como devemos te chamar"
              className="ax-input w-full rounded-xl px-3.5 h-10 text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs ax-text-muted block">Meta diária de foco</label>
            <div className="flex flex-wrap gap-2">
              {GOAL_PRESETS.map((g) => {
                const active = dailyGoalMin === g.min;
                return (
                  <button
                    key={g.min}
                    type="button"
                    onClick={() => setDailyGoalMin(g.min)}
                    className={`h-9 px-4 rounded-full text-xs font-mono-code transition-all cursor-pointer ${
                      active ? 'ax-pill-primary' : 'ax-pill-ghost'
                    }`}
                    style={active ? undefined : { border: '1px solid var(--ax-hairline)' }}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="submit" disabled={savingProfile} className="ax-pill-primary h-9 px-5 text-xs">
            {savingProfile ? 'Salvando...' : 'Salvar perfil'}
          </button>
        </form>
      </section>
    </div>
  );
}
