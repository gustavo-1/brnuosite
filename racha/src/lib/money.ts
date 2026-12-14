/** Moedas oferecidas ao criar uma viagem. */
export const CURRENCIES = [
  { code: 'BRL', label: 'Real (R$)' },
  { code: 'USD', label: 'Dólar americano (US$)' },
  { code: 'EUR', label: 'Euro (€)' },
  { code: 'GBP', label: 'Libra (£)' },
  { code: 'ARS', label: 'Peso argentino' },
  { code: 'CLP', label: 'Peso chileno' },
  { code: 'UYU', label: 'Peso uruguaio' },
  { code: 'PYG', label: 'Guarani paraguaio' },
  { code: 'COP', label: 'Peso colombiano' },
  { code: 'PEN', label: 'Sol peruano' },
  { code: 'MXN', label: 'Peso mexicano' },
  { code: 'CAD', label: 'Dólar canadense' },
  { code: 'JPY', label: 'Iene' },
] as const;

const LOCALE = 'pt-BR';
const formatters = new Map<string, Intl.NumberFormat>();

function currencyFormatter(currency: string, withSymbol: boolean): Intl.NumberFormat {
  const key = `${currency}:${withSymbol}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(LOCALE, {
      style: withSymbol ? 'currency' : 'decimal',
      currency,
      minimumFractionDigits: currencyDecimals(currency),
      maximumFractionDigits: currencyDecimals(currency),
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** Casas decimais da moeda (2 para BRL, 0 para JPY/CLP/PYG...). */
export function currencyDecimals(currency: string): number {
  try {
    return new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** Converte da menor unidade (centavos) para o valor "humano". */
export function toMajor(minor: number, currency: string): number {
  return minor / 10 ** currencyDecimals(currency);
}

/** Ex.: formatMoney(123456, 'BRL') → "R$ 1.234,56" */
export function formatMoney(minor: number, currency: string): string {
  return currencyFormatter(currency, true).format(toMajor(minor, currency));
}

/** Igual a formatMoney, mas sem o símbolo da moeda: "1.234,56". */
export function formatAmount(minor: number, currency: string): string {
  return currencyFormatter(currency, false).format(toMajor(minor, currency));
}

/** Símbolo da moeda no formato brasileiro ("R$", "US$", "€"...). */
export function currencySymbol(currency: string): string {
  const part = currencyFormatter(currency, true)
    .formatToParts(0)
    .find((p) => p.type === 'currency');
  return part?.value ?? currency;
}

/** Maior valor aceito para um gasto (em unidades menores). */
export const MAX_AMOUNT = 100_000_000_000;

/**
 * Lê o que foi digitado num campo de valor estilo "app de banco": só os
 * dígitos importam e eles preenchem da direita para a esquerda
 * ("1" → 0,01; "1250" → 12,50).
 */
export function minorFromDigits(text: string): number {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12);
  const value = digits ? Number(digits) : 0;
  return Math.min(value, MAX_AMOUNT);
}
