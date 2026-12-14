import { ChevronRight, Copy, Plus, Settings2, Share2, Smartphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Avatar } from '../../components/Avatar';
import { useToast } from '../../components/Toasts';
import { newParticipant, saveParticipant } from '../../data/api';
import { PIX_KEY_LABELS, parsePixKey } from '../../lib/pix';
import { copyText } from '../../lib/share';
import { tripUrl } from '../../router';
import type { TripContext } from './TripPage';

export function GroupTab({ ctx, onInvite }: { ctx: TripContext; onInvite: () => void }) {
  const { trip, me } = ctx;
  const toast = useToast();
  const [name, setName] = useState('');

  const add = (event: FormEvent) => {
    event.preventDefault();
    const clean = name.trim().slice(0, 40);
    if (!clean) return;
    if (trip.participants.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
      toast.show(`Já existe alguém chamado ${clean} na viagem.`, { tone: 'error' });
      return;
    }
    if (trip.participants.length >= 50) {
      toast.show('Uma viagem pode ter no máximo 50 pessoas.', { tone: 'error' });
      return;
    }
    toast.track(saveParticipant(trip.id, newParticipant(clean)), 'Não foi possível adicionar');
    setName('');
  };

  const copyLink = async () => {
    await copyText(tripUrl(trip.id));
    toast.show('Link copiado!');
  };

  const devices = trip.memberUids.length;

  return (
    <>
      <div className="section-title">
        <h2>Pessoas ({trip.participants.length})</h2>
      </div>
      <ul className="list">
        {trip.participants.map((p, index) => {
          const pix = p.pix ? parsePixKey(p.pix) : null;
          return (
            <li key={p.id}>
              <button type="button" className="list-row" onClick={() => ctx.open({ type: 'participant', participant: p })}>
                <Avatar name={p.name} index={index} />
                <div className="list-row-main">
                  <div className="list-row-title truncate">
                    {p.name} {p.id === me && <span className="badge badge-primary">você</span>}
                  </div>
                  <div className="tiny muted">{pix ? `Pix: ${PIX_KEY_LABELS[pix.type]}` : p.pix ? 'Pix cadastrado' : 'Sem chave Pix'}</div>
                </div>
                <ChevronRight size={18} className="faint" aria-hidden="true" />
              </button>
            </li>
          );
        })}
        <li>
          <form className="list-row" onSubmit={add}>
            <span className="bubble" aria-hidden="true" style={{ width: 36, height: 36, borderRadius: '50%' }}>
              <Plus size={18} />
            </span>
            <input
              className="input input-sm"
              placeholder="Adicionar pessoa"
              aria-label="Nome da nova pessoa"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!name.trim()}>
              Adicionar
            </button>
          </form>
        </li>
      </ul>

      <div className="section-title">
        <h2>Convidar</h2>
      </div>
      <div className="card stack">
        <p className="small muted">
          Quem abrir o link entra na viagem e pode ver e anotar gastos. Mande no grupo da viagem!
        </p>
        <div className="code-box">{tripUrl(trip.id)}</div>
        <div className="transfer-actions">
          <button type="button" className="btn btn-primary" onClick={onInvite}>
            <Share2 size={18} /> Compartilhar
          </button>
          <button type="button" className="btn btn-outline" onClick={copyLink}>
            <Copy size={18} /> Copiar link
          </button>
        </div>
        <p className="tiny faint row-between" style={{ justifyContent: 'flex-start', gap: 6 }}>
          <Smartphone size={14} /> {devices} {devices === 1 ? 'aparelho tem' : 'aparelhos têm'} acesso a esta viagem.
        </p>
      </div>

      <div className="section-title">
        <h2>Viagem</h2>
      </div>
      <button type="button" className="btn btn-outline btn-block" onClick={() => ctx.open({ type: 'settings' })}>
        <Settings2 size={18} /> Editar nome, capa e moeda
      </button>
    </>
  );
}
