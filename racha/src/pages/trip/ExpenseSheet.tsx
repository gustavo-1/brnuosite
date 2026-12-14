import { Minus, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Avatar } from '../../components/Avatar';
import { MoneyInput } from '../../components/MoneyInput';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toasts';
import { deleteExpense, saveExpense } from '../../data/api';
import { useUser } from '../../data/hooks';
import type { Expense, ExpenseDraft } from '../../data/model';
import { CATEGORIES } from '../../lib/catalog';
import { todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { allocate, expenseShares, type ExpenseKind, type SplitMode } from '../../lib/split';
import { personInfo, type TripContext } from './TripPage';

interface ExpenseSheetProps {
  ctx: TripContext;
  expense?: Expense;
  onClose: () => void;
}

const MODES: { mode: SplitMode; label: string }[] = [
  { mode: 'equal', label: 'Igual' },
  { mode: 'exact', label: 'Valores' },
  { mode: 'shares', label: 'Partes' },
];

export function ExpenseSheet({ ctx, expense, onClose }: ExpenseSheetProps) {
  const { trip, me } = ctx;
  const user = useUser();
  const toast = useToast();
  const people = trip.participants;
  const ids = useMemo(() => people.map((p) => p.id), [people]);
  const money = (v: number) => formatMoney(v, trip.currency);
  const editing = !!expense;

  const [kind, setKind] = useState<ExpenseKind>(expense?.kind ?? 'expense');
  const [amount, setAmount] = useState(expense?.amount ?? 0);
  const [description, setDescription] = useState(expense?.description ?? '');
  const [category, setCategory] = useState(expense && expense.kind === 'expense' ? expense.category : 'food');
  const [paidBy, setPaidBy] = useState(expense?.paidBy ?? me ?? ids[0] ?? '');
  const [date, setDate] = useState(expense?.date ?? todayISO());
  const [mode, setMode] = useState<SplitMode>(expense?.kind === 'expense' ? expense.splitMode : 'equal');
  const [included, setIncluded] = useState<Set<string>>(() =>
    expense?.kind === 'expense' && expense.splitMode === 'equal'
      ? new Set(Object.keys(expense.split).filter((id) => ids.includes(id)))
      : new Set(ids),
  );
  const [exact, setExact] = useState<Record<string, number>>(() =>
    expense?.kind === 'expense' && expense.splitMode === 'exact' ? { ...expense.split } : {},
  );
  const [shares, setShares] = useState<Record<string, number>>(() =>
    expense?.kind === 'expense' && expense.splitMode === 'shares'
      ? { ...expense.split }
      : Object.fromEntries(ids.map((id) => [id, 1])),
  );
  const [receiver, setReceiver] = useState(() =>
    expense?.kind === 'transfer' ? (Object.keys(expense.split)[0] ?? '') : (ids.find((id) => id !== paidBy) ?? ''),
  );
  const [submitted, setSubmitted] = useState(false);

  /** Divisão no formato que vai para o banco. */
  const split = useMemo((): Record<string, number> => {
    if (kind === 'transfer') return receiver ? { [receiver]: amount } : {};
    const source = mode === 'equal' ? Object.fromEntries([...included].map((id) => [id, 1])) : mode === 'exact' ? exact : shares;
    return Object.fromEntries(Object.entries(source).filter(([id, v]) => ids.includes(id) && v > 0));
  }, [kind, receiver, amount, mode, included, exact, shares, ids]);

  const exactSum = Object.entries(exact).reduce((sum, [id, v]) => (ids.includes(id) ? sum + v : sum), 0);
  const preview = useMemo(
    () => (amount > 0 && Object.keys(split).length > 0 ? expenseShares({ amount, splitMode: mode, split }) : {}),
    [amount, mode, split],
  );

  let error: string | null = null;
  if (amount <= 0) error = 'Digite o valor.';
  else if (!ids.includes(paidBy)) error = 'Escolha quem pagou.';
  else if (kind === 'transfer' && !ids.includes(receiver)) error = 'Escolha quem recebeu.';
  else if (kind === 'transfer' && receiver === paidBy) error = 'Quem pagou e quem recebeu precisam ser pessoas diferentes.';
  else if (kind === 'expense' && Object.keys(split).length === 0) error = 'Escolha quem participou do gasto.';
  else if (kind === 'expense' && mode === 'exact' && exactSum !== amount) {
    error = exactSum < amount ? `Faltam ${money(amount - exactSum)} para fechar o total.` : `Os valores passam ${money(exactSum - amount)} do total.`;
  }

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (error) return;
    const draft: ExpenseDraft = {
      kind,
      description: description.trim().slice(0, 80),
      amount,
      paidBy,
      splitMode: kind === 'transfer' ? 'exact' : mode,
      split,
      category: kind === 'transfer' ? 'transfer' : category,
      date,
    };
    const { done } = saveExpense(trip.id, user.uid, draft, expense?.id);
    toast.track(done, 'Não foi possível salvar o gasto');
    if (!editing) toast.show(kind === 'transfer' ? 'Acerto anotado' : 'Gasto anotado');
    onClose();
  };

  const remove = () => {
    if (!expense) return;
    toast.track(deleteExpense(trip.id, expense.id), 'Não foi possível excluir');
    const original: ExpenseDraft = {
      kind: expense.kind,
      description: expense.description,
      amount: expense.amount,
      paidBy: expense.paidBy,
      splitMode: expense.splitMode,
      split: expense.split,
      category: expense.category,
      date: expense.date,
    };
    toast.show('Gasto excluído', {
      action: {
        label: 'Desfazer',
        onClick: () => toast.track(saveExpense(trip.id, user.uid, original).done, 'Não foi possível restaurar'),
      },
    });
    onClose();
  };

  const fillRemaining = () => {
    const missing = amount - exactSum;
    if (missing <= 0) return;
    const empty = ids.filter((id) => !(exact[id] ?? 0));
    const targets = empty.length > 0 ? empty : ids;
    const extra = allocate(missing, Object.fromEntries(targets.map((id) => [id, 1])));
    setExact((current) => {
      const next = { ...current };
      for (const [id, v] of Object.entries(extra)) next[id] = (next[id] ?? 0) + v;
      return next;
    });
  };

  const showError = submitted && error;

  return (
    <Sheet
      title={editing ? (kind === 'transfer' ? 'Editar acerto' : 'Editar gasto') : kind === 'transfer' ? 'Novo acerto' : 'Novo gasto'}
      onClose={onClose}
      headerAction={
        editing ? (
          <button type="button" className="icon-btn" onClick={remove} aria-label="Excluir" style={{ color: 'var(--neg)' }}>
            <Trash2 size={20} />
          </button>
        ) : undefined
      }
      footer={
        <button type="submit" form="expense-form" className="btn btn-primary btn-lg">
          {editing ? 'Salvar alterações' : 'Salvar'}
        </button>
      }
    >
      <form id="expense-form" className="stack-lg" onSubmit={submit} noValidate>
        <div className="segmented" role="radiogroup" aria-label="Tipo">
          <button type="button" role="radio" aria-checked={kind === 'expense'} onClick={() => setKind('expense')}>
            Gasto
          </button>
          <button type="button" role="radio" aria-checked={kind === 'transfer'} onClick={() => setKind('transfer')}>
            Acerto entre pessoas
          </button>
        </div>

        <div>
          <MoneyInput
            label="Valor"
            value={amount}
            currency={trip.currency}
            onChange={setAmount}
            invalid={submitted && amount <= 0}
            autoFocus={!editing}
          />
          {kind === 'transfer' && (
            <p className="hint" style={{ textAlign: 'center' }}>
              Use para registrar quando alguém devolve dinheiro (Pix, dinheiro vivo…).
            </p>
          )}
        </div>

        <label className="field">
          <span>Descrição {kind === 'transfer' && <span className="faint">(opcional)</span>}</span>
          <input
            className="input"
            placeholder={kind === 'transfer' ? 'Ex.: Pix da pousada' : 'Ex.: Jantar no quiosque'}
            maxLength={80}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            enterKeyHint="done"
          />
        </label>

        {kind === 'expense' && (
          <div className="field">
            <span className="field-label" id="category-label">
              Categoria
            </span>
            <div className="chips chips-scroll" role="radiogroup" aria-labelledby="category-label">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className="chip"
                  role="radio"
                  aria-checked={category === c.key}
                  onClick={() => setCategory(c.key)}
                >
                  <span aria-hidden="true">{c.emoji}</span> {c.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <PersonPicker
          ctx={ctx}
          label="Quem pagou"
          value={paidBy}
          onChange={(id) => {
            setPaidBy(id);
            if (kind === 'transfer' && id === receiver) setReceiver(ids.find((other) => other !== id) ?? '');
          }}
        />

        {kind === 'transfer' && (
          <PersonPicker ctx={ctx} label="Quem recebeu" value={receiver} onChange={setReceiver} exclude={paidBy} />
        )}

        <label className="field">
          <span>Data</span>
          <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} required />
        </label>

        {kind === 'expense' && (
          <div className="field">
            <div className="row-between split-header">
              <span className="field-label">Dividido entre</span>
              <div className="segmented" role="radiogroup" aria-label="Forma de dividir">
                {MODES.map((m) => (
                  <button key={m.mode} type="button" role="radio" aria-checked={mode === m.mode} onClick={() => setMode(m.mode)}>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="split-list">
              {people.map((p, index) => (
                <div key={p.id} className="split-row">
                  {mode === 'equal' ? (
                    <label className="split-person">
                      <input
                        type="checkbox"
                        checked={included.has(p.id)}
                        onChange={(e) =>
                          setIncluded((current) => {
                            const next = new Set(current);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          })
                        }
                      />
                      <Avatar name={p.name} index={index} size="sm" />
                      <span className="truncate">
                        {p.name} {p.id === me && <span className="faint">(você)</span>}
                      </span>
                    </label>
                  ) : (
                    <span className="split-person">
                      <Avatar name={p.name} index={index} size="sm" />
                      <span className="truncate">
                        {p.name} {p.id === me && <span className="faint">(você)</span>}
                      </span>
                    </span>
                  )}

                  {mode === 'exact' ? (
                    <div className="split-controls">
                      <MoneyInput
                        size="sm"
                        label={`Valor de ${p.name}`}
                        value={exact[p.id] ?? 0}
                        currency={trip.currency}
                        onChange={(v) => setExact((current) => ({ ...current, [p.id]: v }))}
                      />
                    </div>
                  ) : (
                    <div className="split-controls">
                      {mode === 'shares' && (
                        <div className="stepper">
                          <button
                            type="button"
                            aria-label={`Menos uma parte para ${p.name}`}
                            onClick={() => setShares((s) => ({ ...s, [p.id]: Math.max(0, (s[p.id] ?? 0) - 1) }))}
                          >
                            <Minus size={16} />
                          </button>
                          <output aria-label={`Partes de ${p.name}`}>{shares[p.id] ?? 0}</output>
                          <button
                            type="button"
                            aria-label={`Mais uma parte para ${p.name}`}
                            onClick={() => setShares((s) => ({ ...s, [p.id]: Math.min(99, (s[p.id] ?? 0) + 1) }))}
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      )}
                      <span className="split-preview tnum small muted">
                        {preview[p.id] ? money(preview[p.id]!) : '—'}
                      </span>
                    </div>
                  )}
                </div>
              ))}
              {mode === 'exact' && (
                <div className="split-summary">
                  <span className={exactSum === amount ? 'pos' : 'neg'}>
                    {exactSum === amount
                      ? 'Fechou certinho ✓'
                      : exactSum < amount
                        ? `Faltam ${money(amount - exactSum)}`
                        : `Passou ${money(exactSum - amount)}`}
                  </span>
                  {exactSum < amount && (
                    <button type="button" className="link-btn small" onClick={fillRemaining}>
                      Dividir o resto
                    </button>
                  )}
                </div>
              )}
              {mode === 'shares' && (
                <div className="split-summary">
                  <span>Ex.: casal = 2 partes, quem não bebe = 0</span>
                </div>
              )}
            </div>
            {mode === 'equal' && (
              <div className="row-between">
                <span className="hint">
                  {included.size > 0 ? `${money(Math.floor(amount / included.size))} para cada` : 'Ninguém marcado'}
                </span>
                <button
                  type="button"
                  className="link-btn small"
                  onClick={() => setIncluded(included.size === ids.length ? new Set() : new Set(ids))}
                >
                  {included.size === ids.length ? 'Desmarcar todos' : 'Marcar todos'}
                </button>
              </div>
            )}
          </div>
        )}

        {showError && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        {kind === 'transfer' && amount > 0 && ids.includes(receiver) && receiver !== paidBy && (
          <p className="hint">
            {personInfo(ctx, paidBy).name} pagou {money(amount)} para {personInfo(ctx, receiver).name}.
          </p>
        )}
      </form>
    </Sheet>
  );
}

function PersonPicker({
  ctx,
  label,
  value,
  onChange,
  exclude,
}: {
  ctx: TripContext;
  label: string;
  value: string;
  onChange: (id: string) => void;
  exclude?: string;
}) {
  const labelId = `picker-${label.replace(/\W+/g, '-')}`;
  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <div className="chips chips-scroll" role="radiogroup" aria-labelledby={labelId}>
        {ctx.trip.participants.map((p, index) =>
          p.id === exclude ? null : (
            <button
              key={p.id}
              type="button"
              className="chip"
              role="radio"
              aria-checked={value === p.id}
              onClick={() => onChange(p.id)}
            >
              <Avatar name={p.name} index={index} size="sm" />
              {p.name}
              {p.id === ctx.me && <span className="faint">(você)</span>}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
