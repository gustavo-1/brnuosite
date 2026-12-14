import { Plus, X } from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toasts';
import { createTrip } from '../data/api';
import { rememberMe, useUser } from '../data/hooks';
import { TRIP_EMOJIS } from '../lib/catalog';
import { CURRENCIES } from '../lib/money';
import { storage } from '../lib/storage';
import { navigate, tripPath } from '../router';

const MY_NAME_KEY = 'racha:my-name';

/** "Ana, Bia; Caio" → ["Ana", "Bia", "Caio"] */
function parseNames(text: string): string[] {
  return text
    .split(/[,;\n]/)
    .map((n) => n.trim().slice(0, 40))
    .filter(Boolean);
}

export function NewTripSheet({ onClose }: { onClose: () => void }) {
  const user = useUser();
  const toast = useToast();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState<string>(TRIP_EMOJIS[0]);
  const [currency, setCurrency] = useState('BRL');
  const [myName, setMyName] = useState(() => storage.get(MY_NAME_KEY) ?? user.displayName?.split(' ')[0] ?? '');
  const [friends, setFriends] = useState<string[]>([]);
  const [friendInput, setFriendInput] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const addFriends = (text: string) => {
    const names = parseNames(text);
    if (names.length === 0) return;
    setFriends((list) => {
      const seen = new Set([myName.trim().toLowerCase(), ...list.map((n) => n.toLowerCase())]);
      const fresh = names.filter((n) => !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
      return [...list, ...fresh].slice(0, 49);
    });
    setFriendInput('');
  };

  const onFriendKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addFriends(friendInput);
    }
  };

  const tripName = name.trim();
  const me = myName.trim();
  const valid = tripName.length > 0 && me.length > 0;

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (!valid) return;
    // Nomes digitados sem apertar Enter também entram.
    const people = [me, ...friends, ...parseNames(friendInput)];
    const unique = people
      .filter((n, i) => people.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i)
      .slice(0, 50);
    storage.set(MY_NAME_KEY, me);

    const { tripId, myParticipantId, done } = createTrip(user.uid, { name: tripName, emoji, currency, people: unique });
    toast.track(done, 'Não foi possível criar a viagem');
    rememberMe(tripId, myParticipantId);
    onClose();
    navigate(tripPath(tripId));
  };

  return (
    <Sheet
      title="Nova viagem"
      onClose={onClose}
      footer={
        <button type="submit" form="new-trip" className="btn btn-primary btn-lg">
          Criar viagem
        </button>
      }
    >
      <form id="new-trip" className="stack-lg" onSubmit={submit}>
        <label className="field">
          <span>Nome da viagem</span>
          <input
            className="input"
            placeholder="Ex.: Ubatuba com a galera"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={(submitted && !tripName) || undefined}
            data-autofocus
            enterKeyHint="next"
          />
          {submitted && !tripName && <span className="error-text">Dê um nome para a viagem.</span>}
        </label>

        <div className="field">
          <span className="field-label" id="emoji-label">
            Capa
          </span>
          <div className="emoji-grid" role="radiogroup" aria-labelledby="emoji-label">
            {TRIP_EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                role="radio"
                aria-checked={emoji === e}
                aria-label={e}
                onClick={() => setEmoji(e)}
              >
                {e}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span>Seu nome</span>
          <input
            className="input"
            placeholder="Como a galera te chama"
            maxLength={40}
            value={myName}
            onChange={(e) => setMyName(e.target.value)}
            aria-invalid={(submitted && !me) || undefined}
            autoComplete="given-name"
          />
          {submitted && !me && <span className="error-text">Diga seu nome para sabermos quem é você.</span>}
        </label>

        <div className="field">
          <label className="field-label" htmlFor="friend-input">
            Quem mais vai? <span className="faint">(dá para adicionar depois)</span>
          </label>
          <div className="join-form">
            <input
              id="friend-input"
              className="input"
              placeholder="Nome e Enter (ou vários separados por vírgula)"
              value={friendInput}
              maxLength={200}
              onChange={(e) => setFriendInput(e.target.value)}
              onKeyDown={onFriendKey}
              enterKeyHint="enter"
            />
            <button
              type="button"
              className="icon-btn"
              style={{ background: 'var(--surface-2)' }}
              onClick={() => addFriends(friendInput)}
              aria-label="Adicionar pessoa"
            >
              <Plus size={20} />
            </button>
          </div>
          {friends.length > 0 && (
            <div className="chips" style={{ marginTop: 4 }}>
              {friends.map((friend) => (
                <span key={friend} className="chip">
                  {friend}
                  <button
                    type="button"
                    className="chip-remove"
                    aria-label={`Remover ${friend}`}
                    onClick={() => setFriends((list) => list.filter((n) => n !== friend))}
                  >
                    <X size={16} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <span className="hint">Não precisa que todos tenham o app: cada pessoa é só um nome na conta.</span>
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
        </label>
      </form>
    </Sheet>
  );
}
