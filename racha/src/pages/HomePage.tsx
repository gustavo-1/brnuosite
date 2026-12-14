import { ChevronRight, Link2, Plus, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { DataError, OfflineBanner } from '../components/Feedback';
import { useMyTrips, useUser } from '../data/hooks';
import type { Participant, Trip } from '../data/model';
import { tripGradient } from '../lib/catalog';
import { formatRelative } from '../lib/dates';
import { BASE, linkHandler, navigate, tripIdFromInput, tripPath } from '../router';
import { AccountSheet } from './AccountSheet';
import { NewTripSheet } from './NewTripSheet';

const listFormat = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' });

export function peopleSummary(people: Participant[], max = 3): string {
  if (people.length === 0) return 'Ninguém ainda';
  const names = people.map((p) => p.name);
  if (names.length <= max) return listFormat.format(names);
  return `${names.slice(0, max).join(', ')} e mais ${names.length - max}`;
}

export function HomePage() {
  const user = useUser();
  const { trips, error } = useMyTrips(user.uid);
  const [creating, setCreating] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const hasTrips = !!trips && trips.length > 0;

  return (
    <div className="page">
      <header className="topbar">
        <a className="brand" href={BASE} onClick={linkHandler(BASE)}>
          <img src={`${BASE}favicon.svg`} alt="" width={30} height={30} />
          racha
        </a>
        <span style={{ flex: 1 }} />
        <button type="button" className="icon-btn" onClick={() => setAccountOpen(true)} aria-label="Sua conta">
          {user.isAnonymous ? (
            <UserRound size={22} />
          ) : user.photoURL ? (
            <img src={user.photoURL} alt="" width={32} height={32} style={{ borderRadius: '50%' }} referrerPolicy="no-referrer" />
          ) : (
            <Avatar name={user.displayName ?? user.email ?? '?'} index={0} size="sm" />
          )}
        </button>
      </header>

      <main>
        <OfflineBanner />

        {hasTrips ? (
          <div className="section-title" style={{ marginTop: 12 }}>
            <h1 style={{ fontSize: '1.7rem' }}>Suas viagens</h1>
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Plus size={18} /> Nova
            </button>
          </div>
        ) : (
          <section className="hero">
            <div className="hero-coins" aria-hidden="true">
              🪙
            </div>
            <h1>
              Quem pagou o quê?
              <br />O Racha faz a conta.
            </h1>
            <p>
              Anote os gastos da viagem com a galera e, no fim, veja exatamente quem deve quanto para quem — com o
              mínimo de Pix possível.
            </p>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setCreating(true)}>
              <Plus size={20} /> Nova viagem
            </button>
          </section>
        )}

        {error ? (
          <DataError error={error} />
        ) : trips === null ? (
          <div className="stack" style={{ marginTop: 16 }} aria-busy="true" aria-label="Carregando viagens">
            <div className="skeleton" />
            <div className="skeleton" />
          </div>
        ) : hasTrips ? (
          <ul className="list">
            {trips.map((trip) => (
              <li key={trip.id}>
                <TripRow trip={trip} />
              </li>
            ))}
          </ul>
        ) : (
          <HowItWorks />
        )}

        <div className="section-title">
          <h2>Recebeu um link?</h2>
        </div>
        <JoinForm />

        <footer className="footer">
          Os dados ficam salvos no Firebase e o app funciona até sem internet.
          <br />
          {user.isAnonymous && (
            <button type="button" className="link-btn small" onClick={() => setAccountOpen(true)}>
              Entre com Google para ver suas viagens em outros aparelhos
            </button>
          )}
        </footer>
      </main>

      {creating && <NewTripSheet onClose={() => setCreating(false)} />}
      {accountOpen && <AccountSheet onClose={() => setAccountOpen(false)} />}
    </div>
  );
}

function TripRow({ trip }: { trip: Trip }) {
  const path = tripPath(trip.id);
  return (
    <a className="list-row" href={path} onClick={linkHandler(path)}>
      <span className="trip-card-emoji" style={{ background: tripGradient(trip.emoji) }} aria-hidden="true">
        {trip.emoji}
      </span>
      <div className="list-row-main">
        <div className="list-row-title truncate">{trip.name}</div>
        <div className="small muted truncate">{peopleSummary(trip.participants)}</div>
      </div>
      {trip.updatedAt && <span className="tiny faint">{formatRelative(trip.updatedAt)}</span>}
      <ChevronRight size={18} className="faint" aria-hidden="true" />
    </a>
  );
}

function HowItWorks() {
  const steps = [
    ['🧳', 'Crie a viagem', 'e mande o link no grupo. Ninguém precisa criar conta.'],
    ['🧾', 'Anote os gastos', 'quem pagou, quanto e quem participou — igual, por valor ou por partes.'],
    ['🤝', 'Acerte as contas', 'o Racha calcula o menor número de transferências (com Pix copia e cola).'],
  ];
  return (
    <ol className="list" style={{ marginTop: 16 }}>
      {steps.map(([emoji, title, text]) => (
        <li key={title} className="list-row">
          <span className="bubble" aria-hidden="true">
            {emoji}
          </span>
          <div className="list-row-main">
            <div className="list-row-title">{title}</div>
            <div className="small muted">{text}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function JoinForm() {
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const tripId = tripIdFromInput(value);
    if (!tripId) {
      setInvalid(true);
      return;
    }
    navigate(tripPath(tripId));
  };

  return (
    <form className="stack" onSubmit={submit}>
      <div className="join-form">
        <input
          className="input"
          placeholder="Cole aqui o link da viagem"
          aria-label="Link da viagem"
          aria-invalid={invalid || undefined}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
        />
        <button type="submit" className="btn btn-outline" disabled={!value.trim()}>
          <Link2 size={18} /> Abrir
        </button>
      </div>
      {invalid && <span className="error-text">Esse link não parece ser de uma viagem do Racha.</span>}
    </form>
  );
}
