import { describe, expect, it } from 'vitest';
import { allocate, computeSummaries, expenseShares, settle, type SplitInput, type Transfer } from './split';

const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0);

/** Aplica as transferências sobre os saldos e confere que tudo zera. */
function applyTransfers(balances: Record<string, number>, transfers: Transfer[]) {
  const result = { ...balances };
  for (const t of transfers) {
    result[t.from] = (result[t.from] ?? 0) + t.amount;
    result[t.to] = (result[t.to] ?? 0) - t.amount;
  }
  return result;
}

describe('allocate', () => {
  it('divide igualmente sem perder centavos', () => {
    const shares = allocate(10000, { a: 1, b: 1, c: 1 });
    expect(sum(shares)).toBe(10000);
    expect(Object.values(shares).sort()).toEqual([3333, 3333, 3334]);
  });

  it('é determinístico: o centavo extra vai sempre para a mesma pessoa', () => {
    expect(allocate(100, { b: 1, a: 1, c: 1 })).toEqual({ a: 34, b: 33, c: 33 });
    expect(allocate(100, { c: 1, b: 1, a: 1 })).toEqual({ a: 34, b: 33, c: 33 });
  });

  it('respeita os pesos', () => {
    expect(allocate(1000, { a: 2, b: 1, c: 1 })).toEqual({ a: 500, b: 250, c: 250 });
    expect(allocate(1001, { a: 1, b: 0, c: 1 })).toEqual({ a: 501, c: 500 });
  });

  it('dá o resto para quem tem a maior fração', () => {
    // 10 * 2/3 = 6,67 ; 10 * 1/3 = 3,33  →  7 e 3
    expect(allocate(10, { a: 1, b: 2 })).toEqual({ a: 3, b: 7 });
  });

  it('aceita pesos fracionários', () => {
    const shares = allocate(1000, { a: 1.5, b: 0.5 });
    expect(shares).toEqual({ a: 750, b: 250 });
  });

  it('ignora pesos inválidos e retorna vazio sem ninguém', () => {
    expect(allocate(100, {})).toEqual({});
    expect(allocate(100, { a: 0, b: -1, c: Number.NaN })).toEqual({});
  });

  it('rejeita valores não inteiros', () => {
    expect(() => allocate(10.5, { a: 1 })).toThrow(RangeError);
  });

  it('nunca perde centavos (propriedade)', () => {
    for (let i = 0; i < 500; i++) {
      const amount = Math.floor(Math.random() * 1_000_000) + 1;
      const weights: Record<string, number> = {};
      const people = Math.floor(Math.random() * 12) + 1;
      for (let p = 0; p < people; p++) weights[`p${p}`] = Math.floor(Math.random() * 5) + 1;
      const shares = allocate(amount, weights);
      expect(sum(shares)).toBe(amount);
      for (const v of Object.values(shares)) expect(Number.isInteger(v) && v >= 0).toBe(true);
    }
  });
});

describe('expenseShares', () => {
  it('modo igual considera só quem está marcado', () => {
    expect(expenseShares({ amount: 900, splitMode: 'equal', split: { a: 1, b: 1, c: 0 } })).toEqual({ a: 450, b: 450 });
  });

  it('modo valores usa os valores exatos', () => {
    expect(expenseShares({ amount: 1000, splitMode: 'exact', split: { a: 700, b: 300 } })).toEqual({ a: 700, b: 300 });
  });

  it('modo valores com soma errada vira proporção', () => {
    const shares = expenseShares({ amount: 1000, splitMode: 'exact', split: { a: 300, b: 300 } });
    expect(shares).toEqual({ a: 500, b: 500 });
  });

  it('modo partes divide pelos pesos', () => {
    expect(expenseShares({ amount: 1200, splitMode: 'shares', split: { a: 1, b: 2, c: 3 } })).toEqual({
      a: 200,
      b: 400,
      c: 600,
    });
  });
});

