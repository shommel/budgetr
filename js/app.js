// Budgetr's screens. Every change goes: update `state` → save() → render().
// The whole screen is re-rendered from state each time; at this size that is instant
// and keeps the code simple.

import * as L from './logic.js';
import { load, save, newId, normalize, defaultState, lastBackup, markBackedUp } from './store.js';
import { COLORS, INCOME_ICON, cssColor, isHex, nextColor, installColorVariables } from './theme.js';
import { CATEGORY_ICONS, svgIcon } from './icons.js';

let state = load();
const ui = {
  tab: 'home',
  month: L.monthOf(L.todayISO()),
  focus: null, // which chart slice is highlighted
};

const TITLES = { home: 'Overview', budget: 'Budget', activity: 'Activity', recurring: 'Recurring' };
const CURRENCIES = ['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'NZD', 'JPY', 'INR', 'MXN', 'CHF'];

// ---------- helpers ----------

const $ = (sel, root = document) => root.querySelector(sel);
const today = () => L.todayISO();
const money = (cents) => L.formatMoney(cents, state.currency);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const clampPct = (n) => Math.max(0, Math.min(100, n));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function categoryById(id) {
  return state.categories.find((c) => c.id === id) || null;
}

function categoryColor(cat) {
  return cssColor(cat?.color);
}

function localDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function monthLabel(monthKey) {
  return localDate(`${monthKey}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function dayLabel(iso) {
  const t = today();
  if (iso === t) return 'Today';
  if (iso === L.addDays(t, -1)) return 'Yesterday';
  if (iso === L.addDays(t, 1)) return 'Tomorrow';
  const opts = { weekday: 'short', month: 'short', day: 'numeric' };
  if (iso.slice(0, 4) !== t.slice(0, 4)) opts.year = 'numeric';
  return localDate(iso).toLocaleDateString(undefined, opts);
}

function shortDate(iso) {
  return localDate(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function currencySymbol() {
  try {
    const parts = new Intl.NumberFormat(undefined, { style: 'currency', currency: state.currency }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? '$';
  } catch {
    return '$';
  }
}

/** A transaction or rule's display name: its note, else its category, else its type. */
function entryName(entry) {
  if (entry.note) return entry.note;
  if (entry.type === 'income') return 'Income';
  return categoryById(entry.categoryId)?.name ?? 'Uncategorized';
}

/** Row marker: the category's icon on a tint of its color (or just its color, if no icon). */
function badge(type, cat) {
  if (type === 'income') return `<span class="badge" style="--cat:var(--good)" aria-hidden="true">${svgIcon(INCOME_ICON)}</span>`;
  const icon = cat?.icon;
  return `<span class="badge${icon ? '' : ' plain'}" style="--cat:${categoryColor(cat)}" aria-hidden="true">${icon ? svgIcon(icon) : ''}</span>`;
}

function signedMoney(entry) {
  return entry.type === 'income' ? `+${money(entry.amount)}` : `−${money(entry.amount)}`;
}

function meter(pct, color, pace) {
  const paceMark = pace != null && pace > 0 && pace < 1 ? `<i class="pace" style="left:${pace * 100}%"></i>` : '';
  return `<div class="meter"><span style="width:${clampPct(pct)}%;background:${color}"></span>${paceMark}</div>`;
}

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function commit() {
  save(state);
  render();
}

// ---------- rendering ----------

function render() {
  if (L.syncRecurring(state, today(), newId)) save(state);
  const s = L.summarize(state, ui.month, today());
  $('#title').textContent = TITLES[ui.tab];
  $('#month-nav').hidden = ui.tab === 'recurring';
  const isNow = ui.month === L.monthOf(today());
  $('#month-label').innerHTML = `${esc(monthLabel(ui.month))}${isNow ? '' : '<small>Back to this month</small>'}`;
  for (const tab of document.querySelectorAll('.tabbar [data-tab]')) {
    tab.setAttribute('aria-current', tab.dataset.tab === ui.tab ? 'page' : 'false');
  }
  $('#view').innerHTML = VIEWS[ui.tab](s);
}

const VIEWS = { home: viewHome, budget: viewBudget, activity: viewActivity, recurring: viewRecurring };

// ----- Overview -----

function viewHome(s) {
  const isNow = s.monthKey === L.monthOf(today());
  const daysLeft = s.days - Number(today().slice(8, 10));
  return [backupCard(), heroCard(s, isNow, daysLeft), statsRow(s), chartCard(s), allocationCard(s, isNow), upcomingCard(s)].join('');
}

/** Nudge to save a backup when there's data and none was saved in the last 14 days. */
function backupCard() {
  if (!state.transactions.length) return '';
  const last = lastBackup();
  const age = last ? L.daysBetween(last, today()) : null;
  if (age != null && age < 14) return '';
  return `<section class="card notice">
    <p class="notice-title">Back up your data</p>
    <p class="muted small">${last ? `Your last backup was ${plural(age, 'day')} ago.` : "You haven't saved a backup yet."} Your budget is stored only on this phone, so save a copy to Files now and then.</p>
    <button type="button" class="btn primary" data-action="export">Save backup</button>
  </section>`;
}

function backupStatus() {
  const last = lastBackup();
  return last ? `Last backup: ${dayLabel(last)}` : 'No backup saved yet';
}

function heroCard(s, isNow, daysLeft) {
  if (s.allocated === 0) {
    return `<section class="card hero">
      <p class="eyebrow">Spent ${isNow ? 'this month' : 'in ' + esc(monthLabel(s.monthKey))}</p>
      <p class="hero-num">${money(s.spent)}</p>
      <p class="muted">Give your categories a monthly amount to see what's left to spend.</p>
      <button type="button" class="btn primary" data-action="tab" data-tab="budget">Set up my budget</button>
    </section>`;
  }
  const left = s.allocated - s.spent;
  const isOver = left < 0;
  return `<section class="card hero">
    <p class="eyebrow">${isOver ? 'Over budget by' : 'Left to spend'}</p>
    <p class="hero-num ${isOver ? 'is-over' : ''}">${money(Math.abs(left))}</p>
    ${meter((s.spent / s.allocated) * 100, isOver ? 'var(--bad)' : 'var(--ink)', isNow ? s.elapsed : null)}
    <p class="muted">${money(s.spent)} spent of ${money(s.allocated)} budgeted${isNow ? ` · ${plural(daysLeft, 'day')} left` : ''}</p>
  </section>`;
}

function statsRow(s) {
  const expected = s.incomeExpected > 0 ? `<small>+${money(s.incomeExpected)} expected</small>` : '<small>&nbsp;</small>';
  return `<section class="stats">
    <div class="card stat"><span>Income</span><b class="good">${money(s.income)}</b>${expected}</div>
    <div class="card stat"><span>Spent</span><b>${money(s.spent)}</b><small>${plural(s.transactions.filter((t) => t.type === 'expense').length, 'expense')}</small></div>
  </section>`;
}

function chartCard(s) {
  const slices = L.spendingBreakdown(s);
  if (!slices.length) {
    return `<section class="card"><h2>Where it went</h2><p class="empty">No spending this month yet. Tap <b>+</b> to add an expense.</p></section>`;
  }
  const total = slices.reduce((sum, x) => sum + x.amount, 0);
  const focus = slices.find((x) => x.key === ui.focus) || null;
  const pct = (amount) => `${Math.round((amount / total) * 100)}%`;
  const legend = slices.map((x) => `
    <button type="button" class="legend-row ${focus && focus !== x ? 'dim' : ''}" data-action="focus" data-key="${esc(x.key)}" aria-pressed="${focus === x}">
      <span class="swatch" style="background:${categoryColor(x.category)}"></span>
      <span class="legend-name">${x.category?.icon ? svgIcon(x.category.icon, 'icon legend-icon') : ''}${esc(x.name)}</span>
      <span class="legend-amt">${money(x.amount)}</span>
      <span class="legend-pct">${pct(x.amount)}</span>
    </button>`).join('');
  const center = focus
    ? `<text x="100" y="92" class="donut-label">${esc(focus.name.length > 16 ? focus.name.slice(0, 15) + '…' : focus.name)}</text>
       <text x="100" y="116" class="donut-value">${esc(money(focus.amount))}</text>
       <text x="100" y="136" class="donut-label">${pct(focus.amount)} of spending</text>`
    : `<text x="100" y="96" class="donut-label">Spent</text>
       <text x="100" y="120" class="donut-value">${esc(money(total))}</text>`;
  return `<section class="card">
    <h2>Where it went</h2>
    <div class="donut-wrap">${donut(slices, total, focus, center)}</div>
    <div class="legend">${legend}</div>
  </section>`;
}

/** Spending donut: one ring segment per slice, separated by a 2px gap. */
function donut(slices, total, focus, center) {
  const cx = 100, cy = 100, r = 78, width = 26;
  const gap = slices.length > 1 ? 2 / r : 0; // 2px gap, in radians
  let angle = -Math.PI / 2;
  const segments = slices.map((x) => {
    const sweep = (x.amount / total) * Math.PI * 2;
    const a0 = angle + gap / 2;
    const a1 = Math.max(a0 + 0.004, angle + sweep - gap / 2);
    angle += sweep;
    const dim = focus && focus !== x ? ' dim' : '';
    const label = `${esc(x.name)}: ${esc(money(x.amount))}`;
    const attrs = `class="seg${dim}" stroke="${categoryColor(x.category)}" data-action="focus" data-key="${esc(x.key)}"`;
    if (slices.length === 1) {
      return `<circle cx="${cx}" cy="${cy}" r="${r}" ${attrs}><title>${label}</title></circle>`;
    }
    const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
    const p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const d = `M${p0[0].toFixed(2)} ${p0[1].toFixed(2)}A${r} ${r} 0 ${large} 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)}`;
    return `<path d="${d}" ${attrs}><title>${label}</title></path>`;
  });
  return `<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="Spending by category; the list below has the numbers">
    <g fill="none" stroke-width="${width}">${segments.join('')}</g>${center}</svg>`;
}

function allocationCard(s, isNow) {
  if (s.allocated === 0) return '';
  const net = s.allocated - s.spent;
  const rows = [
    `<div class="kv"><span>Allocated but not used${isNow ? ' yet' : ''}<small>${plural(s.underCount, 'category', 'categories')} under</small></span><b>${money(s.unused)}</b></div>`,
    `<div class="kv"><span>Overspent<small>${plural(s.overCount, 'category', 'categories')} over</small></span><b class="${s.over ? 'bad' : ''}">${s.over ? '−' : ''}${money(s.over)}</b></div>`,
  ];
  if (s.unbudgeted > 0) {
    rows.push(`<div class="kv"><span>Spent with no budget<small>categories with no amount set</small></span><b>−${money(s.unbudgeted)}</b></div>`);
  }
  rows.push(`<div class="kv total"><span>${net >= 0 ? 'Under budget' : 'Over budget'}</span><b class="${net >= 0 ? 'good' : 'bad'}">${money(Math.abs(net))}</b></div>`);
  return `<section class="card">
    <h2>Allocated vs. used</h2>
    ${rows.join('')}
    <button type="button" class="link-row" data-action="tab" data-tab="budget">See each category <span aria-hidden="true">›</span></button>
  </section>`;
}

function upcomingCard(s) {
  if (!s.upcoming.length) return '';
  const rows = s.upcoming.slice(0, 6).map(({ rule, date }) => `
    <button type="button" class="row" data-action="edit-rule" data-id="${esc(rule.id)}">
      ${badge(rule.type, categoryById(rule.categoryId))}
      <span><span class="row-title">${esc(entryName(rule))}</span><span class="row-sub">${esc(dayLabel(date))}</span></span>
      <span class="row-end ${rule.type === 'income' ? 'good' : ''}">${signedMoney(rule)}</span>
    </button>`).join('');
  const more = s.upcoming.length > 6 ? `<p class="muted small">+${s.upcoming.length - 6} more</p>` : '';
  return `<section class="card"><h2>Coming up this month</h2><div class="list">${rows}</div>${more}</section>`;
}

// ----- Budget -----

function viewBudget(s) {
  const isNow = s.monthKey === L.monthOf(today());
  const toAllocate = s.incomePlanned - s.allocated;
  const plan = s.incomePlanned > 0
    ? `<div class="kv"><span>Income this month${s.incomeExpected ? `<small>includes ${money(s.incomeExpected)} still expected</small>` : ''}</span><b class="good">${money(s.incomePlanned)}</b></div>
       <div class="kv"><span>Allocated to categories</span><b>${money(s.allocated)}</b></div>
       ${meter((s.allocated / s.incomePlanned) * 100, toAllocate < 0 ? 'var(--bad)' : 'var(--ink)')}
       <div class="kv total"><span>${toAllocate >= 0 ? 'Not allocated yet' : 'Allocated more than income'}</span><b class="${toAllocate < 0 ? 'bad' : ''}">${money(Math.abs(toAllocate))}</b></div>`
    : `<div class="kv"><span>Allocated to categories</span><b>${money(s.allocated)}</b></div>
       <p class="muted small">Add your paycheck as repeating income (tap <b>+</b>, choose Income, set Repeats) to see how much is left to allocate.</p>`;

  const rows = s.categories.map((row) => categoryRow(row, isNow ? s.elapsed : null)).join('');
  const uncategorized = s.uncategorized > 0
    ? `<div class="row cat-row static">${badge('expense', null)}<span><span class="row-title">Uncategorized</span><span class="row-sub">From deleted categories</span></span><span class="row-end"><b>${money(s.uncategorized)}</b><small>spent</small></span></div>`
    : '';
  const paceNote = isNow && s.categories.some((r) => r.limit > 0)
    ? '<p class="muted small pace-note"><i class="pace-key"></i> marks how far through the month you are. A bar past it means you are spending faster than planned.</p>'
    : '';

  return `<section class="card"><h2>Plan</h2>${plan}</section>
    <section class="card">
      <h2>Categories</h2>
      <div class="list">${rows}${uncategorized}</div>
      ${paceNote}
      <button type="button" class="btn secondary" data-action="add-category">Add category</button>
    </section>`;
}

function categoryRow(row, pace) {
  const { category, limit, spent, left } = row;
  const color = categoryColor(category);
  let sub;
  let end;
  let bar = '';
  if (limit <= 0) {
    sub = 'No monthly amount set';
    end = `<b>${money(spent)}</b><small>spent</small>`;
  } else {
    sub = `${money(spent)} of ${money(limit)} used`;
    end = left >= 0
      ? `<b>${money(left)}</b><small>left</small>`
      : `<b class="bad">${money(-left)}</b><small class="bad"><span aria-hidden="true">▲</span> over</small>`;
    bar = meter((spent / limit) * 100, left < 0 ? 'var(--bad)' : color, pace);
  }
  return `<button type="button" class="row cat-row" data-action="edit-category" data-id="${esc(category.id)}">
    ${badge('expense', category)}
    <span><span class="row-title">${esc(category.name)}</span><span class="row-sub">${sub}</span></span>
    <span class="row-end">${end}</span>
    ${bar}
  </button>`;
}

// ----- Activity -----

function viewActivity(s) {
  if (!s.transactions.length) {
    return `<section class="card"><p class="empty">Nothing in ${esc(monthLabel(s.monthKey))} yet.<br>Tap <b>+</b> to add an expense or income.</p></section>`;
  }
  const sorted = s.transactions
    .map((t, i) => ({ t, i }))
    .sort((a, b) => b.t.date.localeCompare(a.t.date) || b.i - a.i)
    .map((x) => x.t);
  const groups = [];
  for (const t of sorted) {
    if (groups.at(-1)?.date !== t.date) groups.push({ date: t.date, items: [] });
    groups.at(-1).items.push(t);
  }
  const header = `<section class="stats">
    <div class="card stat"><span>In</span><b class="good">${money(s.income)}</b></div>
    <div class="card stat"><span>Out</span><b>${money(s.spent)}</b></div>
  </section>`;
  return header + groups.map((g) => `
    <h3 class="group-head">${esc(dayLabel(g.date))}</h3>
    <section class="card list tight">${g.items.map(txnRow).join('')}</section>`).join('');
}

function txnRow(t) {
  const cat = t.type === 'expense' ? categoryById(t.categoryId) : null;
  // The title is the note if there is one, else the category; the subtitle fills in the rest.
  const sub = [];
  if (t.note) sub.push(t.type === 'income' ? 'Income' : (cat?.name ?? 'Uncategorized'));
  if (t.recurringId) sub.push('Repeats');
  return `<button type="button" class="row" data-action="edit-txn" data-id="${esc(t.id)}">
    ${badge(t.type, cat)}
    <span><span class="row-title">${esc(entryName(t))}</span>${sub.length ? `<span class="row-sub">${esc(sub.join(' · '))}</span>` : ''}</span>
    <span class="row-end ${t.type === 'income' ? 'good' : ''}">${signedMoney(t)}</span>
  </button>`;
}

// ----- Recurring -----

function viewRecurring() {
  const add = '<button type="button" class="btn primary" data-action="add-rule">Add repeating transaction</button>';
  if (!state.recurring.length) {
    return `<section class="card">
      <p class="empty">Nothing repeating yet.<br>Add your paycheck, rent, subscriptions and other regular bills, and Budgetr will add them on the right dates.</p>
      ${add}
    </section>`;
  }
  let inMonthly = 0;
  let outMonthly = 0;
  for (const r of state.recurring) {
    if (L.nextOccurrence(r) == null) continue; // ended
    if (r.type === 'income') inMonthly += L.monthlyEquivalent(r);
    else outMonthly += L.monthlyEquivalent(r);
  }
  const byNext = (a, b) => (L.nextOccurrence(a) ?? '9999').localeCompare(L.nextOccurrence(b) ?? '9999');
  const section = (title, type) => {
    const rules = state.recurring.filter((r) => r.type === type).sort(byNext);
    if (!rules.length) return '';
    return `<h3 class="group-head">${title}</h3><section class="card list tight">${rules.map(ruleRow).join('')}</section>`;
  };
  return `<section class="card">
      <h2>About per month</h2>
      <div class="kv"><span>Repeating income</span><b class="good">${money(inMonthly)}</b></div>
      <div class="kv"><span>Repeating bills</span><b>${money(outMonthly)}</b></div>
      <div class="kv total"><span>Left after bills</span><b class="${inMonthly - outMonthly < 0 ? 'bad' : ''}">${money(inMonthly - outMonthly)}</b></div>
    </section>
    ${section('Income', 'income')}
    ${section('Expenses', 'expense')}
    ${add}`;
}

function ruleRow(r) {
  const next = L.nextOccurrence(r);
  const when = next ? `Next ${dayLabel(next)}` : 'Ended';
  const cat = r.type === 'expense' ? categoryById(r.categoryId) : null;
  return `<button type="button" class="row ${next ? '' : 'ended'}" data-action="edit-rule" data-id="${esc(r.id)}">
    ${badge(r.type, cat)}
    <span><span class="row-title">${esc(entryName(r))}</span><span class="row-sub">${esc(L.FREQUENCIES[r.frequency])} · ${esc(when)}</span></span>
    <span class="row-end ${r.type === 'income' ? 'good' : ''}">${signedMoney(r)}</span>
  </button>`;
}

// ---------- sheets (pop-up forms) ----------

function openSheet(html, onMount) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="backdrop" data-action="close-sheet"></div>
    <div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  root.classList.add('open');
  document.body.classList.add('sheet-open');
  onMount?.($('.sheet', root));
}

function closeSheet() {
  const root = $('#sheet-root');
  root.classList.remove('open');
  root.innerHTML = '';
  document.body.classList.remove('sheet-open');
  // An update arrived while a form was open: apply it now, after whatever was being saved.
  if (updatePending) setTimeout(applyUpdate, 300);
}

function sheetHead(title) {
  return `<header class="sheet-head">
    <button type="button" class="link" data-action="close-sheet">Cancel</button>
    <h2>${esc(title)}</h2>
    <button type="submit" class="link strong">Save</button>
  </header>`;
}

/**
 * One form for adding/editing a transaction and adding/editing a repeating rule.
 *   openEntry()                 new transaction (can be set to repeat)
 *   openEntry({ txnId })        edit a transaction
 *   openEntry({ newRule: true }) new repeating rule
 *   openEntry({ ruleId })       edit a repeating rule
 */
function openEntry({ txnId, ruleId, newRule } = {}) {
  const txn = txnId ? state.transactions.find((t) => t.id === txnId) : null;
  const rule = ruleId ? state.recurring.find((r) => r.id === ruleId) : null;
  const isRule = Boolean(rule || newRule);
  const isNew = !txn && !rule;
  const src = txn || rule || {};
  const defaultDate = ui.month === L.monthOf(today()) ? today() : `${ui.month}-01`;
  const v = {
    type: src.type ?? 'expense',
    amount: L.centsToInput(src.amount),
    categoryId: src.categoryId ?? null,
    note: src.note ?? '',
    date: txn?.date ?? rule?.startDate ?? (newRule ? today() : defaultDate),
    frequency: rule?.frequency ?? (newRule ? 'monthly' : 'none'),
    endDate: rule?.endDate ?? '',
  };
  const title = isRule ? (isNew ? 'New repeating' : 'Edit repeating') : (isNew ? 'Add' : 'Edit');

  const chips = state.categories.length
    ? state.categories.map((c) => `<label class="chip"><input type="radio" name="categoryId" value="${esc(c.id)}" ${c.id === v.categoryId ? 'checked' : ''}><span>${c.icon ? `<i class="chip-icon" style="color:${categoryColor(c)}">${svgIcon(c.icon)}</i>` : `<i class="dot" style="background:${categoryColor(c)}"></i>`}${esc(c.name)}</span></label>`).join('')
    : '<p class="muted small">No categories yet. Add some on the Budget tab.</p>';

  const freqOptions = Object.entries(L.FREQUENCIES).map(([k, label]) => `<option value="${k}" ${k === v.frequency ? 'selected' : ''}>${label}</option>`).join('');
  const repeatField = txn ? '' : `<label class="field"><span>Repeats</span><select name="frequency">${isRule ? '' : `<option value="none" ${v.frequency === 'none' ? 'selected' : ''}>Never</option>`}${freqOptions}</select></label>`;

  let notes = '';
  if (txn?.recurringId) {
    const parent = state.recurring.find((r) => r.id === txn.recurringId);
    notes = `<p class="muted small">Added by a repeating rule. Changes here only affect this one.</p>
      ${parent ? `<button type="button" class="btn secondary" data-action="edit-rule" data-id="${esc(parent.id)}">Edit the repeating rule</button>` : ''}`;
  }
  if (isRule) {
    notes += `<p class="muted small" data-repeat-only>${isNew ? 'If the start date is in the past, Budgetr adds the dates it already missed. ' : ''}Changes apply to future dates; entries already added stay as they are.</p>`;
  }
  const del = isNew ? '' : `<button type="button" class="btn danger" data-action="${rule ? 'delete-rule' : 'delete-txn'}" data-id="${esc(src.id)}">${rule ? 'Stop repeating' : 'Delete'}</button>`;

  openSheet(`<form class="form" id="entry-form" data-type="${v.type}" data-repeat="${v.frequency}" novalidate>
    ${sheetHead(title)}
    <div class="seg" role="radiogroup" aria-label="Type">
      <label><input type="radio" name="type" value="expense" ${v.type === 'expense' ? 'checked' : ''}><span>Expense</span></label>
      <label><input type="radio" name="type" value="income" ${v.type === 'income' ? 'checked' : ''}><span>Income</span></label>
    </div>
    <label class="amount"><span class="cur">${esc(currencySymbol())}</span><input name="amount" inputmode="decimal" placeholder="0" value="${esc(v.amount)}" autocomplete="off" aria-label="Amount"></label>
    <fieldset class="cats" data-expense-only><legend>Category</legend><div class="chips">${chips}</div></fieldset>
    <label class="field"><span>Note</span><input name="note" maxlength="60" placeholder="${v.type === 'income' ? 'e.g. Paycheck' : "e.g. Trader Joe's"}" value="${esc(v.note)}"></label>
    <label class="field"><span data-repeat-label>${v.frequency === 'none' ? 'Date' : 'Starts'}</span><input type="date" name="date" value="${esc(v.date)}" required></label>
    ${repeatField}
    <label class="field" data-repeat-only><span>Ends <small>(optional)</small></span><input type="date" name="endDate" value="${esc(v.endDate)}"></label>
    ${notes}
    <p class="form-error" role="alert"></p>
    <button type="submit" class="btn primary">Save</button>
    ${del}
  </form>`, (sheet) => {
    const form = $('form', sheet);
    form.addEventListener('change', (e) => {
      if (e.target.name === 'type') {
        form.dataset.type = e.target.value;
        form.elements.note.placeholder = e.target.value === 'income' ? 'e.g. Paycheck' : "e.g. Trader Joe's";
      }
      if (e.target.name === 'frequency') {
        form.dataset.repeat = e.target.value;
        $('[data-repeat-label]', form).textContent = e.target.value === 'none' ? 'Date' : 'Starts';
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      saveEntry(form, { txn, rule, isRule });
    });
    // Size the amount box to its contents so the currency symbol hugs the number.
    const amountInput = form.elements.amount;
    const fit = () => { amountInput.style.width = `${Math.max(1, amountInput.value.length) + 0.6}ch`; };
    amountInput.addEventListener('input', fit);
    fit();
    if (isNew) amountInput.focus();
  });
}

function saveEntry(form, { txn, rule, isRule }) {
  const fd = new FormData(form);
  const f = form.elements;
  const fail = (msg, field) => {
    $('.form-error', form).textContent = msg;
    field?.focus();
  };
  const type = fd.get('type');
  const amount = L.parseAmount(fd.get('amount'));
  const categoryId = type === 'expense' ? fd.get('categoryId') || null : null;
  const note = String(fd.get('note') || '').trim();
  const date = fd.get('date');
  const frequency = txn ? 'none' : fd.get('frequency') || 'none';
  const endDate = frequency !== 'none' && fd.get('endDate') ? fd.get('endDate') : null;

  if (!(amount > 0)) return fail('Enter an amount.', f.amount);
  if (type === 'expense' && !categoryId && state.categories.length) return fail('Pick a category.');
  if (!L.isISODate(date)) return fail('Pick a date.', f.date);
  if (endDate && endDate < date) return fail('The end date is before the start date.', f.endDate);

  if (txn) {
    Object.assign(txn, { type, amount, categoryId, note, date });
    toast('Saved');
  } else if (rule) {
    const scheduleChanged = rule.startDate !== date || rule.frequency !== frequency;
    Object.assign(rule, { type, amount, categoryId, note, frequency, startDate: date, endDate });
    if (scheduleChanged) rule.generatedCount = L.rescheduleCount(rule);
    toast('Repeating transaction updated');
  } else if (frequency !== 'none') {
    state.recurring.push({ id: newId(), type, amount, categoryId, note, frequency, startDate: date, endDate, generatedCount: 0, lastDate: null });
    toast(date <= today() ? 'Added, and set to repeat' : `Set to repeat from ${shortDate(date)}`);
  } else {
    state.transactions.push({ id: newId(), type, amount, categoryId, note, date, recurringId: null });
    toast(type === 'income' ? 'Income added' : 'Expense added');
  }
  if (!isRule && frequency === 'none') ui.month = L.monthOf(date);
  closeSheet();
  commit();
}

function openCategory(id) {
  const cat = id ? categoryById(id) : null;
  const pick = { color: cat?.color ?? nextColor(state.categories), icon: cat ? cat.icon : null };
  const customHex = isHex(pick.color) ? pick.color.toLowerCase() : '#5b8def';
  const colorOpts = COLORS.map((c) => `<button type="button" class="color-opt" data-color="${c.id}" aria-label="${c.name}" style="--opt:var(--k-${c.id})"></button>`).join('');
  const iconOpts = [{ name: '', label: 'No icon', words: 'none' }, ...CATEGORY_ICONS].map((ic) => `<button type="button" class="icon-opt" data-icon="${ic.name}" data-search="${esc(`${ic.label} ${ic.words} ${ic.name}`.toLowerCase())}" aria-label="${esc(ic.label)}" title="${esc(ic.label)}">${ic.name ? svgIcon(ic.name) : '<small>None</small>'}</button>`).join('');

  openSheet(`<form class="form" id="cat-form" novalidate>
    ${sheetHead(cat ? 'Edit category' : 'New category')}
    <div class="cat-preview"><span class="badge big" id="cat-badge" aria-hidden="true"></span><span id="cat-preview-name"></span></div>
    <label class="field"><span>Name</span><input name="name" maxlength="40" placeholder="e.g. Groceries" value="${esc(cat?.name ?? '')}" autocomplete="off"></label>
    <label class="field"><span>Monthly amount</span><input name="limit" inputmode="decimal" placeholder="${esc(currencySymbol())}0" value="${esc(L.centsToInput(cat?.limit ?? 0))}" autocomplete="off"></label>
    <p class="muted small">How much you plan to spend on this each month. Leave it empty to just track spending.</p>
    <h3 class="group-head">Color</h3>
    <div class="card color-grid">
      ${colorOpts}
      <label class="color-opt custom" data-color="custom" style="--opt:${customHex}" title="Custom color"><input type="color" value="${customHex}" aria-label="Custom color"></label>
    </div>
    <label class="field"><span>Hex code</span><input name="hex" maxlength="7" placeholder="#5b8def" value="${isHex(pick.color) ? esc(pick.color) : ''}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <h3 class="group-head">Icon</h3>
    <label class="field"><span>Search</span><input type="search" name="iconSearch" placeholder="e.g. food, pets, bills" autocomplete="off" enterkeyhint="search"></label>
    <div class="card icon-grid">${iconOpts}<p class="muted small icon-none" hidden>No icons match.</p></div>
    <p class="muted small">Icons by <a href="https://lucide.dev" target="_blank" rel="noopener">Lucide</a> (ISC license).</p>
    <p class="form-error" role="alert"></p>
    <button type="submit" class="btn primary">Save</button>
    ${cat ? `<button type="button" class="btn danger" data-action="delete-category" data-id="${esc(cat.id)}">Delete category</button>` : ''}
  </form>`, (sheet) => {
    const form = $('form', sheet);
    const f = form.elements; // (form.name would be the form's own name, not the input)
    const native = $('input[type=color]', sheet);
    const customOpt = $('.color-opt.custom', sheet);
    const error = $('.form-error', form);

    const sync = () => {
      for (const el of sheet.querySelectorAll('.color-opt')) {
        const on = el.dataset.color === 'custom' ? isHex(pick.color) : el.dataset.color === pick.color;
        el.classList.toggle('selected', on);
      }
      for (const el of sheet.querySelectorAll('.icon-opt')) {
        el.classList.toggle('selected', (el.dataset.icon || null) === pick.icon);
      }
      $('.icon-grid', sheet).style.setProperty('--pick', cssColor(pick.color));
      const preview = $('#cat-badge', sheet);
      preview.style.setProperty('--cat', cssColor(pick.color));
      preview.classList.toggle('plain', !pick.icon);
      preview.innerHTML = pick.icon ? svgIcon(pick.icon) : '';
      $('#cat-preview-name', sheet).textContent = f.name.value.trim() || 'New category';
    };
    const useCustom = (hex) => {
      pick.color = hex.toLowerCase();
      native.value = pick.color;
      customOpt.style.setProperty('--opt', pick.color);
      error.textContent = '';
      sync();
    };

    sheet.addEventListener('click', (e) => {
      const color = e.target.closest('button.color-opt');
      if (color) {
        pick.color = color.dataset.color;
        f.hex.value = '';
        sync();
      }
      const icon = e.target.closest('.icon-opt');
      if (icon) {
        pick.icon = icon.dataset.icon || null;
        sync();
      }
    });
    native.addEventListener('input', () => {
      f.hex.value = native.value;
      useCustom(native.value);
    });
    f.hex.addEventListener('input', () => {
      const raw = f.hex.value.trim();
      const hex = raw.startsWith('#') ? raw : `#${raw}`;
      if (isHex(hex)) useCustom(hex);
    });
    f.iconSearch.addEventListener('input', () => {
      const words = f.iconSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      for (const el of sheet.querySelectorAll('.icon-opt')) {
        const match = words.every((w) => el.dataset.search.includes(w));
        el.hidden = !match;
        if (match) shown++;
      }
      $('.icon-none', sheet).hidden = shown > 0;
    });
    // Enter in the search box searches; it shouldn't save the form.
    f.iconSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') e.preventDefault();
    });
    f.name.addEventListener('input', sync);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = f.name.value.trim();
      const rawLimit = f.limit.value.trim();
      const limit = rawLimit === '' ? 0 : L.parseAmount(rawLimit);
      const rawHex = f.hex.value.trim();
      const fail = (msg, field) => { error.textContent = msg; field?.focus(); };
      if (!name) return fail('Give it a name.', f.name);
      if (Number.isNaN(limit)) return fail('The amount should be a number, like 400.', f.limit);
      if (rawHex && !isHex(rawHex.startsWith('#') ? rawHex : `#${rawHex}`)) return fail('A hex code looks like #5b8def (# and 6 characters, 0-9 and a-f).', f.hex);
      const clash = state.categories.find((c) => c.name.toLowerCase() === name.toLowerCase() && c !== cat);
      if (clash) return fail(`You already have a category called ${clash.name}.`, f.name);
      const fields = { name, limit, color: pick.color, icon: pick.icon };
      if (cat) Object.assign(cat, fields);
      else state.categories.push({ id: newId(), ...fields });
      closeSheet();
      commit();
      toast('Category saved');
    });

    sync();
    if (!cat) f.name.focus();
  });
}

