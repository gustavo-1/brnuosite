/** Categorias de gasto. A chave é o que vai para o banco. */
export const CATEGORIES = [
  { key: 'food', label: 'Comida', emoji: '🍽️' },
  { key: 'drinks', label: 'Bebidas', emoji: '🍻' },
  { key: 'market', label: 'Mercado', emoji: '🛒' },
  { key: 'lodging', label: 'Hospedagem', emoji: '🏠' },
  { key: 'transport', label: 'Transporte', emoji: '🚗' },
  { key: 'fuel', label: 'Combustível', emoji: '⛽' },
  { key: 'tours', label: 'Passeios', emoji: '🎟️' },
  { key: 'shopping', label: 'Compras', emoji: '🛍️' },
  { key: 'other', label: 'Outros', emoji: '📦' },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]['key'];

export const TRANSFER_CATEGORY = { key: 'transfer', label: 'Acerto', emoji: '💸' } as const;

export function categoryOf(key: string) {
  if (key === TRANSFER_CATEGORY.key) return TRANSFER_CATEGORY;
  return CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[CATEGORIES.length - 1]!;
}

/** Capas de viagem: emoji + degradê. */
export const TRIP_EMOJIS = ['🏖️', '🏔️', '🏕️', '🏙️', '✈️', '🚗', '🎉', '🌴', '❄️', '🍷', '⛵', '🎒'] as const;

const GRADIENTS = [
  ['#0ea5a4', '#2563eb'],
  ['#64748b', '#0f766e'],
  ['#65a30d', '#15803d'],
  ['#7c3aed', '#db2777'],
  ['#0284c7', '#6366f1'],
  ['#f97316', '#e11d48'],
  ['#db2777', '#f59e0b'],
  ['#16a34a', '#0891b2'],
  ['#38bdf8', '#6366f1'],
  ['#9f1239', '#7c2d12'],
  ['#0369a1', '#0d9488'],
  ['#ca8a04', '#c2410c'],
] as const;

export function tripGradient(emoji: string): string {
  const index = TRIP_EMOJIS.indexOf(emoji as (typeof TRIP_EMOJIS)[number]);
  const [from, to] = GRADIENTS[index >= 0 ? index : 0]!;
  return `linear-gradient(135deg, ${from}, ${to})`;
}

/** Cores dos avatares, atribuídas pela ordem de entrada na viagem. */
export const PERSON_COLORS = [
  '#e4572e', '#17a398', '#7353ba', '#f2a541', '#2e86ab',
  '#d64592', '#4f9d2d', '#b5651d', '#3d5a80', '#c0392b',
] as const;
