/**
 * Regras de divisão e acerto de contas.
 *
 * Todos os valores são inteiros na menor unidade da moeda (centavos para BRL).
 * Trabalhar só com inteiros garante que a soma das partes é sempre igual ao
 * total e que todos os aparelhos chegam exatamente ao mesmo resultado.
 */

export type SplitMode = 'equal' | 'exact' | 'shares';
export type ExpenseKind = 'expense' | 'transfer';

export interface SplitInput {
  kind: ExpenseKind;
  amount: number;
  paidBy: string;
  splitMode: SplitMode;
  split: Record<string, number>;
}

export interface PersonSummary {
  /** Quanto a pessoa pagou em despesas. */
  paid: number;
  /** Quanto das despesas foi consumido pela pessoa. */
  consumed: number;
  /** Quanto a pessoa transferiu para outras (acertos). */
  sent: number;
  /** Quanto a pessoa recebeu de outras (acertos). */
  received: number;
  /** Positivo: tem a receber. Negativo: deve. */
  balance: number;
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Divide `amount` proporcionalmente aos pesos, sem perder nenhum centavo.
 * Os centavos que sobram do arredondamento vão para quem tem a maior parte
 * fracionária (desempate pelo id, para ser determinístico).
 */
export function allocate(amount: number, weights: Record<string, number>): Record<string, number> {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError(`Valor inválido: ${amount}`);
  }
  let entries = Object.entries(weights)
    .filter(([, w]) => Number.isFinite(w) && w > 0)
    .sort(([a], [b]) => byId(a, b));
  if (entries.length === 0) return {};

  // Pesos fracionários (ex.: 1.5 parte) viram inteiros para a conta ser exata.
  if (entries.some(([, w]) => !Number.isInteger(w))) {
    entries = entries.map(([id, w]) => [id, Math.round(w * 1000)]);
  }
  const total = entries.reduce((sum, [, w]) => sum + w, 0);

  const result: Record<string, number> = {};
  const remainders: { id: string; rest: number }[] = [];
  let distributed = 0;
  for (const [id, w] of entries) {
    const numerator = amount * w;
    const base = Math.floor(numerator / total);
    result[id] = base;
    distributed += base;
    remainders.push({ id, rest: numerator - base * total });
  }

  remainders.sort((a, b) => b.rest - a.rest || byId(a.id, b.id));
  let leftover = amount - distributed;
  for (let i = 0; leftover > 0; i = (i + 1) % remainders.length, leftover--) {
    const id = remainders[i]!.id;
    result[id] = result[id]! + 1;
  }
  return result;
}

/** Quanto cada pessoa consumiu de uma despesa (ou recebeu, num acerto). */
export function expenseShares(expense: Pick<SplitInput, 'amount' | 'splitMode' | 'split'>): Record<string, number> {
  const { amount, splitMode, split } = expense;
  switch (splitMode) {
    case 'equal': {
      const weights: Record<string, number> = {};
      for (const [id, v] of Object.entries(split)) if (v > 0) weights[id] = 1;
      return allocate(amount, weights);
    }
    case 'shares':
      return allocate(amount, split);
    case 'exact': {
      const values = Object.entries(split).filter(([, v]) => Number.isSafeInteger(v) && v > 0);
      const sum = values.reduce((s, [, v]) => s + v, 0);
      // Se os valores não fecham com o total (dado antigo ou corrompido),
      // usamos como proporção para os saldos continuarem somando zero.
      if (sum === amount) return Object.fromEntries(values);
      return allocate(amount, Object.fromEntries(values));
    }
  }
}

const emptySummary = (): PersonSummary => ({ paid: 0, consumed: 0, sent: 0, received: 0, balance: 0 });

/**
 * Consolida todas as despesas e acertos em um resumo por pessoa.
 * Pessoas que aparecem nas despesas mas não estão em `people` também entram,
 * para que o total continue fechando.
 */