function openSettings() {
  const options = CURRENCIES.map((c) => `<option value="${c}" ${c === state.currency ? 'selected' : ''}>${c}</option>`).join('');
  openSheet(`<div class="form">
    <header class="sheet-head"><span></span><h2>Settings</h2><button type="button" class="link strong" data-action="close-sheet">Done</button></header>
    <label class="field"><span>Currency</span><select id="currency">${options}</select></label>
    <h3 class="group-head">Backup</h3>
    <p class="muted small">Your data is stored only on this device. Updating the app keeps it, but deleting the app from your Home Screen erases it, so export a backup now and then (Save to Files works well).</p>
    <p class="muted small"><b id="backup-status">${esc(backupStatus())}</b></p>
    <button type="button" class="btn secondary" data-action="export">Export backup</button>
    <button type="button" class="btn secondary" data-action="import">Import backup</button>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
    <h3 class="group-head">Danger zone</h3>
    <button type="button" class="btn danger" data-action="erase">Erase all data</button>
    <p class="muted small center">Budgetr · data saved on this device</p>
  </div>`, (sheet) => {
    $('#currency', sheet).addEventListener('change', (e) => {
      state.currency = e.target.value;
      commit();
    });
    $('#import-file', sheet).addEventListener('change', (e) => importFile(e.target.files[0]));
  });
}

