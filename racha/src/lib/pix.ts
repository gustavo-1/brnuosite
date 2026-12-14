/**
 * Geração do "Pix copia e cola" (BR Code estático), conforme o Manual de
 * Padrões para Iniciação do Pix do Banco Central (formato EMV® QRCPS-MPM).
 */

export type PixKeyType = 'cpf' | 'cnpj' | 'phone' | 'email' | 'random';

export interface PixKey {
  type: PixKeyType;
  /** Chave no formato exigido pelo BR Code (ex.: telefone com +55). */
  value: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(digits[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
}

/**
 * Descobre o tipo da chave Pix e normaliza para o formato do BR Code.
 * Retorna null se não parecer uma chave válida.
 */
export function parsePixKey(input: string): PixKey | null {
  const raw = input.trim();
  if (!raw) return null;
  if (UUID.test(raw)) return { type: 'random', value: raw.toLowerCase() };
  if (EMAIL.test(raw)) return { type: 'email', value: raw.toLowerCase() };

  const digits = raw.replace(/\D/g, '');
  const looksLikePhone = raw.startsWith('+') || raw.includes('(');
  if (looksLikePhone) {
    if (raw.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? { type: 'phone', value: `+${digits}` } : null;
    return digits.length === 10 || digits.length === 11 ? { type: 'phone', value: `+55${digits}` } : null;
  }
  if (digits.length === 14 && /^[\d./-]+$/.test(raw)) return { type: 'cnpj', value: digits };
  if (digits.length === 11 && /^[\d.\s()-]+$/.test(raw)) {
    if (isValidCpf(digits)) return { type: 'cpf', value: digits };
    // 11 dígitos que não são CPF: celular com DDD (ex.: 11987654321).
    if (digits[2] === '9') return { type: 'phone', value: `+55${digits}` };
  }
  if (digits.length === 13 && digits.startsWith('55') && /^[\d\s()+-]+$/.test(raw)) {
    return { type: 'phone', value: `+${digits}` };
  }
  return null;
}

export const PIX_KEY_LABELS: Record<PixKeyType, string> = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  phone: 'Celular',
  email: 'E-mail',
  random: 'Chave aleatória',
};

/** CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF), usado no campo 63. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(payload)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Remove acentos e caracteres fora do conjunto aceito pelo BR Code. */
function sanitize(text: string, maxLength: number): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .,-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function field(id: string, value: string): string {
  const length = new TextEncoder().encode(value).length;
  if (length > 99) throw new RangeError(`Campo ${id} longo demais`);
  return `${id}${String(length).padStart(2, '0')}${value}`;
}

export interface PixPayloadInput {
  key: PixKey;
  /** Nome de quem recebe (o app do banco mostra o nome real cadastrado na chave). */
  name: string;
  /** Valor em centavos de real. */
  amount?: number;
  city?: string;
  description?: string;
}

/** Monta o código "Pix copia e cola" com valor já preenchido. */
export function buildPixPayload({ key, name, amount, city = 'BRASIL', description }: PixPayloadInput): string {
  const accountInfo =
    field('00', 'br.gov.bcb.pix') +
    field('01', key.value) +
    (description ? field('02', sanitize(description, 40)) : '');

  let payload =
    field('00', '01') +
    field('26', accountInfo) +
    field('52', '0000') +
    field('53', '986') +
    (amount && amount > 0 ? field('54', (amount / 100).toFixed(2)) : '') +
    field('58', 'BR') +
    field('59', sanitize(name, 25) || 'RECEBEDOR') +
    field('60', sanitize(city, 15) || 'BRASIL') +
    field('62', field('05', '***'));

  payload += '6304';
  return payload + crc16(payload);
}
