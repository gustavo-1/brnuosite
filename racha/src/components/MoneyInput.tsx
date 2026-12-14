import type { Ref } from 'react';
import { currencySymbol, formatAmount, minorFromDigits } from '../lib/money';

interface MoneyInputProps {
  value: number;
  currency: string;
  onChange: (value: number) => void;
  label: string;
  size?: 'lg' | 'sm';
  invalid?: boolean;
  /** Recebe o foco quando o painel abre. */
  autoFocus?: boolean;
  ref?: Ref<HTMLInputElement>;
}

const digitsOf = (text: string) => text.replace(/\D/g, '');

/**
 * Calcula o novo valor sem depender da posição do cursor: um dígito digitado
 * sempre entra no fim e o apagar sempre tira o último dígito. Colar ou
 * substituir uma seleção relê o texto inteiro.
 */
export function nextValue(value: number, shown: string, typed: string, event?: Pick<InputEvent, 'inputType' | 'data'>): number {
  const before = digitsOf(shown);
  const after = digitsOf(typed);
  const type = event?.inputType ?? '';
  if (type.startsWith('insert') && event?.data && /^\d+$/.test(event.data) && after.length === before.length + event.data.length) {
    return minorFromDigits(before + event.data);
  }
  if (type.startsWith('delete') && after.length === before.length - 1) {
    return Math.floor(value / 10);
  }
  return minorFromDigits(typed);
}

/**
 * Campo de valor no estilo dos apps de banco: os dígitos entram pela direita
 * (1 → 0,01 → 0,12 → 1,23). Funciona bem com o teclado numérico do celular e
 * não tem ambiguidade entre vírgula e ponto.
 */
export function MoneyInput({ value, currency, onChange, label, size = 'lg', invalid, autoFocus, ref }: MoneyInputProps) {
  const text = formatAmount(value, currency);
  const input = (
    <input
      ref={ref}
      className={size === 'sm' ? 'input input-sm tnum' : 'tnum'}
      inputMode="numeric"
      autoComplete="off"
      enterKeyHint="next"
      aria-label={label}
      aria-invalid={invalid || undefined}
      data-autofocus={autoFocus || undefined}
      value={text}
      style={size === 'lg' ? { width: `${text.length + 0.5}ch` } : undefined}
      onChange={(event) => onChange(nextValue(value, text, event.target.value, event.nativeEvent as InputEvent))}
      onFocus={(event) => {
        const el = event.target;
        // Cursor sempre no fim: os dígitos entram pela direita.
        requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
      }}
    />
  );
  if (size === 'sm') return input;
  return (
    <div className="money-field">
      <span className="money-field-symbol" aria-hidden="true">
        {currencySymbol(currency)}
      </span>
      {input}
    </div>
  );
}
