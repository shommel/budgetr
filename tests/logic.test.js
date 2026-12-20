// Tests for js/logic.js. Run with:  ./tests/run.sh
// (uses macOS's built-in JavaScriptCore, so nothing needs installing)

import * as L from '../js/logic.js';
import { normalize, defaultState } from '../js/store.js';
import { nextColor, cssColor, toIcon, COLORS } from '../js/theme.js';
import { svgIcon, hasIcon, CATEGORY_ICONS } from '../js/icons.js';

const log = globalThis.print ?? console.log;
let passed = 0;
let failed = 0;

function eq(actual, expected, name) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) passed++;
  else {
    failed++;
    log(`FAIL ${name}\n  expected ${e}\n  actual   ${a}`);
  }
}

let idSeq = 0;
const makeId = () => `id${++idSeq}`;
const rule = (over) => ({
  id: 'r1', type: 'expense', amount: 1000, categoryId: 'c1', note: '', frequency: 'monthly',
  startDate: '2026-01-31', endDate: null, generatedCount: 0, lastDate: null, ...over,
});

// --- dates ---
eq(L.addMonths('2026-01-31', 1), '2026-02-28', 'month clamps to Feb 28');
eq(L.addMonths('2028-01-31', 1), '2028-02-29', 'leap year Feb 29');
eq(L.addMonths('2026-12-15', 1), '2027-01-15', 'month rolls over year');
eq(L.addMonths('2026-01-15', -1), '2025-12-15', 'negative months');
eq(L.addDays('2026-12-28', 7), '2027-01-04', 'days cross year');
eq(L.shiftMonth('2026-12', 1), '2027-01', 'shiftMonth forward');
eq(L.shiftMonth('2026-01', -1), '2025-12', 'shiftMonth back');
eq(L.daysBetween('2026-12-01', '2026-12-20'), 19, 'daysBetween');
eq(L.daysBetween('2026-12-20', '2027-01-03'), 14, 'daysBetween across year');
eq(L.daysBetween('2026-03-01', '2026-02-28'), -1, 'daysBetween backwards');
eq(L.monthBounds('2026-02'), { start: '2026-02-01', end: '2026-02-28', days: 28 }, 'monthBounds');

// --- money ---
eq(L.parseAmount('12'), 1200, 'parse whole');
eq(L.parseAmount('$1,200.50'), 120050, 'parse with symbols');
eq(L.parseAmount('0.1'), 10, 'parse small');
eq(L.parseAmount('19.99'), 1999, 'parse float-unfriendly');
eq(Number.isNaN(L.parseAmount('abc')), true, 'parse junk');
eq(Number.isNaN(L.parseAmount('')), true, 'parse empty');
eq(Number.isNaN(L.parseAmount('1.2.3')), true, 'parse two dots');
eq(L.centsToInput(40000), '400', 'centsToInput whole');
eq(L.centsToInput(1250), '12.50', 'centsToInput cents');

