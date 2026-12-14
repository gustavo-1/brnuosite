import type { DocumentSnapshot, QueryDocumentSnapshot, Timestamp } from 'firebase/firestore';
import type { ExpenseKind, SplitMode } from '../lib/split';

export interface Participant {
  id: string;
  name: string;
  /** Chave Pix opcional, para facilitar o acerto. */
  pix?: string;
  joinedAt: number;
}

export interface Trip {
  id: string;
  name: string;
  emoji: string;
  currency: string;
  /** Pessoas da viagem, em ordem de entrada. */
  participants: Participant[];
  /** Contas (aparelhos ou logins) com acesso à viagem. */
  memberUids: string[];
  createdBy: string;
  updatedAt: Date | null;
  /** Ainda tem alterações locais esperando ir para o servidor. */
  pending: boolean;
}

export interface Expense {
  id: string;
  kind: ExpenseKind;
  description: string;
  amount: number;
  paidBy: string;
  splitMode: SplitMode;
  split: Record<string, number>;
  category: string;
  date: string;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  pending: boolean;
}

/** Campos editáveis de um gasto (o resto é preenchido ao salvar). */
export type ExpenseDraft = Pick<
  Expense,
  'kind' | 'description' | 'amount' | 'paidBy' | 'splitMode' | 'split' | 'category' | 'date'
>;

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const date = (v: unknown): Date | null =>
  v && typeof (v as Timestamp).toDate === 'function' ? (v as Timestamp).toDate() : null;

/** Lê uma viagem do Firestore de forma defensiva (dados antigos não quebram a tela). */
export function tripFromDoc(snap: DocumentSnapshot | QueryDocumentSnapshot): Trip | null {
  const d = snap.data({ serverTimestamps: 'estimate' });
  if (!d) return null;
  const rawParticipants = (d.participants ?? {}) as Record<string, Record<string, unknown>>;
  const participants = Object.entries(rawParticipants)
    .filter(([, p]) => p && typeof p === 'object')
    .map(([id, p]) => ({
      id,
      name: str(p.name, 'Sem nome'),
      pix: typeof p.pix === 'string' && p.pix ? p.pix : undefined,
      joinedAt: num(p.joinedAt),
    }))
    .sort((a, b) => a.joinedAt - b.joinedAt || a.name.localeCompare(b.name, 'pt-BR'));

  return {
    id: snap.id,
    name: str(d.name, 'Viagem'),
    emoji: str(d.emoji, '✈️'),
    currency: /^[A-Z]{3}$/.test(str(d.currency)) ? (d.currency as string) : 'BRL',
    participants,
    memberUids: Array.isArray(d.memberUids) ? d.memberUids.filter((u): u is string => typeof u === 'string') : [],
    createdBy: str(d.createdBy),
    updatedAt: date(d.updatedAt),
    pending: snap.metadata.hasPendingWrites,
  };
}

const SPLIT_MODES: SplitMode[] = ['equal', 'exact', 'shares'];

export function expenseFromDoc(snap: QueryDocumentSnapshot): Expense | null {
  const d = snap.data({ serverTimestamps: 'estimate' });
  const amount = num(d.amount);
  if (!Number.isSafeInteger(amount) || amount <= 0 || typeof d.paidBy !== 'string') return null;

  const split: Record<string, number> = {};
  for (const [id, value] of Object.entries((d.split ?? {}) as Record<string, unknown>)) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) split[id] = value;
  }
  if (Object.keys(split).length === 0) return null;

  return {
    id: snap.id,
    kind: d.kind === 'transfer' ? 'transfer' : 'expense',
    description: str(d.description),
    amount,
    paidBy: d.paidBy,
    splitMode: SPLIT_MODES.includes(d.splitMode) ? d.splitMode : 'equal',
    split,
    category: str(d.category, 'other'),
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(d.date)) ? d.date : '1970-01-01',
    createdBy: str(d.createdBy),
    createdAt: date(d.createdAt),
    updatedAt: date(d.updatedAt),
    pending: snap.metadata.hasPendingWrites,
  };
}
