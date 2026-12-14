import { describe, expect, it } from 'vitest';
import { currencyDecimals, currencySymbol, formatAmount, formatMoney, minorFromDigits } from './money';

// Intl usa espaço não separável entre símbolo e número.
const normalize = (s: string) => s.replace(/\s/g, ' ');

describe('money', () => {
  it('formata reais no padrão brasileiro', () => {
    expect(normalize(formatMoney(123456, 'BRL'))).toBe('R$ 1.234,56');
    expect(normalize(formatMoney(5, 'BRL'))).toBe('R$ 0,05');
    expect(formatAmount(100000, 'BRL')).toBe('1.000,00');
  });

  it('respeita moedas sem centavos', () => {
    expect(currencyDecimals('JPY')).toBe(0);
    expect(currencyDecimals('BRL')).toBe(2);
    expect(formatAmount(1500, 'JPY')).toBe('1.500');
  });

  it('mostra o símbolo da moeda', () => {
    expect(currencySymbol('BRL')).toBe('R$');
    expect(currencySymbol('USD')).toBe('US$');
  });

  it('lê dígitos como num app de banco', () => {
    expect(minorFromDigits('')).toBe(0);
    expect(minorFromDigits('1')).toBe(1);
    expect(minorFromDigits('12,50')).toBe(1250);
    expect(minorFromDigits('R$ 1.234,56')).toBe(123456);
    expect(minorFromDigits('000123')).toBe(123);
    expect(minorFromDigits('9'.repeat(30))).toBe(100_000_000_000);
  });
});
