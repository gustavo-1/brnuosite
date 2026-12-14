const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Id aleatório curto (usado para as pessoas de uma viagem). */
export function randomId(length = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let id = '';
  // 62 não divide 256: descartar bytes >= 248 evita viés.
  for (const byte of bytes) if (byte < 248) id += ALPHABET[byte % 62];
  return id.length === length ? id : id + randomId(length - id.length);
}
