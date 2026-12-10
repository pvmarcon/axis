import { useEffect, useState } from 'react';
import { getSyncStatus, subscribeSyncStatus, syncWithServer, type SyncStatus } from '../lib/api';

const STATUS_META: Record<SyncStatus, { label: string; dotColor: string }> = {
  synced: { label: 'Sincronizado', dotColor: 'var(--ax-text-heading)' },
  syncing: { label: 'Sincronizando', dotColor: 'var(--atmo-accent-light)' },
  offline: { label: 'Offline', dotColor: 'var(--ax-text-faint)' },
  'local-only': { label: 'Modo local', dotColor: 'var(--ax-text-faint)' },
};

export function SyncIndicator({ onManualSync }: { onManualSync?: () => void }) {
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus);

  useEffect(() => subscribeSyncStatus(setStatus), []);

  const meta = STATUS_META[status];

  const handleClick = () => {
    if (status === 'local-only') {
      onManualSync?.();
      return;
    }
    void syncWithServer();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title={status === 'local-only' ? 'Configurar sincronização' : 'Sincronizar agora'}
      className="inline-flex items-center gap-1.5 text-[11px] ax-text-faint hover:text-[var(--ax-text-heading)] transition-colors cursor-pointer"
    >
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${status === 'syncing' ? 'animate-pulse' : ''}`}
        style={{ background: meta.dotColor }}
      />
      <span>{meta.label}</span>
    </button>
  );
}
