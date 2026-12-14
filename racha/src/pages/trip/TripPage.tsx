import { ArrowLeft, Receipt, Scale, Settings2, Share2, Users } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { EmptyState, OfflineBanner, Spinner, DataError } from '../../components/Feedback';
import { useToast } from '../../components/Toasts';
import { useExpenses, useMe, useTrip, useUser } from '../../data/hooks';
import type { Expense, Participant, Trip } from '../../data/model';
import { tripGradient } from '../../lib/catalog';
import { formatMoney } from '../../lib/money';
import { shareOrCopy } from '../../lib/share';
import { computeSummaries, settle, type Transfer } from '../../lib/split';
import { BASE, linkHandler, tripUrl } from '../../router';
import { BalancesTab } from './BalancesTab';
import { ExpenseSheet } from './ExpenseSheet';
import { ExpensesTab } from './ExpensesTab';
import { GroupTab } from './GroupTab';
import { IdentitySheet } from './IdentitySheet';
import { ParticipantSheet } from './ParticipantSheet';
import { PixSheet } from './PixSheet';
import { TripSettingsSheet } from './TripSettingsSheet';

export function TripPage({ tripId }: { tripId: string }) {
  const user = useUser();
  const state = useTrip(tripId, user.uid);
  const { expenses, error } = useExpenses(tripId, state.status === 'ready');

  switch (state.status) {
    case 'loading':
      return <Spinner label="Abrindo a viagem…" />;
    case 'joining':
      return <Spinner label="Entrando na viagem…" />;
    case 'missing':
      return (
        <main className="center-screen">
          <EmptyState emoji="🧭" title="Viagem não encontrada">
            <p>O link pode estar incompleto ou a viagem foi apagada.</p>
            <p style={{ marginTop: 16 }}>
              <a className="btn btn-primary" href={BASE} onClick={linkHandler(BASE)}>
                Ir para o início
              </a>
            </p>
          </EmptyState>
        </main>
      );
    case 'error':
      return (
        <main className="page">
          <DataError error={state.error} />
        </main>
      );
    case 'ready':
      return <TripView trip={state.trip} expenses={expenses} expensesError={error} />;
  }
}

type Tab = 'expenses' | 'balances' | 'group';

export type SheetState =
  | { type: 'expense'; expense?: Expense }
  | { type: 'participant'; participant?: Participant }
  | { type: 'identity' }
  | { type: 'pix'; transfer: Transfer }
  | { type: 'settings' }
  | null;

export interface TripContext {
  trip: Trip;
  expenses: Expense[];
  me: string | null;
  people: Map<string, Participant & { index: number }>;
  open: (sheet: SheetState) => void;
}

/** Nome e posição (para a cor) de uma pessoa, mesmo que já tenha sido removida. */
export function personInfo(ctx: Pick<TripContext, 'people'>, id: string) {
  const p = ctx.people.get(id);
  return p ? { name: p.name, index: p.index } : { name: 'Pessoa removida', index: -1 };
}

