import { AlertTriangle, CloudOff } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { describeError, isMissingDatabase } from '../lib/errors';

export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="center-screen" role="status">
      <div className="stack" style={{ alignItems: 'center' }}>
        <div className="spinner" />
        <span className="muted small">{label}</span>
      </div>
    </div>
  );
}

export function EmptyState({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-emoji" aria-hidden="true">
        {emoji}
      </div>
      <h3>{title}</h3>
      {children && <div className="small">{children}</div>}
    </div>
  );
}

function subscribeOnline(notify: () => void) {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine);
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="banner" role="status">
      <CloudOff size={18} />
      <span>Sem internet. Pode continuar anotando: tudo sincroniza quando a conexão voltar.</span>
    </div>
  );
}

/** Erro ao ler dados, com dica de configuração quando o Firestore não existe. */
export function DataError({ error }: { error: unknown }) {
  return (
    <div className="banner banner-error" role="alert">
      <AlertTriangle size={18} />
      <span>
        {isMissingDatabase(error) ? (
          <>
            O banco de dados ainda não foi criado. No Console do Firebase, abra <b>Firestore Database</b> e clique em{' '}
            <b>Criar banco de dados</b>.
          </>
        ) : (
          describeError(error)
        )}
      </span>
    </div>
  );
}
