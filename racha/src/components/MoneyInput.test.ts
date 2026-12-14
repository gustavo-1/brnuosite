import { describe, expect, it } from 'vitest';
import { nextValue } from './MoneyInput';

const insert = (data: string) => ({ inputType: 'insertText', data });
const del = { inputType: 'deleteContentBackward', data: null };

describe('nextValue (campo de valor estilo app de banco)', () => {
  it('dígito entra sempre no fim, onde quer que esteja o cursor', () => {
    expect(nextValue(0, '0,00', '0,005', insert('5'))).toBe(5);
    // cursor no começo: "5" antes de "0,00"
    expect(nextValue(0, '0,00', '50,00', insert('5'))).toBe(5);
    expect(nextValue(1234, '12,34', '12,354', insert('5'))).toBe(12345);
  });

  it('apagar tira sempre o último dígito', () => {
    expect(nextValue(12345, '123,45', '123,4', del)).toBe(1234);
    expect(nextValue(12345, '123,45', '12,45', del)).toBe(1234);
  });

  it('ignora vírgula e ponto digitados', () => {
    expect(nextValue(12, '0,12', '0,12,', insert(','))).toBe(12);
  });

  it('colar ou substituir tudo relê o texto', () => {
    expect(nextValue(999, '9,99', '42,50', { inputType: 'insertFromPaste', data: null })).toBe(4250);
    expect(nextValue(12345, '123,45', '7', insert('7'))).toBe(7);
    expect(nextValue(12345, '123,45', '', { inputType: 'deleteContentBackward', data: null })).toBe(0);
  });
});