function TripView({ trip, expenses, expensesError }: { trip: Trip; expenses: Expense[] | null; expensesError: unknown }) {
  const toast = useToast();
  const participantIds = useMemo(() => trip.participants.map((p) => p.id), [trip.participants]);
  const { me, asked, setMe } = useMe(trip.id, participantIds);
  const [tab, setTab] = useState<Tab>('expenses');
  const [sheet, setSheet] = useState<SheetState>(() => (asked ? null : { type: 'identity' }));

  const people = useMemo(
    () => new Map(trip.participants.map((p, index) => [p.id, { ...p, index }])),
    [trip.participants],
  );
  const list = useMemo(() => expenses ?? [], [expenses]);
  const summaries = useMemo(() => computeSummaries(participantIds, list), [participantIds, list]);
  const transfers = useMemo(
    () => settle(Object.fromEntries(Object.entries(summaries).map(([id, s]) => [id, s.balance]))),
    [summaries],
  );
  const total = useMemo(() => list.reduce((sum, e) => (e.kind === 'expense' ? sum + e.amount : sum), 0), [list]);

  const ctx: TripContext = { trip, expenses: list, me, people, open: setSheet };
  const mine = me ? summaries[me] : undefined;
  const meName = me ? people.get(me)?.name : undefined;

  const invite = async () => {
    const result = await shareOrCopy({
      title: `Racha — ${trip.name}`,
      text: `Bora dividir as contas da viagem "${trip.name}" no Racha:`,
      url: tripUrl(trip.id),
    });
    if (result === 'copied') toast.show('Link da viagem copiado. É só colar no grupo!');
  };

  return (
    <div className="page">
      <header className="topbar">
        <a className="icon-btn" href={BASE} onClick={linkHandler(BASE)} aria-label="Voltar para suas viagens">
          <ArrowLeft size={22} />
        </a>
        <div className="topbar-title truncate">{trip.name}</div>
        <button type="button" className="icon-btn" onClick={invite} aria-label="Convidar pessoas">
          <Share2 size={20} />
        </button>
        <button type="button" className="icon-btn" onClick={() => setSheet({ type: 'settings' })} aria-label="Editar viagem">
          <Settings2 size={20} />
        </button>
      </header>

      <main>
        <section className="trip-hero" style={{ background: tripGradient(trip.emoji) }} aria-label="Resumo da viagem">
          <div className="trip-hero-emoji" aria-hidden="true">
            {trip.emoji}
          </div>
          <div className="trip-hero-label">Total gasto</div>
          <div className="trip-hero-total tnum">{formatMoney(total, trip.currency)}</div>
          <div className="trip-hero-me">
            {mine && meName ? (
              <span>
                <b>{meName}</b>,{' '}
                {mine.balance > 0
                  ? `você tem ${formatMoney(mine.balance, trip.currency)} a receber`
                  : mine.balance < 0
                    ? `você deve ${formatMoney(-mine.balance, trip.currency)}`
                    : 'você está quite ✨'}
              </span>
            ) : (
              <span>Quem é você nesta viagem?</span>
            )}
            <button type="button" onClick={() => setSheet({ type: 'identity' })}>
              {me ? 'Trocar' : 'Escolher'}
            </button>
          </div>
        </section>

        <OfflineBanner />
        {expensesError ? <DataError error={expensesError} /> : null}

        <div className="tabs" role="tablist" aria-label="Seções da viagem">
          <TabButton id="expenses" current={tab} onSelect={setTab} icon={<Receipt size={17} />} label="Gastos" />
          <TabButton id="balances" current={tab} onSelect={setTab} icon={<Scale size={17} />} label="Saldos" />
          <TabButton id="group" current={tab} onSelect={setTab} icon={<Users size={17} />} label="Grupo" />
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {expenses === null && !expensesError ? (
            <div className="stack" style={{ marginTop: 16 }} aria-busy="true">
              <div className="skeleton" />
              <div className="skeleton" />
              <div className="skeleton" />
            </div>
          ) : tab === 'expenses' ? (
            <ExpensesTab ctx={ctx} />
          ) : tab === 'balances' ? (
            <BalancesTab ctx={ctx} summaries={summaries} transfers={transfers} total={total} />
          ) : (
            <GroupTab ctx={ctx} onInvite={invite} />
          )}
        </div>
      </main>

      <button type="button" className="fab" onClick={() => setSheet({ type: 'expense' })}>
        <Receipt size={22} /> Novo gasto
      </button>

      {sheet?.type === 'expense' && <ExpenseSheet ctx={ctx} expense={sheet.expense} onClose={() => setSheet(null)} />}
      {sheet?.type === 'participant' && (
        <ParticipantSheet ctx={ctx} participant={sheet.participant} onClose={() => setSheet(null)} setMe={setMe} />
      )}
      {sheet?.type === 'identity' && <IdentitySheet ctx={ctx} setMe={setMe} onClose={() => setSheet(null)} />}
      {sheet?.type === 'pix' && <PixSheet ctx={ctx} transfer={sheet.transfer} onClose={() => setSheet(null)} />}
      {sheet?.type === 'settings' && <TripSettingsSheet ctx={ctx} onClose={() => setSheet(null)} />}
    </div>
  );
}

function TabButton({
  id,
  current,
  onSelect,
  icon,
  label,
}: {
  id: Tab;
  current: Tab;
  onSelect: (tab: Tab) => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={current === id}
      aria-controls={`panel-${id}`}
      onClick={() => onSelect(id)}
    >
      {icon}
      {label}
    </button>
  );
}