// --- schedules ---
const monthly31 = rule();
eq([0, 1, 2, 3].map((n) => L.occurrence(monthly31, n)), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'], 'monthly on the 31st keeps its day');
eq([0, 1, 2].map((n) => L.occurrence(rule({ frequency: 'biweekly', startDate: '2026-12-04' }), n)), ['2026-12-04', '2026-12-18', '2027-01-01'], 'biweekly');
eq(L.occurrence(rule({ frequency: 'yearly', startDate: '2028-02-29' }), 1), '2029-02-28', 'yearly from leap day');

// --- syncRecurring ---
{
  const state = { transactions: [], recurring: [rule({ startDate: '2026-10-01' })] };
  eq(L.syncRecurring(state, '2026-12-20', makeId), 3, 'adds Oct, Nov, Dec');
  eq(state.transactions.map((t) => t.date), ['2026-10-01', '2026-11-01', '2026-12-01'], 'dates added');
  eq(state.recurring[0].generatedCount, 3, 'count tracked');
  eq(state.recurring[0].lastDate, '2026-12-01', 'lastDate tracked');
  eq(L.syncRecurring(state, '2026-12-20', makeId), 0, 'second sync adds nothing');
  eq(L.nextOccurrence(state.recurring[0]), '2027-01-01', 'next occurrence');
  eq(L.syncRecurring(state, '2027-01-01', makeId), 1, 'due today is added');
}
{
  const state = { transactions: [], recurring: [rule({ startDate: '2027-01-01' })] };
  eq(L.syncRecurring(state, '2026-12-20', makeId), 0, 'future start adds nothing');
}
{
  const state = { transactions: [], recurring: [rule({ startDate: '2026-01-01', endDate: '2026-03-15' })] };
  eq(L.syncRecurring(state, '2026-12-20', makeId), 3, 'stops at end date');
  eq(L.nextOccurrence(state.recurring[0]), null, 'ended rule has no next');
}
{
  const r = rule({ type: 'income', categoryId: 'c1', startDate: '2026-12-01' });
  const state = { transactions: [], recurring: [r] };
  L.syncRecurring(state, '2026-12-20', makeId);
  eq(state.transactions[0].categoryId, null, 'income has no category');
}

// --- rescheduleCount ---
{
  const r = rule({ startDate: '2026-10-01' });
  const state = { transactions: [], recurring: [r] };
  L.syncRecurring(state, '2026-12-20', makeId); // added Oct 1, Nov 1, Dec 1
  r.startDate = '2026-11-15';
  r.generatedCount = L.rescheduleCount(r);
  eq(r.generatedCount, 1, 'reschedule skips dates already covered');
  eq(L.syncRecurring(state, '2026-12-20', makeId), 1, 'new schedule adds Dec 15');
  eq(state.transactions.at(-1).date, '2026-12-15', 'Dec 15 added');
}

// --- pendingInMonth ---
{
  const r = rule({ frequency: 'biweekly', startDate: '2026-12-04', generatedCount: 2, lastDate: '2026-12-18' });
  eq(L.pendingInMonth(r, '2027-01', '2026-12-20'), ['2027-01-01', '2027-01-15', '2027-01-29'], 'three paychecks in Jan');
  eq(L.pendingInMonth(r, '2026-12', '2026-12-20'), [], 'nothing left in Dec');
}

// --- monthlyEquivalent ---
eq(L.monthlyEquivalent(rule({ frequency: 'weekly', amount: 1200 })), 5200, 'weekly → monthly');
eq(L.monthlyEquivalent(rule({ frequency: 'biweekly', amount: 100000 })), 216667, 'biweekly → monthly');
eq(L.monthlyEquivalent(rule({ frequency: 'yearly', amount: 12000 })), 1000, 'yearly → monthly');

// --- summarize ---
{
  const state = {
    categories: [
      { id: 'g', name: 'Groceries', limit: 40000, colorSlot: 0 },
      { id: 'd', name: 'Dining', limit: 10000, colorSlot: 1 },
      { id: 'f', name: 'Fun', limit: 0, colorSlot: 2 },
    ],
    transactions: [
      { id: 't1', type: 'expense', amount: 20000, categoryId: 'g', date: '2026-12-03' },
      { id: 't2', type: 'expense', amount: 15000, categoryId: 'd', date: '2026-12-05' },
      { id: 't3', type: 'expense', amount: 3000, categoryId: 'f', date: '2026-12-06' },
      { id: 't4', type: 'expense', amount: 1000, categoryId: 'gone', date: '2026-12-07' },
      { id: 't5', type: 'income', amount: 100000, categoryId: null, date: '2026-12-01' },
      { id: 't6', type: 'expense', amount: 99999, categoryId: 'g', date: '2026-11-30' },
    ],
    recurring: [
      { id: 'pay', type: 'income', amount: 100000, frequency: 'monthly', startDate: '2026-12-01', generatedCount: 1, endDate: null },
      { id: 'pay2', type: 'income', amount: 50000, frequency: 'monthly', startDate: '2026-12-28', generatedCount: 0, endDate: null },
    ],
  };
  const s = L.summarize(state, '2026-12', '2026-12-20');
  eq(s.transactions.length, 5, 'only this month');
  eq(s.income, 100000, 'income received');
  eq(s.incomeExpected, 50000, 'income still expected');
  eq(s.spent, 39000, 'spent');
  eq(s.allocated, 50000, 'allocated');
  eq(s.unused, 20000, 'groceries unused');
  eq(s.over, 5000, 'dining over');
  eq(s.unbudgeted, 4000, 'no-limit + uncategorized');
  eq(s.uncategorized, 1000, 'uncategorized');
  eq(s.allocated - s.spent, s.unused - s.over - s.unbudgeted, 'identity holds');
  eq([s.underCount, s.overCount], [1, 1], 'counts');
  eq(s.upcoming.map((u) => u.date), ['2026-12-28'], 'upcoming');
  eq(Math.round(s.elapsed * 100), 65, 'elapsed 20/31');

  const slices = L.spendingBreakdown(s);
  eq(slices.map((x) => x.key), ['g', 'd', 'f', '_none'], 'slices largest first, uncategorized last');
  eq(slices.at(-1).amount, 1000, 'uncategorized amount');
}

// --- upgrading data saved by the first version (numbered color slots, no icons) ---
{
  const v1 = {
    version: 1, currency: 'USD',
    categories: [
      { id: 'a', name: 'Groceries', limit: 40000, colorSlot: 1 },
      { id: 'b', name: 'Boat fund', limit: 0, colorSlot: null },
      { id: 'c', name: 'Housing', limit: 80000, colorSlot: 0 },
    ],
    transactions: [{ id: 't', type: 'expense', amount: 500, categoryId: 'a', note: 'x', date: '2026-12-01', recurringId: null }],
    recurring: [{ id: 'r', type: 'income', amount: 1, categoryId: null, note: '', frequency: 'monthly', startDate: '2026-12-01', endDate: null, generatedCount: 1, lastDate: '2026-12-01' }],
  };
  const up = normalize(JSON.parse(JSON.stringify(v1)));
  eq(up.categories.map((c) => c.color), ['orange', 'slate', 'blue'], 'slots become named colors');
  eq(up.categories.map((c) => c.icon), ['shopping-cart', null, 'house'], 'familiar names get icons');
  eq(up.categories.map((c) => c.limit), [40000, 0, 80000], 'limits kept');
  eq(up.transactions.length + up.recurring.length, 2, 'transactions and rules kept');
  eq('colorSlot' in up.categories[0], false, 'old field dropped');
  const again = normalize(JSON.parse(JSON.stringify(up)));
  eq(again.categories, up.categories, 'upgrading twice changes nothing');
  const custom = normalize({ categories: [{ id: 'x', name: 'X', color: '#12ab9F', icon: 'dog' }, { id: 'y', name: 'Groceries', icon: null }], transactions: [] });
  eq(custom.categories.map((c) => [c.color, c.icon]), [['#12ab9F', 'dog'], ['slate', null]], 'custom hex and icon kept, chosen "no icon" kept');
}

// --- upgrading data saved by the emoji version ---
{
  const v2 = {
    categories: [
      { id: 'a', name: 'Food', color: 'orange', icon: '🍕' },
      { id: 'b', name: 'Dining out', color: 'magenta', icon: '🍽️' },
      { id: 'c', name: 'Weird', color: 'blue', icon: '🦄' },
      { id: 'd', name: 'Love', color: 'red', icon: '❤️' },
    ],
    transactions: [],
  };
  eq(normalize(v2).categories.map((c) => c.icon), ['pizza', 'utensils', null, 'heart'], 'emoji become icons, unknown emoji → none');
}

// --- theme ---
eq(defaultState().categories.map((c) => c.color), COLORS.slice(0, 7).map((c) => c.id), 'starter colors in order');
eq(nextColor([{ color: 'blue' }, { color: 'orange' }]), 'aqua', 'next unused color');
eq(nextColor(COLORS.map((c) => ({ color: c.id })).concat([{ color: 'blue' }])), 'orange', 'least-used once all used');
eq(cssColor('blue'), 'var(--k-blue)', 'preset → variable');
eq(cssColor('#abcdef'), '#abcdef', 'hex as-is');
eq(cssColor('nope'), 'var(--c-none)', 'unknown → gray');
eq(toIcon('chevron-left'), null, 'app-only icons are not category icons');
eq(toIcon(42), null, 'non-text icon');
eq(CATEGORY_ICONS.every((i) => hasIcon(i.name)), true, 'every category icon has its drawing');
eq(svgIcon('house').startsWith('<svg class="icon" viewBox="0 0 24 24"'), true, 'svgIcon markup');
eq(svgIcon('nope'), '', 'unknown icon draws nothing');

log(`${passed} passed, ${failed} failed`);
if (failed) throw new Error(`${failed} test(s) failed`);