export function computeSummaries(people: string[], expenses: SplitInput[]): Record<string, PersonSummary> {
  const summaries: Record<string, PersonSummary> = {};
  const get = (id: string) => (summaries[id] ??= emptySummary());
  for (const id of people) get(id);

  for (const expense of expenses) {
    const shares = expenseShares(expense);
    if (expense.kind === 'transfer') {
      get(expense.paidBy).sent += expense.amount;
      for (const [id, value] of Object.entries(shares)) get(id).received += value;
    } else {
      get(expense.paidBy).paid += expense.amount;
      for (const [id, value] of Object.entries(shares)) get(id).consumed += value;
    }
  }

  for (const s of Object.values(summaries)) {
    s.balance = s.paid + s.sent - s.consumed - s.received;
  }
  return summaries;
}

/** Até esse número de pessoas com saldo, calculamos o mínimo exato de transferências. */
const EXACT_LIMIT = 16;

/**
 * Sugere transferências que zeram todos os saldos.
 *
 * Para grupos de até 16 pessoas com saldo, encontra o menor número possível de
 * transferências: separa as pessoas no maior número de subgrupos que se
 * acertam entre si (programação dinâmica sobre subconjuntos) e resolve cada
 * subgrupo com n-1 transferências. Acima disso, usa o método guloso clássico.
 */
export function settle(balances: Record<string, number>): Transfer[] {
  const people = Object.entries(balances)
    .filter(([, v]) => v !== 0)
    .sort(([a], [b]) => byId(a, b));
  if (people.length === 0) return [];

  const total = people.reduce((s, [, v]) => s + v, 0);
  const groups =
    total === 0 && people.length <= EXACT_LIMIT
      ? zeroSumPartition(people.map(([, v]) => v)).map((g) => g.map((i) => people[i]!))
      : [people];

  return groups.flatMap(greedySettle);
}

/** Maior partição dos índices em subconjuntos que somam zero. */
function zeroSumPartition(values: number[]): number[][] {
  const n = values.length;
  const full = (1 << n) - 1;
  const sum = new Float64Array(1 << n);
  const best = new Int8Array(1 << n);

  for (let mask = 1; mask <= full; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)]! + values[low]!;
    let max = 0;
    for (let rest = mask; rest; rest &= rest - 1) {
      const bit = rest & -rest;
      const candidate = best[mask ^ bit]!;
      if (candidate > max) max = candidate;
    }
    best[mask] = max + (sum[mask] === 0 ? 1 : 0);
  }

  // Refaz o caminho: cada vez que o que sobra soma zero, fecha um subgrupo.
  const groups: number[][] = [];
  let current: number[] = [];
  let mask = full;
  while (mask) {
    const bonus = sum[mask] === 0 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const bit = 1 << i;
      if (mask & bit && best[mask ^ bit]! + bonus === best[mask]) {
        current.push(i);
        mask ^= bit;
        break;
      }
    }
    if (sum[mask] === 0) {
      groups.push(current.sort((a, b) => a - b));
      current = [];
    }
  }
  return groups;
}

/** Maior credor recebe do maior devedor, até zerar todo mundo. */
function greedySettle(people: [string, number][]): Transfer[] {
  const order = (a: { id: string; v: number }, b: { id: string; v: number }) => b.v - a.v || byId(a.id, b.id);
  const creditors = people.filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }));
  const debtors = people.filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }));
  const transfers: Transfer[] = [];

  while (creditors.length && debtors.length) {
    creditors.sort(order);
    debtors.sort(order);
    const creditor = creditors[0]!;
    const debtor = debtors[0]!;
    const amount = Math.min(creditor.v, debtor.v);
    transfers.push({ from: debtor.id, to: creditor.id, amount });
    creditor.v -= amount;
    debtor.v -= amount;
    if (creditor.v === 0) creditors.shift();
    if (debtor.v === 0) debtors.shift();
  }
  return transfers;
}
