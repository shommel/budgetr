// Category colors and icons.

import { CATEGORY_ICONS } from './icons.js';
//
// A category's `color` is either a preset id (e.g. "blue"), which has its own light- and
// dark-mode shade, or a custom "#rrggbb" hex, used as-is in both modes.
// The first 8 presets are a colorblind-checked set and are handed out first, in order,
// so the default colors stay easy to tell apart. The rest are there to choose from.

export const COLORS = [
  { id: 'blue', name: 'Blue', light: '#257de0', dark: '#338ced' },
  { id: 'orange', name: 'Orange', light: '#f47230', dark: '#e76624' },
  { id: 'aqua', name: 'Aqua', light: '#00b894', dark: '#00a888' },
  { id: 'yellow', name: 'Yellow', light: '#f2a600', dark: '#d28e05' },
  { id: 'magenta', name: 'Magenta', light: '#ee7fac', dark: '#e24d8b' },
  { id: 'green', name: 'Green', light: '#008a17', dark: '#0aac23' },
  { id: 'violet', name: 'Violet', light: '#6a4ce2', dark: '#9887ef' },
  { id: 'red', name: 'Red', light: '#ec4647', dark: '#eb6263' },
  { id: 'sky', name: 'Sky', light: '#0284c7', dark: '#38bdf8' },
  { id: 'navy', name: 'Navy', light: '#1e3a8a', dark: '#7b93f5' },
  { id: 'teal', name: 'Teal', light: '#0f766e', dark: '#2dd4bf' },
  { id: 'lime', name: 'Lime', light: '#65a30d', dark: '#a3e635' },
  { id: 'brown', name: 'Brown', light: '#8b5a2b', dark: '#c48a55' },
  { id: 'purple', name: 'Purple', light: '#9333ea', dark: '#c084fc' },
  { id: 'pink', name: 'Pink', light: '#db2777', dark: '#f472b6' },
  { id: 'maroon', name: 'Maroon', light: '#9f1239', dark: '#f43f5e' },
  { id: 'sand', name: 'Sand', light: '#b08850', dark: '#d6b47e' },
  { id: 'slate', name: 'Slate', light: '#64748b', dark: '#94a3b8' },
];

const COLOR_IDS = new Set(COLORS.map((c) => c.id));

// Icons are Lucide icon names (see js/icons.js). Income rows use this one.
export const INCOME_ICON = 'banknote';

// Icons given to the starter categories, and to older data whose category had none.
export const DEFAULT_ICONS = {
  housing: 'house', rent: 'house', groceries: 'shopping-cart', transportation: 'car', transport: 'car',
  gas: 'fuel', utilities: 'lightbulb', 'dining out': 'utensils', dining: 'utensils', restaurants: 'utensils',
  fun: 'party-popper', entertainment: 'film', other: 'package', shopping: 'shopping-bag', health: 'heart-pulse',
  subscriptions: 'tv', savings: 'piggy-bank', pets: 'paw-print', travel: 'plane', gifts: 'gift', insurance: 'shield',
};

// The previous version used emoji; each one it offered maps to the closest icon.
const EMOJI_TO_ICON = {
  '🏠': 'house', '🛒': 'shopping-cart', '🚗': 'car', '💡': 'lightbulb', '🍽': 'utensils', '🎉': 'party-popper',
  '📦': 'package', '☕': 'coffee', '🍔': 'sandwich', '🍕': 'pizza', '🍺': 'beer', '✈': 'plane', '🚌': 'bus',
  '⛽': 'fuel', '🏥': 'stethoscope', '💊': 'pill', '💪': 'dumbbell', '💇': 'scissors', '👕': 'shirt',
  '🛍': 'shopping-bag', '🎁': 'gift', '🎬': 'film', '🎮': 'gamepad-2', '🎵': 'music', '📚': 'book-open',
  '🎓': 'graduation-cap', '💻': 'laptop', '📱': 'smartphone', '📺': 'tv', '🐶': 'dog', '👶': 'baby',
  '🧹': 'sparkles', '🔧': 'wrench', '🌱': 'sprout', '💳': 'credit-card', '🏦': 'landmark', '💰': 'piggy-bank',
  '📈': 'trending-up', '🧾': 'receipt', '❤': 'heart',
};

const CATEGORY_ICON_NAMES = new Set(CATEGORY_ICONS.map((i) => i.name));

/** A saved icon value as an icon name: kept if valid, converted if it's an old emoji, else null. */
export function toIcon(value) {
  if (typeof value !== 'string') return null;
  if (CATEGORY_ICON_NAMES.has(value)) return value;
  return EMOJI_TO_ICON[value.replace(/\uFE0F/g, '').trim()] ?? null;
}

export function isColor(value) {
  return COLOR_IDS.has(value) || isHex(value);
}

export function isHex(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

/** The CSS value to paint a color with: a preset's variable (follows light/dark) or the hex. */
export function cssColor(color) {
  if (COLOR_IDS.has(color)) return `var(--k-${color})`;
  if (isHex(color)) return color;
  return 'var(--c-none)';
}

/** The first preset no category uses yet; once all are used, the least-used one. */
export function nextColor(categories) {
  const counts = new Map(COLORS.map((c) => [c.id, 0]));
  for (const cat of categories) if (counts.has(cat.color)) counts.set(cat.color, counts.get(cat.color) + 1);
  let best = COLORS[0].id;
  for (const [id, n] of counts) if (n < counts.get(best)) best = id;
  return best;
}

/** Define the preset colors as CSS variables (--k-blue etc.) for light and dark mode. */
export function installColorVariables() {
  const light = COLORS.map((c) => `--k-${c.id}:${c.light};`).join('');
  const dark = COLORS.map((c) => `--k-${c.id}:${c.dark};`).join('');
  const style = document.createElement('style');
  style.textContent = `:root{${light}}@media (prefers-color-scheme: dark){:root{${dark}}}`;
  document.head.append(style);
}
