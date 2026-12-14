import { Eye, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Avatar } from '../../components/Avatar';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toasts';
import { newParticipant, saveParticipant } from '../../data/api';
import type { TripContext } from './TripPage';

interface IdentitySheetProps {
  ctx: TripContext;
  setMe: (id: string | null) => void;
  onClose: () => void;
}

/** "Quem é você nesta viagem?" — guarda a escolha só neste aparelho. */
export function IdentitySheet({ ctx, setMe, onClose }: IdentitySheetProps) {
  const { trip, me } = ctx;
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  const choose = (id: string | null) => {
    setMe(id);
    onClose();
  };

  const addMe = (event: FormEvent) => {
    event.preventDefault();
    const clean = name.trim().slice(0, 40);
    if (!clean) return;
    const existing = trip.participants.find((p) => p.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      choose(existing.id);
      return;
    }
    const person = newParticipant(clean);
    toast.track(saveParticipant(trip.id, person), 'Não foi possível adicionar você');
    choose(person.id);
  };

  return (
    <Sheet title="Quem é você nesta viagem?" onClose={() => (me ? onClose() : choose(null))}>
      <div className="stack-lg">
        <p className="muted small">
          Assim o Racha mostra quanto <b>você</b> deve ou tem a receber. Fica salvo só neste aparelho.
        </p>
        <div className="person-pick" role="radiogroup" aria-label="Pessoas da viagem">
          {trip.participants.map((p, index) => (
            <button key={p.id} type="button" role="radio" aria-checked={me === p.id} onClick={() => choose(p.id)}>
              <Avatar name={p.name} index={index} size="sm" />
              <span className="truncate">{p.name}</span>
            </button>
          ))}
        </div>

        {adding ? (
          <form className="join-form" onSubmit={addMe}>
            <input
              className="input"
              placeholder="Seu nome"
              aria-label="Seu nome"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
              Entrar
            </button>
          </form>
        ) : (
          <button type="button" className="btn btn-outline" onClick={() => setAdding(true)}>
            <UserPlus size={18} /> Não estou na lista
          </button>
        )}

        <button type="button" className="btn btn-ghost" onClick={() => choose(null)}>
          <Eye size={18} /> Só estou olhando
        </button>
      </div>
    </Sheet>
  );
}
