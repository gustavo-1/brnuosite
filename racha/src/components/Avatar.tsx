import { PERSON_COLORS } from '../lib/catalog';

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = [...words[0]!][0] ?? '';
  const last = words.length > 1 ? ([...words[words.length - 1]!][0] ?? '') : ([...words[0]!][1] ?? '');
  return (first + last).toUpperCase();
}

interface AvatarProps {
  name: string;
  /** Posição da pessoa na viagem: define a cor. */
  index: number;
  size?: 'sm' | 'md' | 'lg';
}

export function Avatar({ name, index, size = 'md' }: AvatarProps) {
  const color = index < 0 ? '#8d8678' : PERSON_COLORS[index % PERSON_COLORS.length];
  return (
    <span className={`avatar ${size === 'md' ? '' : `avatar-${size}`}`} style={{ background: color }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
