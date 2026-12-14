/**
 * Escritas no Firestore.
 *
 * Com o cache offline do Firestore, uma escrita aparece na tela na hora (via
 * onSnapshot), mas a Promise só termina quando o servidor confirma. Por isso
 * a interface não espera essas Promises para seguir: ela só as usa para
 * mostrar um erro caso o servidor recuse.
 */
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { randomId } from '../lib/ids';
import type { ExpenseDraft, Participant } from './model';

export const tripRef = (tripId: string) => doc(db(), 'trips', tripId);
export const expensesRef = (tripId: string) => collection(db(), 'trips', tripId, 'expenses');

export interface NewTrip {
  name: string;
  emoji: string;
  currency: string;
  /** O primeiro nome é o de quem está criando. */
  people: string[];
}

/** Cria a viagem e retorna os ids (já utilizáveis, mesmo offline). */
export function createTrip(uid: string, input: NewTrip) {
  const ref = doc(collection(db(), 'trips'));
  const now = Date.now();
  const participants: Record<string, Omit<Participant, 'id'>> = {};
  const ids = input.people.map((name, i) => {
    const id = randomId();
    participants[id] = { name, joinedAt: now + i };
    return id;
  });

  const done = setDoc(ref, {
    name: input.name,
    emoji: input.emoji,
    currency: input.currency,
    participants,
    memberUids: [uid],
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { tripId: ref.id, myParticipantId: ids[0]!, done };
}

/** Entra na viagem pelo link (as regras só permitem incluir o próprio uid). */
export function joinTrip(tripId: string, uid: string) {
  return updateDoc(tripRef(tripId), { memberUids: arrayUnion(uid) });
}

export function leaveTrip(tripId: string, uid: string) {
  return updateDoc(tripRef(tripId), { memberUids: arrayRemove(uid) });
}

export function updateTripInfo(tripId: string, info: { name: string; emoji: string; currency: string }) {
  return updateDoc(tripRef(tripId), { ...info, updatedAt: serverTimestamp() });
}

export function saveParticipant(tripId: string, participant: Participant) {
  const { id, ...data } = participant;
  const clean: Record<string, unknown> = { name: data.name, joinedAt: data.joinedAt };
  if (data.pix) clean.pix = data.pix;
  return updateDoc(tripRef(tripId), { [`participants.${id}`]: clean, updatedAt: serverTimestamp() });
}

export function newParticipant(name: string): Participant {
  return { id: randomId(), name, joinedAt: Date.now() };
}

export function removeParticipant(tripId: string, participantId: string) {
  return updateDoc(tripRef(tripId), {
    [`participants.${participantId}`]: deleteField(),
    updatedAt: serverTimestamp(),
  });
}

/** Cria (sem `existingId`) ou atualiza um gasto. Retorna o id e a Promise da escrita. */
export function saveExpense(tripId: string, uid: string, draft: ExpenseDraft, existingId?: string) {
  const ref = existingId ? doc(expensesRef(tripId), existingId) : doc(expensesRef(tripId));
  const fields = {
    kind: draft.kind,
    description: draft.description,
    amount: draft.amount,
    paidBy: draft.paidBy,
    splitMode: draft.splitMode,
    split: draft.split,
    category: draft.category,
    date: draft.date,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  const batch = writeBatch(db());
  if (existingId) {
    // `update` preserva createdBy/createdAt exatamente como estão no servidor.
    batch.update(ref, fields);
  } else {
    batch.set(ref, { ...fields, createdBy: uid, createdAt: serverTimestamp() });
  }
  batch.update(tripRef(tripId), { updatedAt: serverTimestamp() });
  return { id: ref.id, done: batch.commit() };
}

export function deleteExpense(tripId: string, expenseId: string) {
  const batch = writeBatch(db());
  batch.delete(doc(expensesRef(tripId), expenseId));
  batch.update(tripRef(tripId), { updatedAt: serverTimestamp() });
  return batch.commit();
}

/** Apaga a viagem inteira (gastos primeiro, depois a viagem). */
export async function deleteTrip(tripId: string, expenseIds: string[]) {
  for (let i = 0; i < expenseIds.length; i += 450) {
    const batch = writeBatch(db());
    for (const id of expenseIds.slice(i, i + 450)) batch.delete(doc(expensesRef(tripId), id));
    await batch.commit();
  }
  const batch = writeBatch(db());
  batch.delete(tripRef(tripId));
  await batch.commit();
}
