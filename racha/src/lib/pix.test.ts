import { describe, expect, it } from 'vitest';
import { buildPixPayload, crc16, isValidCpf, parsePixKey } from './pix';

describe('crc16', () => {
  it('bate com o vetor de teste do CRC-16/CCITT-FALSE', () => {
    expect(crc16('123456789')).toBe('29B1');
  });
});

describe('parsePixKey', () => {
  it('reconhece cada tipo de chave', () => {
    expect(parsePixKey('Fulano@Email.com')).toEqual({ type: 'email', value: 'fulano@email.com' });
    expect(parsePixKey('123.456.789-09')).toEqual({ type: 'cpf', value: '12345678909' });
    expect(parsePixKey('11.222.333/0001-81')).toEqual({ type: 'cnpj', value: '11222333000181' });
    expect(parsePixKey('(11) 98765-4321')).toEqual({ type: 'phone', value: '+5511987654321' });
    expect(parsePixKey('+55 11 98765-4321')).toEqual({ type: 'phone', value: '+5511987654321' });
    expect(parsePixKey('11987654321')).toEqual({ type: 'phone', value: '+5511987654321' });
    expect(parsePixKey('123e4567-E89B-12d3-a456-426614174000')).toEqual({
      type: 'random',
      value: '123e4567-e89b-12d3-a456-426614174000',
    });
  });

  it('recusa o que não é chave', () => {
    expect(parsePixKey('')).toBeNull();
    expect(parsePixKey('abc')).toBeNull();
    expect(parsePixKey('12345')).toBeNull();
  });

  it('valida dígitos do CPF', () => {
    expect(isValidCpf('12345678909')).toBe(true);
    expect(isValidCpf('12345678900')).toBe(false);
    expect(isValidCpf('11111111111')).toBe(false);
  });
});

/** Lê os campos de primeiro nível (id, tamanho, valor) de um BR Code. */
function topLevelIds(payload: string): string[] {
  const ids: string[] = [];
  for (let i = 0; i < payload.length; ) {
    const id = payload.slice(i, i + 2);
    const length = Number(payload.slice(i + 2, i + 4));
    ids.push(id);
    i += 4 + length;
  }
  return ids;
}

describe('buildPixPayload', () => {
  it('reproduz o exemplo do Manual de Padrões para Iniciação do Pix (BCB)', () => {
    const payload = buildPixPayload({
      key: { type: 'random', value: '123e4567-e12b-12d1-a456-426655440000' },
      name: 'Fulano de Tal',
      city: 'BRASILIA',
    });
    expect(payload).toBe(
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000' +
        '5204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D',
    );
  });

  it('inclui o valor e remove acentos do nome', () => {
    const payload = buildPixPayload({
      key: { type: 'email', value: 'fulano@email.com' },
      name: 'José da Silva',
      amount: 12345,
    });
    expect(payload).toContain('5406123.45');
    expect(payload).toContain('5913Jose da Silva');
    expect(payload).toMatch(/6304[0-9A-F]{4}$/);
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)));
  });

  it('omite o valor quando não informado', () => {
    const payload = buildPixPayload({ key: { type: 'cpf', value: '12345678909' }, name: 'Ana' });
    expect(topLevelIds(payload)).toEqual(['00', '26', '52', '53', '58', '59', '60', '62', '63']);
  });
});
