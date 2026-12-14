import {
  GoogleAuthProvider,
  linkWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { clearIndexedDbPersistence, collection, getDocs, query, terminate, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { errorCode } from '../lib/errors';
import { joinTrip } from './api';

/**
 * Vincula a conta anônima deste aparelho a uma conta Google, para acessar as
 * mesmas viagens em outros aparelhos. Se essa conta Google já era usada em
 * outro lugar, entra nela e leva junto as viagens deste aparelho.
 */
export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const current = auth().currentUser;

  if (!current?.isAnonymous) {
    await signInWithPopup(auth(), provider);
    return;
  }

  try {
    await linkWithPopup(current, provider);
    await current.getIdToken(true); // atualiza a tela com o novo perfil
  } catch (error) {
    if (errorCode(error) !== 'auth/credential-already-in-use') throw error;
    const credential = GoogleAuthProvider.credentialFromError(error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]);
    if (!credential) throw error;

    const mine = await getDocs(query(collection(db(), 'trips'), where('memberUids', 'array-contains', current.uid)));
    const { user } = await signInWithCredential(auth(), credential);
    await Promise.allSettled(mine.docs.map((trip) => joinTrip(trip.id, user.uid)));
  }
}

/** Sai da conta Google e limpa os dados guardados neste aparelho. */
export async function signOutEverywhere(): Promise<void> {
  await signOut(auth());
  try {
    await terminate(db());
    await clearIndexedDbPersistence(db());
  } catch (error) {
    console.warn('Não foi possível limpar o cache local', error);
  }
  location.reload();
}
