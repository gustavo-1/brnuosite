import { onIdTokenChanged, signInAnonymously, type User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { errorCode } from '../lib/errors';
import { storage } from '../lib/storage';
import { expensesRef, joinTrip, tripRef } from './api';
import { expenseFromDoc, tripFromDoc, type Expense, type Trip } from './model';

/* ---------- Autenticação ---------- */

export type AuthState =
  | { status: 'loading' }
  | { status: 'ready'; user: User }
  | { status: 'error'; error: unknown; retry: () => void };

/**
 * Todo mundo entra automaticamente com login anônimo (sem cadastro).
 * Opcionalmente a pessoa pode vincular uma conta Google depois.
 */
export function useAuthState(): AuthState {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const retry = () => {
      setState({ status: 'loading' });
      setAttempt((n) => n + 1);
    };
    // onIdTokenChanged também avisa quando a conta anônima é vinculada ao Google.
    return onIdTokenChanged(auth(), (user) => {
      if (user) {
        setState({ status: 'ready', user });
      } else {
        signInAnonymously(auth()).catch((error: unknown) => setState({ status: 'error', error, retry }));
      }
    });
  }, [attempt]);

  return state;
}

export const UserContext = createContext<User | null>(null);

export function useUser(): User {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser precisa de um usuário logado');
  return user;
}

/* ---------- Minhas viagens ---------- */

export function useMyTrips(uid: string) {
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const q = query(collection(db(), 'trips'), where('memberUids', 'array-contains', uid));
    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        // Cache vazio e ainda sem resposta do servidor: continua "carregando".
        if (snap.empty && snap.metadata.fromCache) return;
        const list = snap.docs.map(tripFromDoc).filter((t): t is Trip => t !== null);
        list.sort((a, b) => (b.updatedAt?.getTime() ?? Infinity) - (a.updatedAt?.getTime() ?? Infinity));
        setTrips(list);
        setError(null);
      },
      (err) => {
        console.error('Erro ao listar viagens', err);
        setError(err);
        setTrips([]);
      },
    );
  }, [uid]);

  return { trips, error };
}

/* ---------- Uma viagem ---------- */

export type TripState =
  | { status: 'loading' }
  | { status: 'joining' }
  | { status: 'ready'; trip: Trip }
  | { status: 'missing' }
  | { status: 'error'; error: unknown };

/**
 * Escuta a viagem em tempo real. Se a pessoa ainda não é membro (abriu o link
 * agora), entra automaticamente e volta a escutar.
 */
export function useTrip(tripId: string, uid: string): TripState {
  const [state, setState] = useState<TripState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let triedJoin = false;
    let unsubscribe = () => {};

    const listen = () => {
      unsubscribe = onSnapshot(
        tripRef(tripId),
        { includeMetadataChanges: true },
        (snap) => {
          const trip = tripFromDoc(snap);
          if (trip) setState({ status: 'ready', trip });
          else if (!snap.metadata.fromCache) setState({ status: 'missing' });
        },
        async (error) => {
          if (cancelled) return;
          if (error.code !== 'permission-denied') {
            setState({ status: 'error', error });
            return;
          }
          if (triedJoin) {
            setState({ status: 'missing' });
            return;
          }
          // Sem acesso ainda: tenta entrar pelo link.
          triedJoin = true;
          setState({ status: 'joining' });
          try {
            await joinTrip(tripId, uid);
            if (!cancelled) listen();
          } catch (joinError) {
            if (cancelled) return;
            const code = errorCode(joinError);
            setState(
              code === 'not-found' || code === 'permission-denied'
                ? { status: 'missing' }
                : { status: 'error', error: joinError },
            );
          }
        },
      );
    };

    listen();
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [tripId, uid]);

  return state;
}

export function useExpenses(tripId: string, enabled: boolean) {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!enabled) return;
    let unsubscribe = () => {};
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;

    const listen = () => {
      unsubscribe = onSnapshot(
        expensesRef(tripId),
        { includeMetadataChanges: true },
        (snap) => {
          attempt = 0;
          setExpenses(snap.docs.map(expenseFromDoc).filter((e): e is Expense => e !== null));
          setError(null);
        },
        (err) => {
          // Logo depois de criar (ou entrar em) uma viagem, o servidor pode
          // avaliar a permissão antes de receber essa escrita. Tenta de novo.
          if (err.code === 'permission-denied' && attempt < 6) {
            retryTimer = setTimeout(listen, 400 * 2 ** attempt++);
            return;
          }
          console.error('Erro ao carregar gastos', err);
          setError(err);
        },
      );
    };

    listen();
    return () => {
      clearTimeout(retryTimer);
      unsubscribe();
    };
  }, [tripId, enabled]);

  return { expenses, error };
}

/* ---------- "Quem sou eu" nesta viagem (fica no aparelho) ---------- */

const meKey = (tripId: string) => `racha:me:${tripId}`;
/** Valor guardado quando a pessoa escolheu "só estou olhando". */
const OBSERVER = '-';

export function rememberMe(tripId: string, participantId: string) {
  storage.set(meKey(tripId), participantId);
}

/**
 * Qual pessoa da viagem é quem está usando este aparelho.
 * `asked` indica se já perguntamos (para não insistir). Use em um componente
 * com `key={tripId}`.
 */
export function useMe(tripId: string, participantIds: string[]) {
  const [stored, setStored] = useState(() => storage.get(meKey(tripId)));
  const valid = stored !== null && participantIds.includes(stored);
  const setMe = useCallback(
    (id: string | null) => {
      const value = id ?? OBSERVER;
      storage.set(meKey(tripId), value);
      setStored(value);
    },
    [tripId],
  );
  return { me: valid ? stored : null, asked: valid || stored === OBSERVER, setMe };
}
