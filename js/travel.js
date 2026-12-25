// Travel planner: one place per trip for the itinerary, expenses and to-dos.
// Each trip is one record (kind 'trip') in the local 'notes' store.

let C;
export function initTravel(ctx) {
  C = ctx;
}

const CURRENCIES = ['IDR', 'JPY', 'USD', 'SGD', 'MYR', 'THB', 'KRW', 'CNY', 'HKD', 'TWD', 'VND', 'PHP', 'AUD', 'NZD', 'EUR', 'GBP', 'CHF', 'AED', 'SAR', 'TRY', 'INR'];
const CUR_NAMES = { IDR: 'Rp Rupiah', JPY: '¥ Yen', USD: '$ US dollar', SGD: 'S$ Singapore dollar', MYR: 'RM Ringgit', THB: '฿ Baht', KRW: '₩ Won', CNY: '¥ Yuan', HKD: 'HK$ HK dollar', TWD: 'NT$ Taiwan dollar', VND: '₫ Dong', PHP: '₱ Peso', AUD: 'A$ Aussie dollar', NZD: 'NZ$ NZ dollar', EUR: '€ Euro', GBP: '£ Pound', CHF: 'Swiss franc', AED: 'Dirham', SAR: 'Riyal', TRY: 'Lira', INR: '₹ Rupee' };
const curOptions = (sel) => CURRENCIES.map((c) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${c} · ${CUR_NAMES[c]}</option>`).join('');
function rateFor(t, c) {
  if (c === 'IDR') return 1;
  if (c === t.currency && t.rate) return t.rate;
  return (t.rates || {})[c] || null;
}
const TRIP_EMOJIS = ['✈️', '🏝️', '🗼', '🏔️', '🌸', '🏯', '🗽', '🎡', '🏖️', '🚗'];
const COVERS = [
  'linear-gradient(135deg,#257de0,#00b894)', 'linear-gradient(135deg,#f47230,#ee7fac)',
  'linear-gradient(135deg,#6a4ce2,#ee7fac)', 'linear-gradient(135deg,#00b894,#f2a600)',
  'linear-gradient(135deg,#1b64be,#6a4ce2)',
];
const ITEM_TYPES = [['place', '📍', 'Place'], ['food', '🍜', 'Food'], ['activity', '🎟️', 'Activity'],
  ['flight', '✈️', 'Flight'], ['transport', '🚆', 'Transport'], ['stay', '🏨', 'Stay'], ['shop', '🛍️', 'Shopping']];
const EXP_CATS = [['Flights', '✈️'], ['Stay', '🏨'], ['Food', '🍜'], ['Transport', '🚆'], ['Activities', '🎟️'], ['Shopping', '🛍️'], ['Other', '📦']];
const STARTER_TODOS = {
  before: ['Book flights', 'Book where to stay', 'Check visa & passport expiry', 'Buy travel insurance', 'Get a travel card or local cash', 'Get an eSIM or data plan', 'Download offline maps'],
  packing: ['Passport & ID', 'Phone charger & power bank', 'Plug adapter', 'Skincare & toiletries', 'Medicine', 'Comfortable shoes', 'Outfits for each day', 'Sunglasses'],
};

const typeEmoji = (t) => (ITEM_TYPES.find((x) => x[0] === t) || ITEM_TYPES[0])[1];
const catEmoji = (c) => (EXP_CATS.find((x) => x[0] === c) || EXP_CATS[6])[1];
const trips = () => C.state.notes.filter((n) => n.kind === 'trip');
const tripById = (id) => trips().find((t) => t.id === id);
const uid = () => C.db.newId();

async function saveTrip(t) {
  t.updatedAt = Date.now();
  C.state.notes = C.state.notes.filter((n) => n.id !== t.id).concat(t);
  await C.db.put('notes', t);
}

function daysOf(t) {
  const out = [];
  const d = C.fromYmd(t.start);
  const end = C.fromYmd(t.end || t.start);
  while (d <= end && out.length < 60) {
    out.push(C.ymd(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

function status(t) {
  const today = C.today();
  if (today < t.start) {
    const n = Math.round((C.fromYmd(t.start) - C.fromYmd(today)) / 86400000);
    return { kind: 'soon', label: n === 1 ? 'Tomorrow!' : `In ${n} days`, n };
  }
  if (today <= (t.end || t.start)) {
    const day = Math.round((C.fromYmd(today) - C.fromYmd(t.start)) / 86400000) + 1;
    return { kind: 'now', label: `Day ${day} of ${daysOf(t).length}`, n: 0 };
  }
  return { kind: 'past', label: 'Done', n: 0 };
}

/** Rupiah value of an expense, or null if the trip has no exchange rate yet. */
function toIdr(t, e) {
  const r = rateFor(t, e.currency);
  return r ? e.amount * r : null;
}
function spent(t) {
  return (t.expenses || []).reduce((s, e) => s + (toIdr(t, e) || 0), 0);
}
const money = (v, cur) => (cur === 'IDR' ? C.idr(v) : `${cur} ${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`);
const rangeLabel = (t) => {
  const a = C.fromYmd(t.start);
  const b = C.fromYmd(t.end || t.start);
  const o = { day: 'numeric', month: 'short' };
  return `${a.toLocaleDateString('en-GB', o)} – ${b.toLocaleDateString('en-GB', { ...o, year: 'numeric' })}`;
};
const bar = (f, color) => `<div class="pbar"><div style="width:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%;${color ? `background:${color}` : ''}"></div></div>`;

// ---------------------------------------------------------------- Today card

export function todayTravelCard() {
  const t = trips()
    .filter((x) => status(x).kind === 'now' || (status(x).kind === 'soon' && status(x).n <= 90))
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!t) return '';
  const st = status(t);
  const todos = t.todos || [];
  const todayItems = (t.days?.[C.today()] || []).length;
  return `<div class="trip-card tap" style="background:${t.cover || COVERS[0]}" data-action="trip-open" data-id="${t.id}">
    <div class="row"><div style="font-size:40px">${t.emoji || '✈️'}</div>
      <div class="grow"><div class="trip-name">${C.esc(t.name)}</div>
        <div>${st.kind === 'now' ? `${st.label} · ${todayItems} plan${todayItems === 1 ? '' : 's'} today` : `${st.label} · ${rangeLabel(t)}`}</div>
        ${todos.length ? `<div class="small" style="opacity:.9">✅ ${todos.filter((x) => x.done).length}/${todos.length} to-dos done</div>` : ''}</div>
      <span class="trip-count">${st.kind === 'soon' ? st.n : '🌍'}<small>${st.kind === 'soon' ? 'days' : 'now'}</small></span></div>
  </div>`;
}

// ---------------------------------------------------------------- list

export function renderTravel() {
  const t = C.state.tripId && tripById(C.state.tripId);
  if (t) return renderTrip(t);
  const all = trips().sort((a, b) => a.start.localeCompare(b.start));
  const upcoming = all.filter((x) => status(x).kind !== 'past');
  const past = all.filter((x) => status(x).kind === 'past').reverse();
  return `
  <div class="header">
    <h1>Travel ✈️</h1>
    <button class="primary" data-action="trip-new">＋ New trip</button>
  </div>
  ${upcoming.length ? `<div class="trips">${upcoming.map(tripTile).join('')}</div>` : `
    <div class="card empty"><div class="big">🧳</div><p><strong>Where to next?</strong></p>
    <p>Plan a trip with a day-by-day itinerary, a budget and expenses in any currency, plus your to-do and packing list, all in one place.</p>
    <button class="primary" data-action="trip-new">Plan a trip</button></div>`}
  ${past.length ? `<h2>Past trips</h2><div class="list">${past.map((x) => `<div class="item tap" data-action="trip-open" data-id="${x.id}">
    <div style="font-size:26px">${x.emoji || '✈️'}</div><div class="grow"><div><b>${C.esc(x.name)}</b></div><div class="small muted">${rangeLabel(x)}</div></div>
    <div class="amount">${C.idr(spent(x))}</div></div>`).join('')}</div>` : ''}`;
}

function tripTile(t) {
  const st = status(t);
  const s = spent(t);
  const todos = t.todos || [];
  return `<div class="trip-tile tap" data-action="trip-open" data-id="${t.id}">
    <div class="trip-cover" style="background:${t.cover || COVERS[0]}">
      <span class="trip-emoji">${t.emoji || '✈️'}</span>
      <span class="trip-badge">${st.label}</span>
    </div>
    <div style="padding:14px 16px">
      <div class="trip-name">${C.esc(t.name)}</div>
      <div class="small muted">${C.esc(t.destination || '')}${t.destination ? ' · ' : ''}${rangeLabel(t)}</div>
      ${t.budget ? `${bar(s / t.budget, s > t.budget ? 'var(--red)' : '')}<div class="small muted" style="margin-top:4px">${C.idr(s)} of ${C.idr(t.budget)} budget</div>` : ''}
      ${todos.length ? `<div class="small muted">✅ ${todos.filter((x) => x.done).length}/${todos.length} to-dos</div>` : ''}
    </div>
  </div>`;
}

// ---------------------------------------------------------------- trip detail

function renderTrip(t) {
  const st = status(t);
  const sec = C.state.tripSection || 'plan';
  const s = spent(t);
  const todos = t.todos || [];
  const days = daysOf(t);
  const planned = days.reduce((n, d) => n + (t.days?.[d] || []).length, 0);
  return `
  <button class="plain" data-action="trip-back" style="margin:-6px 0 8px -8px">‹ All trips</button>
  <div class="trip-hero" style="background:${t.cover || COVERS[0]}">
    <div class="row" style="align-items:flex-start">
      <div class="grow">
        <div style="font-size:44px;line-height:1">${t.emoji || '✈️'}</div>
        <h1 style="margin:8px 0 2px">${C.esc(t.name)}</h1>
        <div>${C.esc(t.destination || '')}${t.destination ? ' · ' : ''}${rangeLabel(t)}</div>
      </div>
      <div class="trip-hero-actions"><div class="trip-badge big">${st.label}</div>
        <button class="chip" data-action="trip-edit" style="margin-top:10px;background:rgba(255,255,255,.25);color:white">Edit trip</button></div>
    </div>
    <div class="trip-stats">
      <div><b>${days.length}</b><span>days</span></div>
      <div><b>${planned}</b><span>plans</span></div>
      <div><b>${todos.filter((x) => x.done).length}/${todos.length}</b><span>to-dos</span></div>
      <div><b>${C.short(s)}</b><span>${t.budget ? `of ${C.short(t.budget)} budget` : 'spent'}</span></div>
    </div>
  </div>
  <div class="seg trip-tabs" style="margin:14px 0">
    ${[['plan', '🗺️ Itinerary'], ['money', '💸 Expenses'], ['todo', '✅ To-do'], ['notes', '📝 Notes']]
      .map(([k, l]) => `<button data-action="trip-section" data-s="${k}" class="${sec === k ? 'on' : ''}">${l}</button>`).join('')}
  </div>
  ${{ plan: planSection, money: moneySection, todo: todoSection, notes: notesSection }[sec](t)}`;
}

function planSection(t) {
  const days = daysOf(t);
  return days.map((d, i) => {
    const items = (t.days?.[d] || []).slice().sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    const isToday = d === C.today();
    return `<div class="day-card ${isToday ? 'today' : ''}">
      <div class="row"><div class="day-num">Day ${i + 1}</div>
        <div class="grow"><b>${C.fromYmd(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</b>${isToday ? ' <span class="chip on" style="padding:2px 8px">Today</span>' : ''}</div>
        <button class="plain" data-action="plan-add" data-day="${d}">＋ Add</button></div>
      ${items.length ? `<div class="timeline">${items.map((it) => `<div class="tl-item ${it.done ? 'done' : ''}">
        <div class="tl-time">${C.esc(it.time || '')}</div>
        <div class="tl-dot">${typeEmoji(it.type)}</div>
        <div class="grow tap" data-action="plan-edit" data-day="${d}" data-id="${it.id}">
          <div class="tl-title">${C.esc(it.title)}</div>
          ${it.place ? `<div class="small"><a href="https://maps.apple.com/?q=${encodeURIComponent(it.place)}" target="_blank" rel="noopener" data-stop>📍 ${C.esc(it.place)}</a></div>` : ''}
          ${it.note ? `<div class="small muted">${C.esc(it.note)}</div>` : ''}
        </div>
        <input type="checkbox" data-plan-done="${it.id}" data-day="${d}" ${it.done ? 'checked' : ''} aria-label="Done">
      </div>`).join('')}</div>` : '<div class="small muted" style="padding:6px 0 2px">Nothing planned yet. Free day? 😌</div>'}
    </div>`;
  }).join('');
}

function moneySection(t) {
  const all = (t.expenses || []).slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const total = spent(t);
  const byCat = {};
  for (const e of all) byCat[e.category] = (byCat[e.category] || 0) + (toIdr(t, e) || 0);
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  let filter = C.state.expFilter?.[t.id] || '';
  if (filter && !byCat[filter] && !all.some((e) => e.category === filter)) filter = '';
  const exps = filter ? all.filter((e) => e.category === filter) : all;
  const s = filter ? exps.reduce((a, e) => a + (toIdr(t, e) || 0), 0) : total;
  const nights = Math.max(1, daysOf(t).length);
  const missingRate = all.some((e) => toIdr(t, e) == null);
  const spentTile = filter
    ? `<div class="small muted">Spent on ${catEmoji(filter)} ${C.esc(filter)}</div><div class="big">${C.idr(s)}</div>
       <div class="small muted">${total ? Math.round((s / total) * 100) : 0}% of ${C.idr(total)} total · ${exps.length} expense${exps.length === 1 ? '' : 's'}</div>`
    : `<div class="small muted">Spent so far</div>
      ${t.budget ? `<div class="row">${C.ring(s / t.budget, { size: 92, thickness: 10, color: s > t.budget ? 'var(--red)' : 'var(--accent)', label: Math.round((s / t.budget) * 100) + '%', sub: 'budget' })}
        <div><div class="big">${C.idr(s)}</div><div class="small ${s > t.budget ? 'delta-bad' : 'muted'}">${s > t.budget ? `Over by ${C.idr(s - t.budget)}` : `${C.idr(t.budget - s)} left`}</div></div></div>`
        : `<div class="big">${C.idr(s)}</div><div class="small muted">Set a budget in Edit trip to track it.</div>`}`;
  return `
  ${missingRate ? `<div class="banner">Some expenses have no exchange rate yet. Tap one and add its rate so it's counted in rupiah.</div>` : ''}
  ${cats.length > 1 ? `<div class="chips exp-filter" style="margin-bottom:12px"><button class="chip ${filter ? '' : 'on'}" data-action="exp-filter" data-c="">All</button>${cats.map(([c]) => `<button class="chip ${filter === c ? 'on' : ''}" data-action="exp-filter" data-c="${C.esc(c)}">${catEmoji(c)} ${C.esc(c)}</button>`).join('')}</div>` : ''}
  <div class="grid2">
    <div class="tile">${spentTile}</div>
    <div class="tile"><div class="small muted">Per day${filter ? ` on ${C.esc(filter)}` : ''}</div><div class="big">${C.idr(s / nights)}</div>
      ${[...new Set([t.currency, ...Object.keys(t.rates || {})])].filter((c) => c && c !== 'IDR' && rateFor(t, c)).map((c) => `<div class="small muted">1 ${c} = Rp ${Number(rateFor(t, c)).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</div>`).join('')}</div>
  </div>
  ${cats.length ? `<h2>By category</h2><div class="card bars">${cats.map(([c, v]) => `<div class="bar-row tap ${filter && filter !== c ? 'dim' : ''}" data-action="exp-filter" data-c="${filter === c ? '' : C.esc(c)}"><div class="name">${catEmoji(c)} ${C.esc(c)}</div>
    <div class="track"><div class="fill" style="width:${Math.max(2, (v / max) * 100)}%"></div></div><div class="val">${C.short(v)}</div></div>`).join('')}</div>` : ''}
  <div class="row" style="margin:24px 4px 8px"><h2 style="margin:0" class="grow">${filter ? `${C.esc(filter)} expenses` : 'Expenses'}</h2><button class="primary" data-action="exp-add">＋ Add expense</button></div>
  <div class="list">${exps.length ? exps.map((e) => {
    const r = toIdr(t, e);
    return `<div class="item tap" data-action="exp-edit" data-id="${e.id}"><div class="icon">${catEmoji(e.category)}</div>
      <div class="grow"><div class="ellipsis">${C.esc(e.title)}</div><div class="small muted">${C.dayLabel(e.date)} · ${C.esc(e.category)}${e.inMoney ? ' · in Money' : ''}</div></div>
      <div style="text-align:right"><div class="amount">${money(e.amount, e.currency)}</div>${e.currency !== 'IDR' && r != null ? `<div class="small muted">${C.idr(r)}</div>` : ''}</div></div>`;
  }).join('') : '<div class="item muted small">No expenses yet. Add them as you go, in rupiah or the local currency.</div>'}</div>`;
}

function todoSection(t) {
  const todos = t.todos || [];
  const group = (g, title) => {
    const items = todos.filter((x) => (x.group || 'before') === g);
    return `<div class="row" style="margin:20px 4px 8px"><h2 style="margin:0" class="grow">${title}</h2>
      ${items.length ? '' : `<button class="chip" data-action="todo-starter" data-g="${g}">✨ Add suggestions</button>`}</div>
      <div class="card">
        ${items.length ? `${bar(items.filter((x) => x.done).length / items.length)}<div class="habits" style="margin-top:8px">${items.map((x) => `<div class="habit ${x.done ? 'done' : ''}">
          <button class="habit-check" data-action="todo-toggle" data-id="${x.id}">${x.done ? '✓' : ''}</button>
          <div class="grow"><div>${C.esc(x.text)}</div></div>
          <button class="plain small danger" data-action="todo-delete" data-id="${x.id}">✕</button></div>`).join('')}</div>` : ''}
        <div class="row" style="margin-top:8px"><input id="todo-${g}" placeholder="${g === 'packing' ? 'e.g. Swimsuit' : 'e.g. Book airport transfer'}"><button data-action="todo-add" data-g="${g}">Add</button></div>
      </div>`;
  };
  return group('before', '📋 Before the trip') + group('packing', '🧳 Packing list');
}

function notesSection(t) {
  return `<div class="card">
    <label class="field"><span>Booking codes, addresses, contacts, ideas…</span>
    <textarea data-trip-notes="${t.id}" style="min-height:320px" placeholder="Flight: GA 880, booking ABC123&#10;Hotel: …&#10;Must-try food: …">${C.esc(t.notes || '')}</textarea></label>
    <div class="small muted">Saved automatically.</div></div>`;
}

// ---------------------------------------------------------------- sheets

function openTripEditor(t) {
  const form = t ? { ...t } : {
    name: '', destination: '', emoji: '✈️', start: C.today(), end: C.today(), budget: 0, currency: 'IDR', rate: 0,
    cover: COVERS[trips().length % COVERS.length],
  };
  C.openSheet({
    form, trip: t,
    render: () => `${C.sheetHead(t ? 'Edit trip' : 'New trip', '<button class="plain" data-action="close-sheet">Cancel</button>', '<button class="primary" data-action="trip-save">Save</button>')}
      <div class="sheet-body">
        <div class="chips wrap" style="margin-bottom:10px">${TRIP_EMOJIS.map((e) => `<button class="chip ${form.emoji === e ? 'on' : ''}" data-action="trip-emoji" data-e="${e}" style="font-size:22px">${e}</button>`).join('')}</div>
        <label class="field"><span>Trip name</span><input data-t="name" value="${C.esc(form.name)}" placeholder="e.g. Tokyo with the girls"></label>
        <label class="field"><span>Destination</span><input data-t="destination" value="${C.esc(form.destination)}" placeholder="e.g. Tokyo, Japan"></label>
        <div class="row"><label class="field grow"><span>From</span><input type="date" data-t="start" value="${form.start}"></label>
          <label class="field grow"><span>To</span><input type="date" data-t="end" value="${form.end}"></label></div>
        <label class="field"><span>Budget (Rp)</span><input data-t="budget" inputmode="numeric" value="${form.budget ? C.num(form.budget) : ''}" placeholder="optional"></label>
        <div class="row"><label class="field" style="max-width:140px"><span>Local currency</span><select data-t="currency">${curOptions(form.currency)}</select></label>
          ${form.currency !== 'IDR' ? `<label class="field grow"><span>1 ${form.currency} = Rp</span><input data-t="rate" inputmode="decimal" value="${form.rate || ''}" placeholder="today's rate, e.g. from your bank app"></label>` : ''}</div>
        <div class="row" style="gap:8px;margin-bottom:12px">${COVERS.map((c) => `<button data-action="trip-cover" data-c="${c}" style="width:44px;height:44px;border-radius:50%;background:${c};${form.cover === c ? 'outline:3px solid var(--text);outline-offset:2px' : ''}" aria-label="Colour"></button>`).join('')}</div>
        ${t ? '<button class="danger" data-action="trip-delete">Delete trip</button>' : ''}
      </div>`,
  });
}

function openPlanItem(t, day, item) {
  const form = item ? { ...item } : { type: 'place', time: '', title: '', place: '', note: '' };
  C.openSheet({
    form, tripId: t.id, day, item,
    render: () => `${C.sheetHead(item ? 'Edit plan' : 'Add to ' + C.fromYmd(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
      '<button class="plain" data-action="close-sheet">Cancel</button>', '<button class="primary" data-action="plan-save">Save</button>')}
      <div class="sheet-body">
        <div class="chips wrap" style="margin-bottom:10px">${ITEM_TYPES.map(([k, e, l]) => `<button class="chip ${form.type === k ? 'on' : ''}" data-action="plan-type" data-k="${k}">${e} ${l}</button>`).join('')}</div>
        <div class="row"><label class="field" style="max-width:140px"><span>Time</span><input type="time" data-pl="time" value="${form.time}"></label>
          <label class="field grow"><span>What</span><input data-pl="title" value="${C.esc(form.title)}" placeholder="e.g. Shibuya Sky at sunset"></label></div>
        <label class="field"><span>Place or address (opens in Maps)</span><input data-pl="place" value="${C.esc(form.place)}" placeholder="e.g. Shibuya Scramble Square"></label>
        <label class="field"><span>Note</span><input data-pl="note" value="${C.esc(form.note)}" placeholder="Tickets, booking code, what to wear…"></label>
        <label class="field"><span>Day</span><select data-pl="day">${daysOf(t).map((d, i) => `<option value="${d}" ${d === day ? 'selected' : ''}>Day ${i + 1} · ${C.dayLabel(d)}</option>`).join('')}</select></label>
        ${item ? '<button class="danger" data-action="plan-delete">Remove</button>' : ''}
      </div>`,
  });
}

function openExpense(t, e) {
  const inTrip = C.today() >= t.start && C.today() <= (t.end || t.start);
  const form = e ? { ...e } : { title: '', amount: 0, currency: t.currency || 'IDR', category: 'Food', date: inTrip ? C.today() : t.start, addToMoney: false };
  C.openSheet({
    form, tripId: t.id, exp: e,
    render: () => `${C.sheetHead(e ? 'Edit expense' : 'New expense', '<button class="plain" data-action="close-sheet">Cancel</button>', '<button class="primary" data-action="exp-save">Save</button>')}
      <div class="sheet-body">
        <div class="chips wrap" style="margin-bottom:10px">${EXP_CATS.map(([c, em]) => `<button class="chip ${form.category === c ? 'on' : ''}" data-action="exp-cat" data-c="${c}">${em} ${c}</button>`).join('')}</div>
        <label class="field"><span>What</span><input data-ex="title" value="${C.esc(form.title)}" placeholder="e.g. Ramen at Ichiran"></label>
        <div class="row"><label class="field" style="max-width:190px"><span>Currency</span><select data-ex="currency">${curOptions(form.currency)}</select></label>
          <label class="field grow"><span>Amount</span><input data-ex="amount" inputmode="decimal" value="${form.amount || ''}"></label></div>
        ${form.currency !== 'IDR' ? `<label class="field"><span>1 ${form.currency} = Rp</span><input data-ex="rate" inputmode="decimal" value="${form.rate ?? rateFor(t, form.currency) ?? ''}" placeholder="rate from your bank app, e.g. 104.5"></label>` : ''}
        <label class="field"><span>Date</span><input type="date" data-ex="date" value="${form.date}"></label>
        ${e?.inMoney ? '<div class="small muted">Also saved in Money.</div>' : `<label class="row" style="gap:10px;margin:6px 0 14px"><input type="checkbox" data-ex="addToMoney" ${form.addToMoney ? 'checked' : ''}>
          <span>Also add to my Money tab as <b>Travel</b><br><span class="small muted">Skip this if you'll import the same payment from a bank screenshot.</span></span></label>`}
        ${e ? '<button class="danger" data-action="exp-delete">Delete expense</button>' : ''}
      </div>`,
  });
}

// ---------------------------------------------------------------- events

const current = () => tripById(C.state.tripId);

export const travelActions = {
  'trip-new': () => openTripEditor(null),
  'trip-open': (el) => {
    C.state.tab = 'travel';
    C.state.tripId = el.dataset.id;
    C.state.tripSection = status(tripById(el.dataset.id)).kind === 'now' ? 'plan' : C.state.tripSection || 'plan';
    C.render();
    window.scrollTo(0, 0);
  },
  'trip-back': () => { C.state.tripId = null; C.render(); },
  'trip-section': (el) => { C.state.tripSection = el.dataset.s; C.render(); },
  'trip-edit': () => openTripEditor(current()),
  'trip-emoji': (el) => { C.sheet().form.emoji = el.dataset.e; C.renderSheet(); },
  'trip-cover': (el) => { C.sheet().form.cover = el.dataset.c; C.renderSheet(); },
  'trip-save': async () => {
    const { form, trip } = C.sheet();
    if (!form.name.trim()) return C.toast('Name your trip');
    if (form.end < form.start) form.end = form.start;
    const t = { ...(trip || { id: uid(), kind: 'trip', days: {}, expenses: [], todos: [], notes: '', createdAt: Date.now() }), ...form,
      name: form.name.trim(), destination: form.destination.trim(), budget: C.digits(form.budget), rate: Number(String(form.rate).replace(',', '.')) || 0 };
    delete t.form;
    await saveTrip(t);
    C.state.tripId = t.id;
    C.closeSheet();
    C.render();
    if (!trip) C.toast('Trip created. Bon voyage! ✈️');
  },
  'trip-delete': async () => {
    if (!confirm('Delete this trip and everything in it?')) return;
    const t = C.sheet().trip;
    C.state.notes = C.state.notes.filter((n) => n.id !== t.id);
    await C.db.remove('notes', t.id);
    C.state.tripId = null;
    C.closeSheet();
    C.render();
  },

  'plan-add': (el) => openPlanItem(current(), el.dataset.day, null),
  'plan-edit': (el) => {
    if (el.closest('[data-stop]')) return;
    const t = current();
    openPlanItem(t, el.dataset.day, (t.days[el.dataset.day] || []).find((x) => x.id === el.dataset.id));
  },
  'plan-type': (el) => { C.sheet().form.type = el.dataset.k; C.renderSheet(); },
  'plan-save': async () => {
    const sh = C.sheet();
    const t = tripById(sh.tripId);
    const f = sh.form;
    if (!f.title.trim()) return C.toast('What are you doing?');
    const targetDay = f.day || sh.day;
    t.days ||= {};
    if (sh.item) t.days[sh.day] = (t.days[sh.day] || []).filter((x) => x.id !== sh.item.id);
    const item = { id: sh.item?.id || uid(), type: f.type, time: f.time, title: f.title.trim(), place: f.place.trim(), note: f.note.trim(), done: sh.item?.done || false };
    (t.days[targetDay] ||= []).push(item);
    await saveTrip(t);
    C.closeSheet();
    C.render();
  },
  'plan-delete': async () => {
    const sh = C.sheet();
    const t = tripById(sh.tripId);
    t.days[sh.day] = (t.days[sh.day] || []).filter((x) => x.id !== sh.item.id);
    await saveTrip(t);
    C.closeSheet();
    C.render();
  },

  'exp-add': () => openExpense(current(), null),
  'exp-filter': (el) => { C.state.expFilter = { ...(C.state.expFilter || {}), [current().id]: el.dataset.c || '' }; C.render(); },
  'exp-edit': (el) => openExpense(current(), current().expenses.find((x) => x.id === el.dataset.id)),
  'exp-cat': (el) => { C.sheet().form.category = el.dataset.c; C.renderSheet(); },
  'exp-save': async () => {
    const sh = C.sheet();
    const t = tripById(sh.tripId);
    const f = sh.form;
    const amount = Number(String(f.amount).replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) || 0;
    if (!f.title.trim() || !amount) return C.toast('Add what it was and how much');
    const e = { ...(sh.exp || { id: uid(), createdAt: Date.now() }), title: f.title.trim(), amount, currency: f.currency, category: f.category, date: f.date };
    delete e.addToMoney; delete e.rate;
    if (e.currency !== 'IDR' && f.rate != null && String(f.rate).trim() !== '') {
      const r = Number(String(f.rate).replace(',', '.')) || 0;
      if (r) { if (e.currency === t.currency) t.rate = r; else t.rates = { ...(t.rates || {}), [e.currency]: r }; }
    }
    if (!sh.exp && f.addToMoney) {
      const idr = toIdr(t, e);
      if (idr == null) return C.toast(`Add a ${t.currency} rate in Edit trip first`);
      await C.addMoney({ date: e.date, details: `${t.name}: ${e.title}`, amount: Math.round(idr), isIncome: false, category: 'Travel', account: localStorage.getItem('lastAccount') || 'BCA', note: e.currency !== 'IDR' ? money(amount, e.currency) : '' });
      e.inMoney = true;
    }
    t.expenses = (t.expenses || []).filter((x) => x.id !== e.id).concat(e);
    await saveTrip(t);
    C.closeSheet();
    C.render();
    if (t.budget && spent(t) > t.budget) C.toast('Heads up: this trip is over budget');
  },
  'exp-delete': async () => {
    const sh = C.sheet();
    const t = tripById(sh.tripId);
    t.expenses = t.expenses.filter((x) => x.id !== sh.exp.id);
    await saveTrip(t);
    C.closeSheet();
    C.render();
  },

  'todo-add': async (el) => {
    const input = document.getElementById('todo-' + el.dataset.g);
    const text = input.value.trim();
    if (!text) return;
    const t = current();
    (t.todos ||= []).push({ id: uid(), text, group: el.dataset.g, done: false });
    await saveTrip(t);
    C.render();
    document.getElementById('todo-' + el.dataset.g)?.focus();
  },
  'todo-starter': async (el) => {
    const t = current();
    (t.todos ||= []).push(...STARTER_TODOS[el.dataset.g].map((text) => ({ id: uid(), text, group: el.dataset.g, done: false })));
    await saveTrip(t);
    C.render();
  },
  'todo-toggle': async (el) => {
    const t = current();
    const x = t.todos.find((y) => y.id === el.dataset.id);
    x.done = !x.done;
    await saveTrip(t);
    C.render();
    const items = t.todos.filter((y) => (y.group || 'before') === (x.group || 'before'));
    if (x.done && items.every((y) => y.done)) {
      C.confetti();
      C.toast(x.group === 'packing' ? 'All packed! 🧳' : 'Ready to go! ✈️');
    }
  },
  'todo-delete': async (el) => {
    const t = current();
    t.todos = t.todos.filter((y) => y.id !== el.dataset.id);
    await saveTrip(t);
    C.render();
  },
};

export function travelInput(el) {
  const sh = C.sheet();
  if (el.dataset.tripNotes) {
    const t = tripById(el.dataset.tripNotes);
    t.notes = el.value;
    clearTimeout(travelInput.timer);
    travelInput.timer = setTimeout(() => saveTrip(t), 400);
    return true;
  }
  if (!sh?.form) return false;
  if (el.dataset.t) {
    sh.form[el.dataset.t] = el.value;
    if (el.dataset.t === 'budget') { const n = C.digits(el.value); el.value = n ? C.num(n) : ''; }
    return true;
  }
  if (el.dataset.pl) { sh.form[el.dataset.pl] = el.value; return true; }
  if (el.dataset.ex) { sh.form[el.dataset.ex] = el.type === 'checkbox' ? el.checked : el.value; return true; }
  return false;
}

export function travelChange(el) {
  if (el.dataset.planDone) {
    const t = current();
    const it = (t.days[el.dataset.day] || []).find((x) => x.id === el.dataset.planDone);
    it.done = el.checked;
    saveTrip(t).then(C.render);
    return true;
  }
  const sh = C.sheet();
  if (sh?.form && el.dataset.ex === 'currency') { sh.form.currency = el.value; delete sh.form.rate; C.renderSheet(); return true; }
  if (sh?.form && el.dataset.t === 'currency') { sh.form.currency = el.value; C.renderSheet(); return true; }
  if (sh?.form && (el.dataset.t || el.dataset.pl || el.dataset.ex)) {
    const key = el.dataset.t || el.dataset.pl || el.dataset.ex;
    sh.form[key] = el.type === 'checkbox' ? el.checked : el.value;
    return true;
  }
  return false;
}