describe('computeSummaries', () => {
  const expense = (paidBy: string, amount: number, split: Record<string, number>): SplitInput => ({
    kind: 'expense',
    amount,
    paidBy,
    splitMode: 'equal',
    split,
  });

  it('calcula quanto cada um pagou, consumiu e o saldo', () => {
    const s = computeSummaries(
      ['ana', 'bia', 'caio'],
      [expense('ana', 9000, { ana: 1, bia: 1, caio: 1 }), expense('bia', 3000, { ana: 1, bia: 1, caio: 1 })],
    );
    expect(s.ana).toMatchObject({ paid: 9000, consumed: 4000, balance: 5000 });
    expect(s.bia).toMatchObject({ paid: 3000, consumed: 4000, balance: -1000 });
    expect(s.caio).toMatchObject({ paid: 0, consumed: 4000, balance: -4000 });
  });

  it('acertos (transferências) zeram os saldos', () => {
    const s = computeSummaries(
      ['ana', 'bia'],
      [
        expense('ana', 1000, { ana: 1, bia: 1 }),
        { kind: 'transfer', amount: 500, paidBy: 'bia', splitMode: 'exact', split: { ana: 500 } },
      ],
    );
    expect(s.ana).toMatchObject({ paid: 1000, consumed: 500, received: 500, balance: 0 });
    expect(s.bia).toMatchObject({ consumed: 500, sent: 500, balance: 0 });
  });

  it('inclui pessoas que não estão mais na lista para manter a soma zero', () => {
    const s = computeSummaries(['ana'], [expense('ana', 1000, { ana: 1, fantasma: 1 })]);
    expect(s.fantasma?.balance).toBe(-500);
    expect(sum(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.balance])))).toBe(0);
  });
});

describe('settle', () => {
  it('não sugere nada quando está tudo zerado', () => {
    expect(settle({ a: 0, b: 0 })).toEqual([]);
    expect(settle({})).toEqual([]);
  });

  it('resolve o caso simples', () => {
    expect(settle({ ana: 5000, bia: -1000, caio: -4000 })).toEqual([
      { from: 'caio', to: 'ana', amount: 4000 },
      { from: 'bia', to: 'ana', amount: 1000 },
    ]);
  });

  it('usa o mínimo de transferências quando há subgrupos que se acertam', () => {
    // O guloso puro faria 4 transferências; o ótimo é 3 (a↔d e b,c↔e,f... ).
    const balances = { a: 600, b: 500, c: 300, d: -600, e: -500, f: -300 };
    const transfers = settle(balances);
    expect(transfers).toHaveLength(3);
    expect(Object.values(applyTransfers(balances, transfers)).every((v) => v === 0)).toBe(true);
  });

  it('encontra pares escondidos que o guloso não acha', () => {
    // Guloso: 7→(-5), 2→(-2)... o ótimo separa {7,-4,-3} e {4,-4}? Conferimos só a contagem.
    const balances = { a: 700, b: 400, c: -400, d: -400, e: -300 };
    const transfers = settle(balances);
    expect(transfers).toHaveLength(3);
    expect(Object.values(applyTransfers(balances, transfers)).every((v) => v === 0)).toBe(true);
  });

  it('sempre zera todos os saldos e nunca passa de n-1 transferências (propriedade)', () => {
    for (let round = 0; round < 300; round++) {
      const n = Math.floor(Math.random() * 20) + 2;
      const balances: Record<string, number> = {};
      let total = 0;
      for (let i = 0; i < n - 1; i++) {
        const v = Math.floor(Math.random() * 20_000) - 10_000;
        balances[`p${i}`] = v;
        total += v;
      }
      balances[`p${n - 1}`] = -total;
      const transfers = settle(balances);
      const nonZero = Object.values(balances).filter((v) => v !== 0).length;
      expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      for (const t of transfers) expect(t.amount).toBeGreaterThan(0);
      expect(Object.values(applyTransfers(balances, transfers)).every((v) => v === 0)).toBe(true);
    }
  });

  it('é rápido mesmo no limite do cálculo exato', () => {
    const balances: Record<string, number> = {};
    for (let i = 0; i < 15; i++) balances[`p${i}`] = (i % 2 ? 1 : -1) * (i * 137 + 11);
    balances.p15 = -Object.values(balances).reduce((a, b) => a + b, 0);
    const start = performance.now();
    settle(balances);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
