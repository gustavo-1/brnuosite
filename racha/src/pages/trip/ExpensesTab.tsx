import { CloudUpload, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '../../components/Feedback';
import type { Expense } from '../../data/model';
import { categoryOf } from '../../lib/catalog';
import { formatDay } from '../../lib/dates';
import { formatAmount, formatMoney } from '../../lib/money';
import { expenseShares } from '../../lib/split';
import { personInfo, type TripContext } from './TripPage';

/** Título exibido de um gasto. */
export function expenseTitle(expense: Expense): string {
  if (expense.description) return expense.description;
  return expense.kind === 'transfer' ? 'Acerto' : categoryOf(expense.category).label;
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function ExpensesTab({ ctx }: { ctx: TripContext }) {
  const { trip, expenses, people } = ctx;
  const [search, setSearch] = useState('');

  const groups = useMemo(() => {
    const term = normalize(search.trim());
    const filtered = term
      ? expenses.filter((e) =>
          normalize(
            `${expenseTitle(e)} ${categoryOf(e.category).label} ${personInfo({ people }, e.paidBy).name} ${formatAmount(e.amount, trip.currency)}`,
          ).includes(term),
        )
      : expenses;
    const sorted = [...filtered].sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.createdAt?.getTime() ?? Infinity) - (a.createdAt?.getTime() ?? Infinity),
    );
    const byDay = new Map<string, Expense[]>();
    for (const e of sorted) {
      const day = byDay.get(e.date);
      if (day) day.push(e);
      else byDay.set(e.date, [e]);
    }
    return [...byDay.entries()];
  }, [expenses, search, people, trip.currency]);

  if (expenses.length === 0) {
    return (
      <EmptyState emoji="🧾" title="Nenhum gasto ainda">
        {trip.participants.length < 2 ? (
          <>Comece adicionando a galera na aba <b>Grupo</b> e depois toque em <b>Novo gasto</b>.</>
        ) : (
          <>Toque em <b>Novo gasto</b> para anotar o primeiro. Mercado, gasolina, pousada…</>
        )}
      </EmptyState>
    );
  }

  return (
    <>
      {expenses.length > 6 && (
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <span className="visually-hidden">Buscar gastos</span>
          <input
            className="input"
            type="search"
            placeholder="Buscar gasto, pessoa ou valor"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      )}

      {groups.length === 0 && <EmptyState emoji="🔎" title="Nada encontrado" />}

      {groups.map(([date, items]) => {
        const dayTotal = items.reduce((sum, e) => (e.kind === 'expense' ? sum + e.amount : sum), 0);
        return (
          <section key={date} aria-label={formatDay(date)}>
            <div className="day-header">
              <span>{formatDay(date)}</span>
              {dayTotal > 0 && <span className="tnum">{formatMoney(dayTotal, trip.currency)}</span>}
            </div>
            <ul className="list">
              {items.map((expense) => (
                <li key={expense.id}>
                  <ExpenseRow ctx={ctx} expense={expense} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function ExpenseRow({ ctx, expense }: { ctx: TripContext; expense: Expense }) {
  const { trip, me } = ctx;
  const money = (v: number) => formatMoney(v, trip.currency);
  const payer = personInfo(ctx, expense.paidBy).name;
  const isTransfer = expense.kind === 'transfer';
  const category = categoryOf(isTransfer ? 'transfer' : expense.category);

  let subtitle: string;
  let effect: { label: string; value?: string; tone: 'pos' | 'neg' | 'faint' } | null = null;

  if (isTransfer) {
    const receiverId = Object.keys(expense.split)[0] ?? '';
    const receiver = personInfo(ctx, receiverId).name;
    subtitle = `${payer} pagou ${receiver}`;
    if (me === expense.paidBy) effect = { label: 'você pagou', value: money(expense.amount), tone: 'faint' };
    else if (me === receiverId) effect = { label: 'você recebeu', value: money(expense.amount), tone: 'faint' };
  } else {
    subtitle = `${payer} pagou ${money(expense.amount)}`;
    if (me) {
      const myShare = expenseShares(expense)[me] ?? 0;
      const lent = (me === expense.paidBy ? expense.amount : 0) - myShare;
      if (lent > 0) effect = { label: 'você emprestou', value: money(lent), tone: 'pos' };
      else if (lent < 0) effect = { label: 'você deve', value: money(-lent), tone: 'neg' };
      else if (myShare > 0) effect = { label: 'sua parte', value: money(myShare), tone: 'faint' };
      else effect = { label: 'não participou', tone: 'faint' };
    }
  }

  return (
    <button
      type="button"
      className={`list-row ${isTransfer ? 'expense-transfer' : ''}`}
      onClick={() => ctx.open({ type: 'expense', expense })}
    >
      <span className="bubble" aria-hidden="true">
        {category.emoji}
      </span>
      <div className="list-row-main">
        <div className="list-row-title truncate">
          {expenseTitle(expense)}
          {expense.pending && (
            <span className="pending-dot" title="Aguardando sincronizar">
              <CloudUpload size={14} aria-label="Aguardando sincronizar" />
            </span>
          )}
        </div>
        <div className="small muted truncate">{subtitle}</div>
      </div>
      <div className="list-row-end">
        {effect ? (
          <>
            <div className={`tiny ${effect.tone}`}>{effect.label}</div>
            {effect.value && <div className={`tnum ${effect.tone}`} style={{ fontWeight: 700 }}>{effect.value}</div>}
          </>
        ) : (
          <div className="tnum" style={{ fontWeight: 700 }}>
            {money(expense.amount)}
          </div>
        )}
      </div>
    </button>
  );
}
