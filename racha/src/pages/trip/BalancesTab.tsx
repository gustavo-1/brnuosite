import { Check, Copy, Share2 } from 'lucide-react';
import { useMemo } from 'react';
import { Avatar } from '../../components/Avatar';
import { EmptyState } from '../../components/Feedback';
import { useToast } from '../../components/Toasts';
import { deleteExpense, saveExpense } from '../../data/api';
import { useUser } from '../../data/hooks';
import { CATEGORIES } from '../../lib/catalog';
import { todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { shareOrCopy } from '../../lib/share';
import type { PersonSummary, Transfer } from '../../lib/split';
import { tripUrl } from '../../router';
import { personInfo, type TripContext } from './TripPage';

interface BalancesTabProps {
  ctx: TripContext;
  summaries: Record<string, PersonSummary>;
  transfers: Transfer[];
  total: number;
}

export function BalancesTab({ ctx, summaries, transfers, total }: BalancesTabProps) {
  const { trip, expenses, me } = ctx;
  const toast = useToast();
  const user = useUser();
  const money = (v: number) => formatMoney(v, trip.currency);

  const rows = useMemo(
    () =>
      Object.entries(summaries)
        .filter(([id, s]) => ctx.people.has(id) || s.balance !== 0)
        .sort(([, a], [, b]) => b.balance - a.balance),
    [summaries, ctx.people],
  );
  const maxAbs = Math.max(1, ...rows.map(([, s]) => Math.abs(s.balance)));

  const byCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of expenses) {
      if (e.kind === 'expense') totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount);
    }
    return CATEGORIES.map((c) => ({ ...c, value: totals.get(c.key) ?? 0 }))
      .filter((c) => c.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [expenses]);

  const expenseCount = expenses.filter((e) => e.kind === 'expense').length;
  const mine = me ? summaries[me] : undefined;

  const markPaid = (transfer: Transfer) => {
    const { id, done } = saveExpense(trip.id, user.uid, {
      kind: 'transfer',
      description: '',
      amount: transfer.amount,
      paidBy: transfer.from,
      splitMode: 'exact',
      split: { [transfer.to]: transfer.amount },
      category: 'transfer',
      date: todayISO(),
    });
    toast.track(done, 'Não foi possível registrar o acerto');
    toast.show(`Acerto registrado: ${personInfo(ctx, transfer.from).name} → ${personInfo(ctx, transfer.to).name}`, {
      action: { label: 'Desfazer', onClick: () => toast.track(deleteExpense(trip.id, id), 'Não foi possível desfazer') },
    });
  };

  const shareSummary = async () => {
    const lines = [`💸 Acerto de contas — ${trip.name}`, `Total gasto: ${money(total)}`, ''];
    if (transfers.length === 0) lines.push('Tudo quite! Ninguém deve nada 🎉');
    for (const t of transfers) {
      lines.push(`• ${personInfo(ctx, t.from).name} paga ${money(t.amount)} para ${personInfo(ctx, t.to).name}`);
    }
    lines.push('', `Detalhes no Racha: ${tripUrl(trip.id)}`);
    const result = await shareOrCopy({ title: `Acerto — ${trip.name}`, text: lines.join('\n') });
    if (result === 'copied') toast.show('Resumo copiado. Cole no grupo!');
  };

  if (expenses.length === 0) {
    return (
      <EmptyState emoji="⚖️" title="Sem saldos ainda">
        Assim que alguém anotar um gasto, os saldos aparecem aqui.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="stats">
        <div className="stat">
          <div className="tiny muted">Total gasto</div>
          <div className="stat-value tnum">{money(total)}</div>
        </div>
        {mine ? (
          <div className="stat">
            <div className="tiny muted">Seu consumo</div>
            <div className="stat-value tnum">{money(mine.consumed)}</div>
          </div>
        ) : (
          <div className="stat">
            <div className="tiny muted">Gastos anotados</div>
            <div className="stat-value tnum">{expenseCount}</div>
          </div>
        )}
      </div>

      <div className="section-title">
        <h2>Como acertar</h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={shareSummary}>
          <Share2 size={16} /> Enviar resumo
        </button>
      </div>
      {transfers.length === 0 ? (
        <div className="card all-settled">
          <div className="all-settled-emoji" aria-hidden="true">
            🎉
          </div>
          <h3 style={{ margin: '6px 0 4px' }}>Tudo quite!</h3>
          <p className="small muted">Ninguém deve nada a ninguém.</p>
        </div>
      ) : (
        <>
          <ul className="list">
            {transfers.map((t) => {
              const from = personInfo(ctx, t.from);
              const to = personInfo(ctx, t.to);
              const recipient = ctx.people.get(t.to);
              return (
                <li key={`${t.from}-${t.to}`} className="transfer">
                  <div className="transfer-people">
                    <Avatar name={from.name} index={from.index} />
                    <div className="transfer-arrow" aria-hidden="true" />
                    <Avatar name={to.name} index={to.index} />
                  </div>
                  <div className="row-between transfer-line">
                    <div className="transfer-text">
                      <b>{from.name}</b> {t.from === me && <span className="badge badge-primary">você</span>} paga para{' '}
                      <b>{to.name}</b> {t.to === me && <span className="badge badge-primary">você</span>}
                    </div>
                    <div className="tnum" style={{ fontWeight: 800, fontSize: '1.15rem' }}>
                      {money(t.amount)}
                    </div>
                  </div>
                  <div className="transfer-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => markPaid(t)}>
                      <Check size={16} /> Marcar como pago
                    </button>
                    {recipient?.pix && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => ctx.open({ type: 'pix', transfer: t })}>
                        <Copy size={15} /> Pix de {to.name.split(' ')[0]}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="tiny faint" style={{ margin: '8px 6px 0' }}>
            Calculado para ter o menor número possível de transferências.
            {!transfers.some((t) => ctx.people.get(t.to)?.pix) &&
              ' Cadastre a chave Pix de cada um na aba Grupo para gerar o Pix copia e cola.'}
          </p>
        </>
      )}

      <div className="section-title">
        <h2>Saldo de cada um</h2>
      </div>
      <ul className="list">
        {rows.map(([id, s]) => {
          const person = personInfo(ctx, id);
          const width = `${(Math.abs(s.balance) / maxAbs) * 50}%`;
          return (
            <li key={id} className="balance-row">
              <Avatar name={person.name} index={person.index} />
              <div className="balance-name list-row-title truncate">
                {person.name} {id === me && <span className="badge badge-primary">você</span>}
              </div>
              <div className="balance-amount list-row-end">
                <div className={`tiny ${s.balance > 0 ? 'pos' : s.balance < 0 ? 'neg' : 'faint'}`}>
                  {s.balance > 0 ? 'a receber' : s.balance < 0 ? 'deve' : 'quite'}
                </div>
                <div className={`tnum ${s.balance > 0 ? 'pos' : s.balance < 0 ? 'neg' : 'faint'}`} style={{ fontWeight: 750 }}>
                  {money(Math.abs(s.balance))}
                </div>
              </div>
              <div className="balance-details">
                <div className="tiny muted">
                  pagou {money(s.paid)} · consumiu {money(s.consumed)}
                </div>
                <div className="balance-bar" aria-hidden="true">
                  {s.balance !== 0 && (
                    <span
                      style={
                        s.balance > 0
                          ? { left: '50%', width, background: 'var(--pos)' }
                          : { right: '50%', width, background: 'var(--neg)' }
                      }
                    />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {byCategory.length > 0 && (
        <>
          <div className="section-title">
            <h2>Para onde foi o dinheiro</h2>
          </div>
          <ul className="list">
            {byCategory.map((c) => (
              <li key={c.key} className="cat-row">
                <span aria-hidden="true" style={{ fontSize: '1.2rem' }}>
                  {c.emoji}
                </span>
                <div>
                  <div className="row-between small">
                    <span style={{ fontWeight: 650 }}>{c.label}</span>
                    <span className="faint tiny">{Math.round((c.value / total) * 100)}%</span>
                  </div>
                  <div className="meter" aria-hidden="true">
                    <span style={{ width: `${(c.value / total) * 100}%` }} />
                  </div>
                </div>
                <span className="tnum small" style={{ fontWeight: 650 }}>
                  {money(c.value)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
