// Pure logic for Budgetr: dates, money, repeating schedules and monthly summaries.
// Nothing here touches the page or storage, so it can be tested on its own (see tests/).
//
// Conventions:
//   - Dates are ISO strings "YYYY-MM-DD"; months are "YYYY-MM". ISO strings sort correctly
//     as plain strings, so comparisons use < and >.
//   - Money is stored as integer cents to avoid floating-point rounding.

export const FREQUENCIES = {
  weekly: 'Weekly',
  biweekly: 'Every 2 weeks',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

// Upper bound on schedule steps, so a bad date can never spin forever.
const MAX_STEPS = 5000;

const pad = (n) => String(n).padStart(2, '0');

// ---------- dates ----------

export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const monthOf = (iso) => iso.slice(0, 7);

export function isISODate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/** Number of days in a month; month is 1-12. */
export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parts(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

function fromUTC(t) {
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function addDays(iso, n) {
  const { y, m, d } = parts(iso);
  return fromUTC(new Date(Date.UTC(y, m - 1, d + n)));
}

/** Add months, keeping the day of month but clamping it (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(iso, n) {
  const { y, m, d } = parts(iso);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
}

/** Whole days from one date to another (negative if `to` is earlier). */
export function daysBetween(from, to) {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
}

export function shiftMonth(monthKey, n) {
  return addMonths(`${monthKey}-01`, n).slice(0, 7);
}

export function monthBounds(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const days = daysInMonth(y, m);
  return { start: `${monthKey}-01`, end: `${monthKey}-${pad(days)}`, days };
}

// ---------- money ----------

/** Parse user input like "12", "12.5", "$1,200.00" into cents. Returns NaN if invalid. */
export function parseAmount(input) {
  const clean = String(input ?? '').replace(/[\s,$€£¥]/g, '');
  if (!/^\d*\.?\d*$/.test(clean) || clean === '' || clean === '.') return NaN;
  return Math.round(parseFloat(clean) * 100);
}

/** Cents to a plain editable string: 40000 -> "400", 1250 -> "12.50". */
export function centsToInput(cents) {
  if (!cents) return '';
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export function formatMoney(cents, currency = 'USD') {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

// ---------- repeating transactions ----------
//
// A rule looks like:
//   { id, type: 'expense'|'income', amount, categoryId, note,
//     frequency, startDate, endDate|null, generatedCount, lastDate|null }
// Occurrence n is computed from startDate (not from the previous occurrence), so a
// monthly rule starting on the 31st lands on the 31st whenever the month has one.
// generatedCount says how many occurrences have already been added as transactions.

export function occurrence(rule, n) {
  switch (rule.frequency) {
    case 'weekly': return addDays(rule.startDate, 7 * n);
    case 'biweekly': return addDays(rule.startDate, 14 * n);
    case 'yearly': return addMonths(rule.startDate, 12 * n);
    default: return addMonths(rule.startDate, n);
  }
}

const isPastEnd = (rule, date) => Boolean(rule.endDate) && date > rule.endDate;

/** The next date this rule will add a transaction, or null if it has ended. */
export function nextOccurrence(rule) {
  const date = occurrence(rule, rule.generatedCount || 0);
  return isPastEnd(rule, date) ? null : date;
}

/**
 * Add a transaction for every occurrence of every rule that is due (on or before today)
 * and not yet added. Mutates state; returns how many transactions were created.
 */
export function syncRecurring(state, today, makeId) {
  let created = 0;
  for (const rule of state.recurring) {
    let n = rule.generatedCount || 0;
    for (let i = 0; i < MAX_STEPS; i++, n++) {
      const date = occurrence(rule, n);
      if (date > today || isPastEnd(rule, date)) break;
      state.transactions.push({
        id: makeId(),
        type: rule.type,
        amount: rule.amount,
        categoryId: rule.type === 'expense' ? rule.categoryId : null,
        note: rule.note,
        date,
        recurringId: rule.id,
      });
      rule.lastDate = date;
      created++;
    }
    rule.generatedCount = n;
  }
  return created;
}

/**
 * After a rule's start date or frequency is edited, work out where its new schedule
 * should pick up: skip every date on or before the last one already added, so the
 * edit never duplicates entries.
 */
export function rescheduleCount(rule) {
  if (!rule.lastDate) return 0;
  let n = 0;
  while (n < MAX_STEPS && occurrence(rule, n) <= rule.lastDate) n++;
  return n;
}

/** Dates in the given month that this rule will add later (after today). */
export function pendingInMonth(rule, monthKey, today) {
  const { start, end } = monthBounds(monthKey);
  const out = [];
  let n = rule.generatedCount || 0;
  for (let i = 0; i < MAX_STEPS; i++, n++) {
    const date = occurrence(rule, n);
    if (date > end || isPastEnd(rule, date)) break;
    if (date >= start && date > today) out.push(date);
  }
  return out;
}

/** Roughly what a rule amounts to per month, for the Recurring tab totals. */
export function monthlyEquivalent(rule) {
  switch (rule.frequency) {
    case 'weekly': return Math.round((rule.amount * 52) / 12);
    case 'biweekly': return Math.round((rule.amount * 26) / 12);
    case 'yearly': return Math.round(rule.amount / 12);
    default: return rule.amount;
  }
}

// ---------- monthly summary ----------

/**
 * Everything the screens need about one month.
 *  - income: income already received; incomeExpected: repeating income still to come
 *  - allocated: sum of category limits; spent: all expenses
 *  - unused: allocated money not (yet) spent, summed per category (never netted with overspend)
 *  - over: spending beyond a category's limit, summed per category
 *  - unbudgeted: spending in categories with no limit, or with no category
 *  Note allocated - spent === unused - over - unbudgeted.
 */
export function summarize(state, monthKey, today) {
  const { start, end, days } = monthBounds(monthKey);
  const transactions = state.transactions.filter((t) => t.date >= start && t.date <= end);

  let income = 0;
  let spent = 0;
  const spentBy = new Map();
  for (const t of transactions) {
    if (t.type === 'income') {
      income += t.amount;
    } else {
      spent += t.amount;
      const key = t.categoryId ?? null;
      spentBy.set(key, (spentBy.get(key) || 0) + t.amount);
    }
  }

  let incomeExpected = 0;
  const upcoming = [];
  for (const rule of state.recurring) {
    for (const date of pendingInMonth(rule, monthKey, today)) {
      upcoming.push({ rule, date });
      if (rule.type === 'income') incomeExpected += rule.amount;
    }
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));

  const known = new Set(state.categories.map((c) => c.id));
  let uncategorized = 0;
  for (const [key, amount] of spentBy) if (!known.has(key)) uncategorized += amount;

  let allocated = 0;
  let unused = 0;
  let over = 0;
  let unbudgeted = uncategorized;
  let underCount = 0;
  let overCount = 0;
  const categories = state.categories.map((category) => {
    const limit = category.limit || 0;
    const catSpent = spentBy.get(category.id) || 0;
    allocated += limit;
    if (limit > 0) {
      if (catSpent > limit) {
        over += catSpent - limit;
        overCount++;
      } else {
        unused += limit - catSpent;
        if (catSpent < limit) underCount++;
      }
    } else {
      unbudgeted += catSpent;
    }
    return { category, limit, spent: catSpent, left: limit - catSpent };
  });

  // Fraction of the month gone by today: 0 for future months, 1 for past ones.
  let elapsed;
  if (today >= start && today <= end) elapsed = Number(today.slice(8, 10)) / days;
  else if (today > end) elapsed = 1;
  else elapsed = 0;

  return {
    monthKey, start, end, days, elapsed,
    transactions, categories, upcoming,
    income, incomeExpected, incomePlanned: income + incomeExpected,
    spent, allocated, unused, over, unbudgeted, uncategorized, underCount, overCount,
  };
}

/**
 * Slices for the spending chart: one per category with spending, largest first, then any
 * spending with no category (from deleted categories) as a last "Uncategorized" slice.
 */
export function spendingBreakdown(summary) {
  const slices = summary.categories
    .filter((row) => row.spent > 0)
    .map((row) => ({ key: row.category.id, name: row.category.name, amount: row.spent, category: row.category }))
    .sort((a, b) => b.amount - a.amount);
  if (summary.uncategorized > 0) {
    slices.push({ key: '_none', name: 'Uncategorized', amount: summary.uncategorized, category: null });
  }
  return slices;
}
