// Saving and loading Budgetr's data. Everything lives in this device's localStorage;
// nothing is sent anywhere. Use Settings → Export backup to keep a copy.

import { isISODate } from './logic.js';
import { COLORS, DEFAULT_ICONS, isColor, toIcon } from './theme.js';

const KEY = 'budgetr:v1';
const BACKUP_KEY = 'budgetr:lastBackup';

const DEFAULT_CATEGORIES = ['Housing', 'Groceries', 'Transportation', 'Utilities', 'Dining out', 'Fun', 'Other'];

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function defaultState() {
  return {
    version: 1,
    currency: 'USD',
    categories: DEFAULT_CATEGORIES.map((name, i) => ({
      id: newId(), name, limit: 0, color: COLORS[i].id, icon: DEFAULT_ICONS[name.toLowerCase()] ?? null,
    })),
    transactions: [],
    recurring: [],
  };
}

const isCents = (n) => Number.isInteger(n) && n >= 0;
const str = (s, max = 80) => (typeof s === 'string' ? s.slice(0, max) : '');

/** A category's color, upgrading data saved before colors were choosable (a numbered slot). */
function categoryColor(c) {
  if (isColor(c.color)) return c.color;
  if (Number.isInteger(c.colorSlot) && COLORS[c.colorSlot]) return COLORS[c.colorSlot].id;
  return 'slate';
}

/**
 * A category's icon name. Emoji from the previous version become the matching icon; data saved
 * before icons existed gets one if the category's name is a familiar one.
 */
function categoryIcon(c) {
  if ('icon' in c) return toIcon(c.icon);
  return DEFAULT_ICONS[String(c.name).trim().toLowerCase()] ?? null;
}

/**
 * Check and tidy data from storage or an imported backup. Throws if it isn't Budgetr data;
 * drops individual entries that are malformed. This is also where data saved by older
 * versions of Budgetr is upgraded, so updates never lose anything.
 */
export function normalize(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.categories) || !Array.isArray(data.transactions)) {
    throw new Error("This doesn't look like a Budgetr backup.");
  }
  const categories = data.categories
    .filter((c) => c && c.id && typeof c.name === 'string')
    .map((c) => ({
      id: String(c.id),
      name: str(c.name, 40),
      limit: isCents(c.limit) ? c.limit : 0,
      color: categoryColor(c),
      icon: categoryIcon(c),
    }));
  const transactions = data.transactions
    .filter((t) => t && t.id && isCents(t.amount) && isISODate(t.date))
    .map((t) => ({
      id: String(t.id),
      type: t.type === 'income' ? 'income' : 'expense',
      amount: t.amount,
      categoryId: t.categoryId ?? null,
      note: str(t.note),
      date: t.date,
      recurringId: t.recurringId ?? null,
    }));
  const recurring = (Array.isArray(data.recurring) ? data.recurring : [])
    .filter((r) => r && r.id && isCents(r.amount) && isISODate(r.startDate))
    .map((r) => ({
      id: String(r.id),
      type: r.type === 'income' ? 'income' : 'expense',
      amount: r.amount,
      categoryId: r.categoryId ?? null,
      note: str(r.note),
      frequency: ['weekly', 'biweekly', 'monthly', 'yearly'].includes(r.frequency) ? r.frequency : 'monthly',
      startDate: r.startDate,
      endDate: isISODate(r.endDate) ? r.endDate : null,
      generatedCount: Number.isInteger(r.generatedCount) && r.generatedCount >= 0 ? r.generatedCount : 0,
      lastDate: isISODate(r.lastDate) ? r.lastDate : null,
    }));
  return {
    version: 1,
    currency: typeof data.currency === 'string' && /^[A-Z]{3}$/.test(data.currency) ? data.currency : 'USD',
    categories,
    transactions,
    recurring,
  };
}

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch (err) {
    // Keep the unreadable copy rather than silently overwriting it.
    console.error('Budgetr: could not read saved data', err);
    if (raw) localStorage.setItem(`${KEY}:unreadable:${Date.now()}`, raw);
  }
  return defaultState();
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

/** When a backup was last exported from this device ("YYYY-MM-DD"), or null. */
export function lastBackup() {
  return localStorage.getItem(BACKUP_KEY);
}

export function markBackedUp(date) {
  localStorage.setItem(BACKUP_KEY, date);
}
