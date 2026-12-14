import { FirebaseError } from 'firebase/app';

export function errorCode(error: unknown): string | undefined {
  return error instanceof FirebaseError ? error.code : (error as { code?: string } | null)?.code;
}

/** Mensagem amigável (em português) para erros do Firebase. */
export function describeError(error: unknown): string {
  const code = errorCode(error);
  switch (code) {
    case 'permission-denied':
      return 'Sem permissão para isso. Confira se você ainda faz parte da viagem.';
    case 'unavailable':
    case 'auth/network-request-failed':
      return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
    case 'not-found':
      return 'Não encontrado. Talvez tenha sido apagado.';
    case 'resource-exhausted':
      return 'Limite de uso do Firebase atingido. Tente mais tarde.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela de login. Permita pop-ups e tente de novo.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Esse tipo de login não está ativado no Firebase (Authentication → Sign-in method).';
    case 'auth/unauthorized-domain':
      return 'Este domínio não está autorizado no Firebase (Authentication → Settings → Authorized domains).';
    default:
      return error instanceof Error && error.message ? error.message : 'Algo deu errado. Tente de novo.';
  }
}

/** O banco Firestore ainda não foi criado no projeto. */
export function isMissingDatabase(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return /database .*does not exist|Cloud Firestore API has not been used|firestore\.googleapis\.com.*disabled/i.test(message);
}
