import { RefreshCw } from 'lucide-react';
import { describeError, errorCode } from '../lib/errors';

/** Tela de erro de inicialização, com o passo a passo quando é falta de configuração. */
export function SetupScreen({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const code = errorCode(error);
  const authDisabled = code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation' || code === 'auth/configuration-not-found';
  const offline = code === 'auth/network-request-failed';

  return (
    <main className="center-screen">
      <div className="card stack">
        <div style={{ fontSize: '2.4rem' }} aria-hidden="true">
          {offline ? '📡' : '🛠️'}
        </div>
        {authDisabled ? (
          <>
            <h2>Falta ativar o login no Firebase</h2>
            <p className="muted small">O Racha usa login anônimo para ninguém precisar criar conta. Para ativar:</p>
            <ol className="small">
              <li>
                Abra o <a href="https://console.firebase.google.com/" target="_blank" rel="noreferrer">Console do Firebase</a> e
                escolha o projeto.
              </li>
              <li>
                Vá em <b>Authentication → Sign-in method</b>.
              </li>
              <li>
                Ative <b>Anônimo</b> (e, se quiser, <b>Google</b>).
              </li>
            </ol>
          </>
        ) : offline ? (
          <>
            <h2>Sem internet</h2>
            <p className="muted small">Na primeira vez o Racha precisa de conexão. Depois disso ele funciona offline.</p>
          </>
        ) : (
          <>
            <h2>Não foi possível iniciar</h2>
            <p className="muted small">{describeError(error)}</p>
          </>
        )}
        <button type="button" className="btn btn-primary" onClick={onRetry ?? (() => location.reload())}>
          <RefreshCw size={18} /> Tentar de novo
        </button>
      </div>
    </main>
  );
}
