import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const TRIP = 'viagemDeTeste12345678';
const OWNER = 'uid-dona';
const FRIEND = 'uid-amiga';
const STRANGER = 'uid-estranho';

let env: RulesTestEnvironment;

const db = (uid?: string): Firestore =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore;

const newTrip = (uid: string) => ({
  name: 'Ubatuba',
  emoji: '🏖️',
  currency: 'BRL',
  participants: { p1: { name: 'Dona', joinedAt: 1 } },
  memberUids: [uid],
  createdBy: uid,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

const newExpense = (uid: string, overrides: Record<string, unknown> = {}) => ({
  kind: 'expense',
  description: 'Mercado',
  amount: 12345,
  paidBy: 'p1',
  splitMode: 'equal',
  split: { p1: 1, p2: 1 },
  category: 'market',
  date: '2026-10-11',
  createdBy: uid,
  createdAt: serverTimestamp(),
  updatedBy: uid,
  updatedAt: serverTimestamp(),
  ...overrides,
});

/** Cria uma viagem com OWNER e FRIEND, ignorando as regras. */
async function seedTrip(members = [OWNER, FRIEND]) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const admin = ctx.firestore() as unknown as Firestore;
    const now = Timestamp.now();
    await setDoc(doc(admin, 'trips', TRIP), {
      name: 'Ubatuba',
      emoji: '🏖️',
      currency: 'BRL',
      participants: { p1: { name: 'Dona', joinedAt: 1 }, p2: { name: 'Amiga', joinedAt: 2 } },
      memberUids: members,
      createdBy: OWNER,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(admin, 'trips', TRIP, 'expenses', 'e1'), {
      ...newExpense(OWNER),
      createdAt: now,
      updatedAt: now,
    });
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-racha',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

describe('criar viagem', () => {
  it('qualquer pessoa logada cria a própria viagem', async () => {
    await assertSucceeds(setDoc(doc(db(OWNER), 'trips', TRIP), newTrip(OWNER)));
  });

  it('sem login não cria', async () => {
    await assertFails(setDoc(doc(db(), 'trips', TRIP), newTrip(OWNER)));
  });

  it('não dá para criar em nome de outra pessoa ou já incluir outros membros', async () => {
    await assertFails(setDoc(doc(db(OWNER), 'trips', TRIP), newTrip(FRIEND)));
    await assertFails(setDoc(doc(db(OWNER), 'trips', TRIP), { ...newTrip(OWNER), memberUids: [OWNER, FRIEND] }));
  });

  it('valida os campos', async () => {
    const ref = doc(db(OWNER), 'trips', TRIP);
    await assertFails(setDoc(ref, { ...newTrip(OWNER), name: '' }));
    await assertFails(setDoc(ref, { ...newTrip(OWNER), currency: 'real' }));
    await assertFails(setDoc(ref, { ...newTrip(OWNER), extra: true }));
    await assertFails(setDoc(ref, { ...newTrip(OWNER), createdAt: Timestamp.fromMillis(0) }));
  });
});

describe('ler viagem', () => {
  beforeEach(() => seedTrip());

  it('membros leem', async () => {
    await assertSucceeds(getDoc(doc(db(FRIEND), 'trips', TRIP)));
  });

  it('quem não é membro não lê, mesmo sabendo o id', async () => {
    await assertFails(getDoc(doc(db(STRANGER), 'trips', TRIP)));
    await assertFails(getDoc(doc(db(), 'trips', TRIP)));
  });

  it('viagem inexistente aparece como "não existe" (sem revelar nada)', async () => {
    await assertSucceeds(getDoc(doc(db(STRANGER), 'trips', 'naoExiste123456789012')));
    await assertFails(getDoc(doc(db(), 'trips', 'naoExiste123456789012')));
  });

  it('a lista "minhas viagens" só funciona filtrando pelo próprio uid', async () => {
    const trips = collection(db(FRIEND), 'trips');
    await assertSucceeds(getDocs(query(trips, where('memberUids', 'array-contains', FRIEND))));
    await assertFails(getDocs(trips));
    await assertFails(getDocs(query(trips, where('memberUids', 'array-contains', OWNER))));
  });
});

describe('entrar pelo link', () => {
  beforeEach(() => seedTrip([OWNER]));

  it('quem tem o link pode se adicionar', async () => {
    const ref = doc(db(STRANGER), 'trips', TRIP);
    await assertSucceeds(updateDoc(ref, { memberUids: arrayUnion(STRANGER) }));
    await assertSucceeds(getDoc(ref));
  });

  it('não pode adicionar outra pessoa nem mexer em mais nada ao entrar', async () => {
    const ref = doc(db(STRANGER), 'trips', TRIP);
    await assertFails(updateDoc(ref, { memberUids: arrayUnion(FRIEND) }));
    await assertFails(updateDoc(ref, { memberUids: arrayUnion(STRANGER, FRIEND) }));
    await assertFails(updateDoc(ref, { memberUids: arrayUnion(STRANGER), name: 'Hackeada' }));
    await assertFails(updateDoc(ref, { memberUids: [STRANGER] }));
  });

  it('sem login não entra', async () => {
    await assertFails(updateDoc(doc(db(), 'trips', TRIP), { memberUids: arrayUnion('x') }));
  });
});

describe('editar, sair e apagar viagem', () => {
  beforeEach(() => seedTrip());

  it('membros editam nome, emoji, moeda e pessoas', async () => {
    const ref = doc(db(FRIEND), 'trips', TRIP);
    await assertSucceeds(updateDoc(ref, { name: 'Ubatuba 2026', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(ref, { 'participants.p3': { name: 'Caio', joinedAt: 3 } }));
    await assertSucceeds(updateDoc(ref, { 'participants.p3': deleteField() }));
  });

  it('membros não alteram dono, membros de outros ou dados inválidos', async () => {
    const ref = doc(db(FRIEND), 'trips', TRIP);
    await assertFails(updateDoc(ref, { createdBy: FRIEND }));
    await assertFails(updateDoc(ref, { memberUids: arrayRemove(OWNER) }));
    await assertFails(updateDoc(ref, { currency: 'reais' }));
    await assertFails(updateDoc(ref, { updatedAt: Timestamp.fromMillis(0) }));
  });

  it('quem não é membro não edita', async () => {
    await assertFails(updateDoc(doc(db(STRANGER), 'trips', TRIP), { name: 'x' }));
  });

  it('membro pode sair, mas o último não', async () => {
    await assertSucceeds(updateDoc(doc(db(FRIEND), 'trips', TRIP), { memberUids: arrayRemove(FRIEND) }));
    await assertFails(updateDoc(doc(db(OWNER), 'trips', TRIP), { memberUids: arrayRemove(OWNER) }));
  });

  it('só quem criou apaga', async () => {
    await assertFails(deleteDoc(doc(db(FRIEND), 'trips', TRIP)));
    await assertSucceeds(deleteDoc(doc(db(OWNER), 'trips', TRIP)));
  });
});

describe('gastos', () => {
  beforeEach(() => seedTrip());

  const expenses = (uid?: string) => collection(db(uid), 'trips', TRIP, 'expenses');

  it('membros leem e criam gastos', async () => {
    await assertSucceeds(getDocs(expenses(FRIEND)));
    await assertSucceeds(setDoc(doc(expenses(FRIEND), 'e2'), newExpense(FRIEND)));
  });

  it('quem não é membro não lê nem cria', async () => {
    await assertFails(getDocs(expenses(STRANGER)));
    await assertFails(getDoc(doc(expenses(STRANGER), 'e1')));
    await assertFails(setDoc(doc(expenses(STRANGER), 'e2'), newExpense(STRANGER)));
  });

  it('valida os campos do gasto', async () => {
    const ref = doc(expenses(FRIEND), 'e2');
    await assertFails(setDoc(ref, newExpense(FRIEND, { amount: 10.5 })));
    await assertFails(setDoc(ref, newExpense(FRIEND, { amount: 0 })));
    await assertFails(setDoc(ref, newExpense(FRIEND, { amount: -100 })));
    await assertFails(setDoc(ref, newExpense(FRIEND, { splitMode: 'magic' })));
    await assertFails(setDoc(ref, newExpense(FRIEND, { split: {} })));
    await assertFails(setDoc(ref, newExpense(FRIEND, { date: 'ontem' })));
    await assertFails(setDoc(ref, newExpense(FRIEND, { kind: 'loan' })));
    await assertFails(setDoc(ref, newExpense(FRIEND, { createdBy: OWNER })));
    await assertFails(setDoc(ref, newExpense(FRIEND, { extra: 1 })));
  });

  it('editar mantém autor e data de criação', async () => {
    const ref = doc(expenses(FRIEND), 'e1');
    const current = (await getDoc(ref)).data()!;
    await assertSucceeds(
      setDoc(ref, { ...current, amount: 999, updatedBy: FRIEND, updatedAt: serverTimestamp() }),
    );
    await assertFails(setDoc(ref, { ...current, createdBy: FRIEND, updatedBy: FRIEND, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { ...current, amount: 1, updatedBy: OWNER, updatedAt: serverTimestamp() }));
  });

  it('membros apagam; estranhos não', async () => {
    await assertFails(deleteDoc(doc(expenses(STRANGER), 'e1')));
    await assertSucceeds(deleteDoc(doc(expenses(FRIEND), 'e1')));
  });

  it('gasto + atualização da viagem no mesmo lote', async () => {
    const firestore = db(FRIEND);
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'trips', TRIP, 'expenses', 'e3'), newExpense(FRIEND));
    batch.update(doc(firestore, 'trips', TRIP), { updatedAt: serverTimestamp() });
    await assertSucceeds(batch.commit());
  });
});

describe('resto do banco', () => {
  it('fica fechado', async () => {
    await assertFails(setDoc(doc(db(OWNER), 'outra', 'coisa'), { a: 1 }));
    await assertFails(getDoc(doc(db(OWNER), 'outra', 'coisa')));
  });
});
