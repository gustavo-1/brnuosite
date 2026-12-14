import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { storage } from './lib/storage';

const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === 'true';
const CONFIG_CACHE_KEY = 'racha:firebase-config';

export class ConfigError extends Error {}

/**
 * Descobre a configuração do Firebase:
 * - emuladores locais em desenvolvimento;
 * - `VITE_FIREBASE_CONFIG` se definida (desenvolvimento contra o projeto real);
 * - em produção, o endereço reservado do Firebase Hosting `/__/firebase/init.json`,
 *   que entrega a configuração do projeto sem precisar deixá-la no código.
 */
async function loadConfig(): Promise<FirebaseOptions> {
  if (USE_EMULATORS) {
    return { apiKey: 'demo-api-key', projectId: 'demo-racha', authDomain: 'demo-racha.firebaseapp.com' };
  }
  const fromEnv = import.meta.env.VITE_FIREBASE_CONFIG;
  if (fromEnv) return JSON.parse(fromEnv) as FirebaseOptions;

  try {
    const response = await fetch('/__/firebase/init.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const config = (await response.json()) as FirebaseOptions;
    storage.set(CONFIG_CACHE_KEY, JSON.stringify(config));
    return config;
  } catch (error) {
    // Sem internet: usa a última configuração conhecida para abrir offline.
    const cached = storage.get(CONFIG_CACHE_KEY);
    if (cached) return JSON.parse(cached) as FirebaseOptions;
    throw new ConfigError(
      'Não foi possível carregar a configuração do Firebase. ' +
        'Publique com `firebase deploy` ou defina VITE_FIREBASE_CONFIG para rodar localmente.',
      { cause: error },
    );
  }
}

let services: { auth: Auth; db: Firestore } | undefined;

export async function initFirebase(): Promise<void> {
  if (services) return;
  const app = initializeApp(await loadConfig());
  const auth = getAuth(app);
  auth.languageCode = 'pt-BR';

  // Cache persistente: o app funciona offline e sincroniza quando a conexão volta.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  if (USE_EMULATORS) {
    const host = location.hostname;
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, 8080);
  }
  services = { auth, db };
}

function ready() {
  if (!services) throw new Error('initFirebase() ainda não terminou');
  return services;
}

export const auth = () => ready().auth;
export const db = () => ready().db;
