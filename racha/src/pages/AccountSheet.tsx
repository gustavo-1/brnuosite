import { Cloud, LogOut, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toasts';
import { signInWithGoogle, signOutEverywhere } from '../data/account';
import { useUser } from '../data/hooks';
import { describeError, errorCode } from '../lib/errors';

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function AccountSheet({ onClose }: { onClose: () => void }) {
  const user = useUser();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const google = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
      toast.show('Pronto! Suas viagens agora ficam na sua conta Google.');
      onClose();
    } catch (error) {
      const code = errorCode(error);
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        toast.show(describeError(error), { tone: 'error' });
      }
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!confirm('Sair da conta Google neste aparelho? Suas viagens continuam salvas na conta.')) return;
    setBusy(true);
    await signOutEverywhere();
  };

  return (
    <Sheet title="Sua conta" onClose={onClose}>
      {user.isAnonymous ? (
        <div className="stack-lg">
          <div className="row-between" style={{ justifyContent: 'flex-start' }}>
            <span className="bubble">
              <Smartphone size={22} />
            </span>
            <div>
              <div className="list-row-title">Sem login, neste aparelho</div>
              <div className="small muted">Ninguém precisa de conta para usar o Racha.</div>
            </div>
          </div>
          <p className="muted">
            Suas viagens estão ligadas a este navegador. Entre com Google para abri-las em outros aparelhos e não perder
            o acesso se limpar os dados do navegador.
          </p>
          <button type="button" className="btn btn-outline btn-lg" onClick={google} disabled={busy}>
            <GoogleLogo /> {busy ? 'Entrando…' : 'Entrar com Google'}
          </button>
        </div>
      ) : (
        <div className="stack-lg">
          <div className="row-between" style={{ justifyContent: 'flex-start' }}>
            {user.photoURL ? (
              <img src={user.photoURL} alt="" width={48} height={48} style={{ borderRadius: '50%' }} referrerPolicy="no-referrer" />
            ) : (
              <Avatar name={user.displayName ?? user.email ?? '?'} index={0} size="lg" />
            )}
            <div className="truncate">
              <div className="list-row-title truncate">{user.displayName ?? 'Conta Google'}</div>
              <div className="small muted truncate">{user.email}</div>
            </div>
          </div>
          <p className="muted row-between" style={{ justifyContent: 'flex-start' }}>
            <Cloud size={18} /> Suas viagens estão salvas na sua conta.
          </p>
          <button type="button" className="btn btn-danger" onClick={signOut} disabled={busy}>
            <LogOut size={18} /> Sair desta conta
          </button>
        </div>
      )}
    </Sheet>
  );
}
