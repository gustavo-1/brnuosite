import { LogOut, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toasts';
import { deleteTrip, leaveTrip, updateTripInfo } from '../../data/api';
import { useUser } from '../../data/hooks';
import { TRIP_EMOJIS } from '../../lib/catalog';
import { describeError } from '../../lib/errors';
import { CURRENCIES } from '../../lib/money';
import { BASE, navigate } from '../../router';
import type { TripContext } from './TripPage';

export function TripSettingsSheet({ ctx, onClose }: { ctx: TripContext; onClose: () => void }) {
  const { trip, expenses } = ctx;
  const user = useUser();
  const toast = useToast();
  const [name, setName] = useState(trip.name);
  const [emoji, setEmoji] = useState(trip.emoji);
  const [currency, setCurrency] = useState(trip.currency);
  const [busy, setBusy] = useState(false);

  const isOwner = trip.createdBy === user.uid;
  const isLastMember = trip.memberUids.length <= 1;
  const cleanName = name.trim().slice(0, 60);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!cleanName) return;
    toast.track(updateTripInfo(trip.id, { name: cleanName, emoji, currency }), 'Não foi possível salvar');
    onClose();
  };

  const leave = () => {
    if (!confirm(`Sair de "${trip.name}"? Ela some da sua lista, mas continua existindo para os outros. Dá para voltar pelo link.`)) return;
    navigate(BASE);
    toast.track(leaveTrip(trip.id, user.uid), 'Não foi possível sair da viagem');
  };

  const remove = async () => {
    const answer = prompt(
      `Isso apaga a viagem e os ${expenses.length} gastos para TODO MUNDO, e não dá para desfazer.\n\nDigite o nome da viagem para confirmar:`,
    );
    if (answer === null) return;
    if (answer.trim().toLowerCase() !== trip.name.trim().toLowerCase()) {
      toast.show('O nome não confere. Nada foi apagado.', { tone: 'error' });
      return;
    }
    setBusy(true);
    try {
      navigate(BASE);
      await deleteTrip(trip.id, expenses.map((e) => e.id));
      toast.show('Viagem apagada.');
    } catch (error) {
      toast.show(`Não foi possível apagar: ${describeError(error)}`, { tone: 'error' });
    }
  };

  return (
    <Sheet
      title="Editar viagem"
      onClose={onClose}
      footer={
        <button type="submit" form="trip-settings" className="btn btn-primary btn-lg" disabled={!cleanName}>
          Salvar
        </button>
      }
    >
      <form id="trip-settings" className="stack-lg" onSubmit={submit}>
        <label className="field">
          <span>Nome da viagem</span>
          <input className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="field">
          <span className="field-label" id="settings-emoji">
            Capa
          </span>
          <div className="emoji-grid" role="radiogroup" aria-labelledby="settings-emoji">
            {TRIP_EMOJIS.map((e) => (
              <button key={e} type="button" role="radio" aria-checked={emoji === e} aria-label={e} onClick={() => setEmoji(e)}>
                {e}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span>Moeda</span>
          <select className="select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
          {currency !== trip.currency && expenses.length > 0 && (
            <span className="hint">Atenção: trocar a moeda só muda o símbolo, não converte os valores já anotados.</span>
          )}
        </label>
      </form>

      <div className="section-title">
        <h2>Zona de perigo</h2>
      </div>
      <div className="stack">
        {!isLastMember && (
          <button type="button" className="btn btn-outline" onClick={leave} disabled={busy}>
            <LogOut size={18} /> Sair da viagem
          </button>
        )}
        {isOwner && (
          <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>
            <Trash2 size={18} /> Apagar viagem para todos
          </button>
        )}
        {!isOwner && isLastMember && <p className="hint">Você é o único com acesso a esta viagem.</p>}
      </div>
    </Sheet>
  );
}