async function exportData() {
  const json = JSON.stringify({ app: 'budgetr', exportedAt: new Date().toISOString(), data: state }, null, 2);
  const name = `budgetr-backup-${today()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  // On iPhone, the share sheet lets you save to Files, AirDrop it, email it, etc.
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [file], title: 'Budgetr backup' });
      backedUp('Backup saved');
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  backedUp('Backup downloaded');
}

function backedUp(message) {
  markBackedUp(today());
  const status = $('#backup-status');
  if (status) status.textContent = backupStatus();
  render();
  toast(message);
}

async function importFile(file) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const data = normalize(parsed.data ?? parsed);
    const summary = `${plural(data.transactions.length, 'transaction')}, ${plural(data.categories.length, 'category', 'categories')}`;
    if (!confirm(`Replace everything in Budgetr with this backup (${summary})?`)) return;
    state = data;
    closeSheet();
    commit();
    toast('Backup restored');
  } catch (err) {
    alert(err instanceof SyntaxError ? "That file isn't a Budgetr backup." : err.message);
  }
}

// ---------- actions ----------

const ACTIONS = {
  tab(el) {
    ui.tab = el.dataset.tab;
    ui.focus = null;
    render();
    window.scrollTo(0, 0);
  },
  month(el) {
    ui.month = L.shiftMonth(ui.month, Number(el.dataset.delta));
    ui.focus = null;
    render();
  },
  'month-now'() {
    ui.month = L.monthOf(today());
    render();
  },
  focus(el) {
    ui.focus = ui.focus === el.dataset.key ? null : el.dataset.key;
    render();
  },
  add: () => openEntry(),
  'add-rule': () => openEntry({ newRule: true }),
  'edit-txn': (el) => openEntry({ txnId: el.dataset.id }),
  'edit-rule': (el) => openEntry({ ruleId: el.dataset.id }),
  'add-category': () => openCategory(null),
  'edit-category': (el) => openCategory(el.dataset.id),
  settings: openSettings,
  'close-sheet': closeSheet,
  'delete-txn'(el) {
    if (!confirm('Delete this transaction?')) return;
    state.transactions = state.transactions.filter((t) => t.id !== el.dataset.id);
    closeSheet();
    commit();
    toast('Deleted');
  },
  'delete-rule'(el) {
    if (!confirm('Stop repeating this? Entries already added will stay.')) return;
    state.recurring = state.recurring.filter((r) => r.id !== el.dataset.id);
    closeSheet();
    commit();
    toast('Stopped repeating');
  },
  'delete-category'(el) {
    const cat = categoryById(el.dataset.id);
    const used = state.transactions.filter((t) => t.categoryId === cat.id).length;
    const warning = used ? ` Its ${plural(used, 'expense')} will become Uncategorized.` : '';
    if (!confirm(`Delete ${cat.name}?${warning}`)) return;
    for (const item of [...state.transactions, ...state.recurring]) {
      if (item.categoryId === cat.id) item.categoryId = null;
    }
    state.categories = state.categories.filter((c) => c !== cat);
    closeSheet();
    commit();
    toast('Category deleted');
  },
  export: exportData,
  import: () => $('#import-file').click(),
  erase() {
    if (!confirm('Erase all Budgetr data on this device? This cannot be undone. Export a backup first if you might want it.')) return;
    state = defaultState();
    closeSheet();
    commit();
    toast('All data erased');
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && ACTIONS[el.dataset.action]) ACTIONS[el.dataset.action](el);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#sheet-root').classList.contains('open')) closeSheet();
});

// Re-check repeating transactions when the app comes back to the foreground (e.g. next day).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !$('#sheet-root').classList.contains('open')) render();
});

// Keep in step if Budgetr is open in two tabs and the other one saves.
window.addEventListener('storage', () => {
  state = load();
  render();
});

installColorVariables();
// Draw the header and tab bar icons (index.html marks where they go).
for (const el of document.querySelectorAll('[data-ui-icon]')) el.outerHTML = svgIcon(el.dataset.uiIcon);
render();

// Offline support. Service workers need https or localhost.
// ---------- updates & offline support ----------
// The service worker (sw.js) keeps a copy of the app for offline use. When a new version is
// published, it takes over and the app reloads itself to show it, unless a form is open,
// in which case it waits until the form closes so nothing being typed is lost.

let updatePending = false;

function applyUpdate() {
  if ($('#sheet-root').classList.contains('open')) {
    updatePending = true;
    return;
  }
  sessionStorage.setItem('budgetr:updated', '1');
  location.reload();
}

if (sessionStorage.getItem('budgetr:updated')) {
  sessionStorage.removeItem('budgetr:updated');
  toast('Budgetr updated');
}

// Service workers need https or localhost.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadWorker = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // On the very first visit the worker takes over a page that's already current.
    if (hadWorker) applyUpdate();
  });
  navigator.serviceWorker.register('./sw.js')
    .then((registration) => {
      // Home Screen apps are rarely restarted, so look for an update whenever it's reopened.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      });
    })
    .catch((err) => console.warn('Service worker not registered', err));
}
navigator.storage?.persist?.().catch(() => {});
