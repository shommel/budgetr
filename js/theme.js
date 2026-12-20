// Category colors and icons.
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

export const ICONS = [
  '🏠', '🛒', '🚗', '💡', '🍽️', '🎉', '📦', '☕', '🍔', '🍕',
  '🍺', '✈️', '🚌', '⛽', '🏥', '💊', '💪', '💇', '👕', '🛍️',
  '🎁', '🎬', '🎮', '🎵', '📚', '🎓', '💻', '📱', '📺', '🐶',
  '👶', '🧹', '🔧', '🌱', '💳', '🏦', '💰', '📈', '🧾', '❤️',
];

export const INCOME_ICON = '💵';

// Icons given to the starter categories (and to old data from before icons existed).
export const DEFAULT_ICONS = {
  housing: '🏠', rent: '🏠', groceries: '🛒', transportation: '🚗', transport: '🚗', gas: '⛽',
  utilities: '💡', 'dining out': '🍽️', dining: '🍽️', restaurants: '🍽️', fun: '🎉',
  entertainment: '🎬', other: '📦', shopping: '🛍️', health: '🏥', subscriptions: '📺',
};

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

/** Keep only the first character (emoji) someone typed as an icon. */
export function firstGrapheme(text) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    for (const { segment } of new Intl.Segmenter().segment(s)) return segment;
  }
  return Array.from(s).slice(0, 2).join('');
}

/** Define the preset colors as CSS variables (--k-blue etc.) for light and dark mode. */
export function installColorVariables() {
  const light = COLORS.map((c) => `--k-${c.id}:${c.light};`).join('');
  const dark = COLORS.map((c) => `--k-${c.id}:${c.dark};`).join('');
  const style = document.createElement('style');
  style.textContent = `:root{${light}}@media (prefers-color-scheme: dark){:root{${dark}}}`;
  document.head.append(style);
}
