import * as db from './db.js';
import { parse, detectBank, normalize } from './parser.js';
import { categoriesFor, suggestCategory, learningKey, iconFor } from './categorizer.js';
import { readLines } from './ocr.js';
import { initPages, pageActions, pageInput, pageChange, renderGoals, renderGlow, renderMindset, prepareGlow, prepareMindset, todayResolutionsCard, todayReviewCard, habitSummary, openReview as openMonthReview, renderReviews, reviewInput, GOAL_YEAR } from './pages.js';
import { initTravel, renderTravel, todayTravelCard, travelActions, travelInput, travelChange } from './travel.js';
import { spendCalendar, yearPixels, donut, ring, countUp, confetti, MOOD_COLORS, SERIES } from './visuals.js';

const VERSION = '1.6';
const BANKS = ['BCA', 'OCBC', 'Jago', 'Cash', 'Other'];
const PLATFORMS = ['Stockbit', 'Gotrade', 'Pluang', 'Binance', 'MEXC'];
const MOODS = [['😞', 'Rough'], ['🙁', 'Low'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];
const TAGS = ['Personal', 'Growth', 'Career', 'Money', 'Health', 'Relationships', 'Gratitude'];
const PROMPTS = [
  'What went well today?',
  'What drained my energy today, and what gave me energy?',
  'What am I grateful for right now?',
  'What did I learn today?',
  'What is one thing I want to remember about today?',
  "What's on my mind that I haven't said out loud?",
  'What progress did I make in my career this week?',
  'What would make tomorrow a good day?',
  'Did I spend money on something that made me happy? Something I regret?',
  'Who did I connect with today?',
  'What am I avoiding, and why?',
  'How did I take care of myself today?',
  "What skill do I want to get better at, and what's my next small step?",
  'If this week were a chapter in my life, what would it be called?',
  'What would future me thank me for doing this month?',
];

// ---------- State ----------

const state = {
  money: [],
  rules: [],
  diary: [],
  investments: [],
  goals: [],
  habits: [],
  checks: [],
  notes: [],
  goalArea: null,
  tripId: null,
  tripSection: 'plan',
  hardLevel: 1,
  tab: localStorage.getItem('tab') || 'today',
  month: monthKey(new Date()),
  catFilter: null,
  diarySearch: '',
  diaryTag: null,
  calDay: null,
  pixelYear: new Date().getFullYear(),
  pixelDay: null,
  invSel: null,
};
let sheet = null; // { render(), ...data } for the open panel

// ---------- Helpers ----------

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const idr = (n) => 'Rp ' + nf.format(Math.round(n || 0));
const signedIdr = (n) => (n < 0 ? '−' : '+') + idr(Math.abs(n));
const num = (n) => nf.format(Math.round(n || 0));
function short(n) {
  const v = Math.abs(n);
  if (v >= 1e9) return (n / 1e9).toFixed(1) + ' M';
  if (v >= 1e6) return (n / 1e6).toFixed(1) + ' jt';
  if (v >= 1e3) return Math.round(n / 1e3) + ' rb';
  return String(Math.round(n));
}
function pad(n) {
  return String(n).padStart(2, "0");
}
function ymd(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const today = () => ymd(new Date());
function fromYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
function monthKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
const monthLabel = (key) =>
  fromYmd(key + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const dayLabel = (s) =>
  fromYmd(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const longDay = (s) =>
  fromYmd(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const digits = (s) => Number(String(s).replace(/[^\d]/g, '')) || 0;
const randomPrompt = (not) => {
  const options = PROMPTS.filter((p) => p !== not);
  return options[Math.floor(Math.random() * options.length)];
};
const learnedMap = () => Object.fromEntries(state.rules.map((r) => [r.keyword, r.category]));

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 2600);
}

function options(list, selected) {
  return list.map((v) => `<option value="${esc(v)}"${v === selected ? ' selected' : ''}>${esc(v)}</option>`).join('');
}
function categoryOptions(isIncome, selected) {
  return categoriesFor(isIncome)
    .map((c) => `<option value="${esc(c)}"${c === selected ? ' selected' : ''}>${iconFor(c)} ${esc(c)}</option>`)
    .join('');
}

async function saveFile(name, mime, content) {
  const file = new File([content], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Simple line chart. points: [{x: number, y: number}] */
function lineChart(points, { height = 160, yLabels = short, yMin, yMax, yTicks, xLabel } = {}) {
  if (points.length < 2) return '';
  const W = 600, H = height, L = 48, R = 12, T = 10, B = 22;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = yMin ?? Math.min(...ys), y1 = yMax ?? Math.max(...ys);
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const sx = (x) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const area = `${path} L${sx(x1)},${H - B} L${sx(x0)},${H - B} Z`;
  const ticks = yTicks || [y0, (y0 + y1) / 2, y1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">
    ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}" stroke="var(--line)"/>
      <text x="${L - 6}" y="${sy(t) + 4}" text-anchor="end">${esc(yLabels(t))}</text>`).join('')}
    <path d="${area}" fill="var(--accent)" opacity="0.12"/>
    <path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
    ${points.map((p) => `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="3.5" fill="var(--accent)"/>`).join('')}
    ${xLabel ? `<text x="${L}" y="${H - 4}">${esc(xLabel(x0))}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${esc(xLabel(x1))}</text>` : ''}
  </svg>`;
}

// ---------- Rendering ----------

function render() {
  localStorage.setItem('tab', state.tab);
  const tabKey = ['invest', 'settings', 'more'].includes(state.tab) ? 'more' : state.tab;
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === tabKey);
  document.body.dataset.page = state.tab;
  const view = $('#view');
  view.innerHTML = { today: renderToday, money: renderMoney, diary: renderDiary, goals: renderGoals, travel: renderTravel, glow: renderGlow, mindset: renderMindset, more: renderMore, invest: renderInvest, settings: renderSettings }[state.tab]();
  countUp(view, (v, sign) => (sign ? signedIdr(v) : idr(v)));
  if (state.tab === 'settings') fillStorageInfo();
}

function renderSheet() {
  const root = $('#sheet-root');
  if (!sheet) {
    root.innerHTML = '';
    document.body.style.overflow = '';
    return;
  }
  const scroll = $('.sheet-body', root)?.scrollTop || 0;
  root.innerHTML = `<div class="sheet-backdrop"><div class="sheet">${sheet.render()}</div></div>`;
  const body = $('.sheet-body', root);
  if (body) body.scrollTop = scroll;
  document.body.style.overflow = 'hidden';
}
function openSheet(s) {
  sheet = s;
  renderSheet();
  $('.sheet-body')?.scrollTo(0, 0);
}
function closeSheet() {
  const s = sheet;
  sheet = null;
  renderSheet();
  s?.onClose?.();
}
const sheetHead = (title, left = '<button class="plain" data-action="close-sheet">Close</button>', right = '<span style="width:60px"></span>') =>
  `<div class="sheet-head">${left}<h3>${esc(title)}</h3>${right}</div>`;

// ---------- More ----------

function renderMore() {
  return `<h1>More</h1>
  <div class="grid2">
    <div class="tile tap" data-action="go-tab" data-tab="invest"><div style="font-size:32px">📈</div><b>Investments</b><div class="small muted">Stockbit, Gotrade, Pluang, Binance, MEXC</div></div>
    <div class="tile tap" data-action="go-tab" data-tab="settings"><div style="font-size:32px">⚙️</div><b>Settings</b><div class="small muted">PIN, backup, your name and budget</div></div>
  </div>
  <h2>Monthly reviews</h2>
  ${renderReviews()}`;
}

// ---------- Today ----------

function promptOfDay() {
  const d = new Date();
  const dayOfYear = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
  return PROMPTS[dayOfYear % PROMPTS.length];
}
const sumOut = (list) => list.filter((e) => !e.isIncome).reduce((s, e) => s + e.amount, 0);

function renderToday() {
  const name = localStorage.getItem('name');
  const h = new Date().getHours();
  const greet = h < 11 ? 'Good morning' : h < 15 ? 'Good afternoon' : h < 19 ? 'Good evening' : 'Good night';
  const todayEntry = state.diary.filter((e) => e.date === today()).pop();
  const month = monthKey(new Date());
  const dayNum = new Date().getDate();
  const spent = sumOut(state.money.filter((e) => e.date.startsWith(month)));
  const spentPrev = sumOut(state.money.filter((e) => e.date.startsWith(prevMonthKey(month)) && Number(e.date.slice(8)) <= dayNum));
  const diff = spentPrev ? ((spent - spentPrev) / spentPrev) * 100 : null;
  const budget = Number(localStorage.getItem('budget') || 0);
  const byCat = Object.entries(monthTotals(month)).sort((a, b) => b[1] - a[1]);
  const plats = platforms();
  const invTotal = plats.reduce((s, p) => s + (latest(p)?.value || 0), 0);
  const snapDays = [...new Set(state.investments.map((x) => x.date))].sort();
  const invPrev = snapDays.length >= 2 ? plats.reduce((s, p) => s + (latest(p, snapDays[snapDays.length - 2])?.value || 0), 0) : null;
  const invDiff = invPrev ? ((invTotal - invPrev) / invPrev) * 100 : null;
  const invGain = gainNow(plats);
  const moods = moodByDay();
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    week.push({ key: ymd(d), label: d.toLocaleDateString('en-GB', { weekday: 'narrow' }), mood: moods[ymd(d)] });
  }
  const now = new Date();
  const md = `-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const memory = state.diary.find((e) => e.date.endsWith(md) && !e.date.startsWith(String(now.getFullYear())) && e.text.trim());
  const n = streak();

  return `
  <div class="hero">
    <h1>${greet}${name ? ', ' + esc(name) : ''} ${h < 19 ? '☀️' : '🌙'}</h1>
    <div class="sub">${longDay(today())}</div>
    <div style="margin-top:14px;font-weight:600">How are you feeling today?</div>
    <div class="moods">${MOODS.map(([f, l], i) => `<button data-action="checkin" data-mood="${i + 1}" class="${todayEntry?.mood === i + 1 ? 'on' : ''}"><span>${f}</span>${l}</button>`).join('')}</div>
    ${todayEntry ? `<div style="margin-top:12px"><button data-action="open-diary" data-id="${todayEntry.id}" style="background:rgba(255,255,255,.95);color:var(--accent)">${todayEntry.text.trim() ? 'Continue writing →' : 'Add a few words →'}</button></div>` : ''}
  </div>

  ${todayTravelCard() ? `<div style="margin-top:12px">${todayTravelCard()}</div>` : ''}
  <div style="margin-top:12px">${todayResolutionsCard()}</div>
  ${todayReviewCard() ? `<div style="margin-top:12px">${todayReviewCard()}</div>` : ''}

  <div class="grid2" style="margin-top:12px">
    <div class="tile tap glow-tile" data-action="go-tab" data-tab="glow">
      <div class="small">💖 Glow today</div>
      <div class="big">${habitSummary('glow').done}/${habitSummary('glow').total}</div>
      <div class="small">${habitSummary('glow').done === habitSummary('glow').total && habitSummary('glow').total ? 'All glowed up ✨' : 'Self-care checklist'}</div>
    </div>
    <div class="tile tap mind-tile" data-action="go-tab" data-tab="mindset">
      <div class="small">💪 Non-negotiables</div>
      <div class="big">${habitSummary('mindset').done}/${habitSummary('mindset').total}</div>
      <div class="small">${habitSummary('mindset').streak ? `🔥 ${habitSummary('mindset').streak}-day perfect streak` : 'Stay disciplined today'}</div>
    </div>
  </div>

  <div class="grid2" style="margin-top:12px">
    <div class="tile tap" data-action="go-tab" data-tab="diary">
      <div class="small muted">Writing streak</div>
      <div class="streak">${n ? '<span class="flame">🔥</span> ' : '✨ '}${n} <span class="small muted" style="font-weight:400">day${n === 1 ? '' : 's'}</span></div>
      <div class="week">${week.map((d) => `<div class="d"><b style="${d.mood ? `background:${MOOD_COLORS[d.mood - 1]}` : ''}">${d.mood ? MOODS[d.mood - 1][0] : ''}</b>${d.label}</div>`).join('')}</div>
    </div>
    <div class="tile tap" data-action="go-tab" data-tab="money">
      <div class="small muted">Spent in ${new Date().toLocaleDateString('en-GB', { month: 'long' })}</div>
      ${budget ? `<div class="row">${ring(spent / budget, { size: 92, thickness: 10, color: spent > budget ? 'var(--red)' : spent / budget > 0.85 ? 'var(--serious)' : 'var(--accent)', label: Math.round((spent / budget) * 100) + '%', sub: 'budget' })}
        <div><div class="big" data-count="${spent}">${idr(spent)}</div><div class="small muted">${idr(Math.max(0, budget - spent))} left</div></div></div>`
        : `<div class="big" data-count="${spent}">${idr(spent)}</div>`}
      <div class="small">${diff == null ? '<span class="muted">Import a few screenshots to compare months.</span>'
        : `<span class="${diff > 0 ? 'delta-bad' : 'delta-good'}">${diff > 0 ? '▲' : '▼'} ${Math.abs(Math.round(diff))}%</span> <span class="muted">vs. this time last month</span>`}</div>
      ${byCat[0] ? `<div class="small muted">Biggest: ${iconFor(byCat[0][0])} ${esc(byCat[0][0])} (${short(byCat[0][1])})</div>` : ''}
    </div>
  </div>

  <div class="card" style="margin-top:12px">
    <div class="small muted">Today's question</div>
    <div class="quote" style="margin:6px 0 12px">“${esc(promptOfDay())}”</div>
    <button class="primary" data-action="answer-prompt">✏️ Write about it</button>
  </div>

  <div class="grid2" style="margin-top:12px">
    <div class="tile tap" data-action="go-tab" data-tab="invest">
      <div class="small muted">Investments</div>
      <div class="big" data-count="${invTotal}">${idr(invTotal)}</div>
      <div class="small">${invGain?.pct != null ? `<span class="${invGain.gain >= 0 ? 'delta-good' : 'delta-bad'}">${invGain.gain >= 0 ? '▲' : '▼'} ${pctTxt(invGain.pct)}</span> <span class="muted">${signed(invGain.gain)} overall</span>`
        : invDiff == null ? '<span class="muted">Update your values monthly to see the trend.</span>'
        : `<span class="${invDiff >= 0 ? 'delta-good' : 'delta-bad'}">${invDiff >= 0 ? '▲' : '▼'} ${Math.abs(invDiff).toFixed(1)}%</span> <span class="muted">since last update</span>`}</div>
    </div>
    ${memory ? `<div class="tile tap" data-action="open-diary" data-id="${memory.id}">
      <div class="small muted">On this day, ${memory.date.slice(0, 4)}</div>
      <div>${MOODS[memory.mood - 1][0]} ${esc(memory.text.trim().slice(0, 140))}${memory.text.trim().length > 140 ? '…' : ''}</div>
    </div>` : `<label class="tile tap">
      <div class="small muted">Quick add</div>
      <div><b>📷 Import bank screenshots</b></div>
      <div class="small muted">BCA, OCBC or Jago. Read on your iPad.</div>
      <input type="file" accept="image/*" multiple hidden data-change="import-files">
    </label>`}
  </div>`;
}

const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];
function celebrate() {
  const n = streak();
  const done = Number(localStorage.getItem('celebrated') || 0);
  const isFirst = state.diary.length === 1 && !localStorage.getItem('celebratedFirst');
  if (isFirst) {
    localStorage.setItem('celebratedFirst', '1');
    confetti();
    toast('Your first entry. Welcome to Reflect ✨');
  } else if (MILESTONES.includes(n) && n > done) {
    localStorage.setItem('celebrated', String(n));
    confetti();
    toast(`🔥 ${n}-day streak! Keep it up`);
  }
}

// ---------- Money ----------

function monthEntries() {
  return state.money.filter((e) => e.date.startsWith(state.month));
}

function monthTotals(key) {
  const out = {};
  for (const e of state.money) if (!e.isIncome && e.date.startsWith(key)) out[e.category] = (out[e.category] || 0) + e.amount;
  return out;
}
function prevMonthKey(key) {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 2, 1));
}

function renderMoney() {
  const entries = monthEntries();
  const moneyIn = entries.filter((e) => e.isIncome).reduce((s, e) => s + e.amount, 0);
  const moneyOut = entries.filter((e) => !e.isIncome).reduce((s, e) => s + e.amount, 0);
  const byCat = monthTotals(state.month);
  const lastMonth = monthTotals(prevMonthKey(state.month));
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  let visible = state.catFilter ? entries.filter((e) => e.category === state.catFilter) : entries;
  if (state.calDay) visible = visible.filter((e) => e.date === state.calDay);
  const days = {};
  for (const e of visible) (days[e.date] ||= []).push(e);
  const dayKeys = Object.keys(days).sort().reverse();
  const isCurrentMonth = state.month >= monthKey(new Date());
  const spentByDay = {};
  for (const e of entries) if (!e.isIncome) spentByDay[e.date] = (spentByDay[e.date] || 0) + e.amount;
  const budget = Number(localStorage.getItem('budget') || 0);
  const used = budget ? moneyOut / budget : 0;
  const [yy, mm] = state.month.split('-').map(Number);
  const daysInMonth = new Date(yy, mm, 0).getDate();
  const daysLeft = isCurrentMonth ? daysInMonth - new Date().getDate() + 1 : 0;

  return `
  <div class="header">
    <h1>Money</h1>
    <button data-action="add-entry">＋ Add</button>
    <label class="button primary">📷 Import screenshots
      <input type="file" accept="image/*" multiple hidden data-change="import-files">
    </label>
  </div>
  <div class="monthnav">
    <button class="plain" data-action="month" data-by="-1">‹ Prev</button>
    <strong>${monthLabel(state.month)}</strong>
    <button class="plain" data-action="month" data-by="1" ${isCurrentMonth ? 'disabled' : ''}>Next ›</button>
  </div>
  <div class="stats">
    <div class="card stat"><div class="label">Money in</div><div class="value in" data-count="${moneyIn}">${idr(moneyIn)}</div></div>
    <div class="card stat"><div class="label">Money out</div><div class="value" data-count="${moneyOut}">${idr(moneyOut)}</div></div>
    <div class="card stat"><div class="label">Left over</div><div class="value" style="color:${moneyIn >= moneyOut ? 'var(--green)' : 'var(--orange)'}" data-count="${moneyIn - moneyOut}" data-sign="1">${signedIdr(moneyIn - moneyOut)}</div></div>
  </div>
  ${budget ? `
    <h2>Monthly budget</h2>
    <div class="card row wrap" style="gap:20px">
      ${ring(used, { color: used > 1 ? 'var(--red)' : used > 0.85 ? 'var(--serious)' : 'var(--accent)', label: Math.round(used * 100) + '%', sub: 'of budget' })}
      <div class="grow">
        <div><strong>${idr(moneyOut)}</strong> <span class="muted">of ${idr(budget)}</span></div>
        <div class="small" style="margin-top:4px">${used > 1 ? `⚠️ Over budget by ${idr(moneyOut - budget)}`
          : used > 0.85 ? `⚠️ Almost there: ${idr(budget - moneyOut)} left`
          : `✅ ${idr(budget - moneyOut)} left`}${daysLeft && used <= 1 ? `, about <b>${idr((budget - moneyOut) / daysLeft)}</b> a day for the next ${daysLeft} days` : ''}</div>
      </div>
    </div>` : ''}
  ${entries.length ? `
    <h2>Spending by day</h2>
    <div class="card">
      ${spendCalendar(state.month, spentByDay, { selected: state.calDay, fmt: idr })}
      <div class="small" style="margin-top:6px">${state.calDay
        ? `${dayLabel(state.calDay)}: <b>${idr(spentByDay[state.calDay] || 0)}</b> spent. <a href="#" data-action="cal-day" data-day="">Show the whole month</a>`
        : '<span class="muted">Tap a day to see what you spent.</span>'}</div>
    </div>` : ''}
  ${cats.length ? `
    <h2>Where your money went</h2>
    <div class="card bars">
      ${cats.map(([c, v]) => {
        const before = lastMonth[c] || 0;
        const delta = before ? ((v - before) / before) * 100 : null;
        return `
        <div class="bar-row ${state.catFilter === c ? 'on' : ''}" data-action="cat-filter" data-cat="${esc(c)}">
          <div class="name">${iconFor(c)} ${esc(c)}</div>
          <div class="track"><div class="fill" style="width:${Math.max(2, (v / max) * 100)}%"></div></div>
          <div class="val">${short(v)}${delta == null ? '' : `<span class="vs ${delta > 0 ? 'delta-bad' : 'delta-good'}">${delta > 0 ? '▲' : '▼'}${Math.abs(Math.round(delta))}%</span>`}</div>
        </div>`;
      }).join('')}
      <div class="small muted" style="margin-top:6px">${state.catFilter ? `Showing only ${esc(state.catFilter)}. <a href="#" data-action="cat-filter" data-cat="">Show all</a>` : 'Tap a category to see only those transactions. ▲▼ compares with last month.'}</div>
    </div>` : ''}
  ${!entries.length ? `
    <div class="card empty" style="margin-top:20px">
      <div class="big">📷</div>
      <p><strong>No transactions in ${monthLabel(state.month)}</strong></p>
      <p>Tap <b>Import screenshots</b> and pick screenshots of your transaction list from BCA, OCBC or Jago. Or tap <b>＋ Add</b> to type one in.</p>
    </div>` : ''}
  ${dayKeys.map((d) => `
    <h2>${dayLabel(d)}</h2>
    <div class="list">
      ${days[d].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map(entryRow).join('')}
    </div>`).join('')}
  `;
}

function entryRow(e) {
  return `<div class="item tap" data-action="edit-entry" data-id="${e.id}">
    <div class="icon">${iconFor(e.category)}</div>
    <div class="grow">
      <div class="ellipsis">${esc(e.details)}</div>
      <div class="small muted ellipsis">${esc(e.category)} · ${esc(e.account)}${e.note ? ' · ' + esc(e.note) : ''}</div>
    </div>
    <div class="amount ${e.isIncome ? 'in' : 'out'}">${signedIdr(e.isIncome ? e.amount : -e.amount)}</div>
  </div>`;
}

// ----- Screenshot import -----

async function importFiles(files) {
  if (!files.length) return;
  if (typeof Tesseract === 'undefined') {
    toast('The screenshot reader is still loading. Try again in a moment.');
    return;
  }
  const progress = { i: 0, n: files.length, status: 'Starting…', pct: 0 };
  openSheet({
    render: () => `${sheetHead('Reading screenshots', '<span style="width:60px"></span>')}
      <div class="sheet-body">
        <p><strong>Screenshot ${Math.min(progress.i + 1, progress.n)} of ${progress.n}</strong></p>
        <p class="muted small">${esc(progress.status)}</p>
        <div class="progress"><div style="width:${Math.round(progress.pct * 100)}%"></div></div>
        <p class="muted small" style="margin-top:16px">Everything is read here on your iPad. The very first time, the reader needs a moment to load.</p>
      </div>`,
  });
  const update = () => {
    const bar = $('#sheet-root .progress > div');
    const label = $('#sheet-root .sheet-body p.muted');
    if (bar) bar.style.width = Math.round(progress.pct * 100) + '%';
    if (label) label.textContent = progress.status;
  };

  const allLines = [];
  let rows = [];
  const fallbackAccount = localStorage.getItem('lastAccount') || 'BCA';
  try {
    for (let i = 0; i < files.length; i++) {
      progress.i = i;
      progress.pct = 0;
      renderSheet();
      const lines = await readLines(files[i], (m) => {
        progress.status = {
          'loading tesseract core': 'Loading the reader…',
          'initializing tesseract': 'Getting ready…',
          'loading language traineddata': 'Loading Indonesian and English…',
          'initializing api': 'Getting ready…',
          'recognizing text': 'Reading text…',
        }[m.status] || progress.status;
        progress.pct = m.status === 'recognizing text' ? m.progress : progress.pct;
        update();
      });
      allLines.push(...lines, '────────');
      const account = detectBank(lines.join('\n')) || fallbackAccount;
      rows = rows.concat(parse(lines, new Date()).map((r) => ({ ...r, account })));
    }
  } catch (err) {
    console.error(err);
    closeSheet();
    alert("Couldn't read the screenshot: " + (err?.message || err));
    return;
  }

  const rawText = allLines.join('\n');
  const learned = learnedMap();
  const seen = new Set();
  const drafts = [];
  for (const r of rows) {
    const date = r.date ? ymd(r.date) : today();
    const key = `${date}|${r.amount}|${r.isIncome}|${normalize(r.details)}`;
    if (seen.has(key)) continue; // overlapping screenshots
    seen.add(key);
    const suggested = suggestCategory(r.details, r.isIncome, learned);
    const dup = state.money.some((e) => e.date === date && e.amount === r.amount && e.isIncome === r.isIncome);
    drafts.push({ include: !dup, date, details: r.details, amount: r.amount, isIncome: r.isIncome, category: suggested, suggested, dup, account: r.account });
  }
  openReview({ drafts, rawText });
}

function openReview(review) {
  openSheet({
    review,
    render: () => {
      const n = review.drafts.filter((d) => d.include && d.amount > 0).length;
      return `${sheetHead(`Review ${review.drafts.length} transactions`,
        '<button class="plain" data-action="close-sheet">Cancel</button>',
        `<button class="primary" data-action="save-review" ${n ? '' : 'disabled'}>Save ${n}</button>`)}
      <div class="sheet-body">
        <div class="row" style="margin-bottom:8px"><span class="muted small">Set every row's account to</span>
          <select data-review="account" style="max-width:160px"><option value="">Choose…</option>${options(BANKS, '')}</select></div>
        <p class="small muted">Check each row and fix anything that looks wrong, then tap Save. When you change a category, Reflect remembers it for next time.</p>
        ${review.drafts.length ? '' : `<div class="card empty"><div class="big">🔍</div><p>No transactions found.</p><p class="small">Try a screenshot of the transaction list (mutasi / riwayat transaksi) where the amounts are visible. You can also add rows by hand below.</p></div>`}
        ${review.drafts.map((d, i) => `
          <div class="draft ${d.include ? '' : 'off'}" data-i="${i}">
            ${d.dup ? '<div class="warn">⚠️ Looks like this is already saved, so it\'s unticked.</div>' : ''}
            <div class="line">
              <input type="checkbox" data-draft="${i}" data-field="include" ${d.include ? 'checked' : ''}>
              <input data-draft="${i}" data-field="details" value="${esc(d.details)}" placeholder="Description">
            </div>
            <div class="line">
              <div class="seg">
                <button data-action="draft-type" data-i="${i}" data-income="0" class="${d.isIncome ? '' : 'on'}">Out</button>
                <button data-action="draft-type" data-i="${i}" data-income="1" class="${d.isIncome ? 'on' : ''}">In</button>
              </div>
              <span class="spacer"></span>
              <span class="muted">Rp</span>
              <input class="amt" inputmode="numeric" data-draft="${i}" data-field="amount" value="${num(d.amount)}">
            </div>
            <div class="line">
              <input type="date" data-draft="${i}" data-field="date" value="${d.date}">
              <select data-draft="${i}" data-field="category">${categoryOptions(d.isIncome, d.category)}</select>
              <select data-draft="${i}" data-field="account" style="max-width:110px">${options(BANKS, d.account)}</select>
            </div>
          </div>`).join('')}
        <button data-action="draft-add" style="width:100%;justify-content:center">＋ Add a row the app missed</button>
        <details style="margin-top:16px"><summary>What the app read</summary><pre class="raw">${esc(review.rawText)}</pre></details>
      </div>`;
    },
  });
}

async function saveReview() {
  const { review } = sheet;
  const learned = [];
  const items = [];
  let t = Date.now();
  for (const d of review.drafts) {
    if (!d.include || !(d.amount > 0)) continue;
    const details = d.details.trim() || 'Unknown';
    items.push({ id: db.newId(), date: d.date, details, amount: d.amount, isIncome: d.isIncome, category: d.category, account: d.account, note: '', createdAt: t++ });
    if (d.category !== d.suggested) learned.push([details, d.category]);
  }
  await db.putMany('money', items);
  state.money.push(...items);
  for (const [details, category] of learned) await learn(details, category);
  if (items.length) localStorage.setItem('lastAccount', items[items.length - 1].account);
  closeSheet();
  if (items.length) state.month = items[0].date.slice(0, 7);
  render();
  toast(`Saved ${items.length} transaction${items.length === 1 ? '' : 's'}`);
}

async function learn(details, category) {
  const key = learningKey(details);
  if (!key) return;
  const rule = { id: key, keyword: key, category, updatedAt: Date.now() };
  await db.put('rules', rule);
  state.rules = state.rules.filter((r) => r.id !== key).concat(rule);
}

// ----- Add / edit one transaction -----

function openEntry(entry) {
  const form = entry
    ? { ...entry }
    : { date: today(), details: '', amount: 0, isIncome: false, category: 'Other', account: localStorage.getItem('lastAccount') || 'BCA', note: '' };
  const original = entry?.category;
  openSheet({
    form,
    entry,
    original,
    categoryTouched: !!entry,
    render: () => `${sheetHead(entry ? 'Edit transaction' : 'New transaction',
      '<button class="plain" data-action="close-sheet">Cancel</button>',
      '<button class="primary" data-action="save-entry">Save</button>')}
      <div class="sheet-body">
        <div class="seg" style="margin-bottom:12px">
          <button data-action="entry-type" data-income="0" class="${form.isIncome ? '' : 'on'}">Money out</button>
          <button data-action="entry-type" data-income="1" class="${form.isIncome ? 'on' : ''}">Money in</button>
        </div>
        <label class="field"><span>Description</span><input data-form="details" value="${esc(form.details)}" placeholder="e.g. Starbucks"></label>
        <label class="field"><span>Amount (Rp)</span><input data-form="amount" inputmode="numeric" value="${form.amount ? num(form.amount) : ''}" placeholder="0"></label>
        <label class="field"><span>Date</span><input type="date" data-form="date" value="${form.date}"></label>
        <label class="field"><span>Category</span><select data-form="category">${categoryOptions(form.isIncome, form.category)}</select></label>
        <label class="field"><span>Account</span><select data-form="account">${options(BANKS, form.account)}</select></label>
        <label class="field"><span>Note</span><input data-form="note" value="${esc(form.note)}" placeholder="Optional"></label>
        ${entry ? '<button class="danger" data-action="delete-entry">Delete transaction</button>' : ''}
      </div>`,
  });
}

async function saveEntry() {
  const { form, entry, original } = sheet;
  if (!(form.amount > 0)) return toast('Enter an amount first');
  form.details = form.details.trim() || form.category;
  if (entry) {
    if (form.category !== original) await learn(form.details, form.category);
    Object.assign(entry, form);
    await db.put('money', entry);
  } else {
    const item = { ...form, id: db.newId(), createdAt: Date.now() };
    await db.put('money', item);
    state.money.push(item);
    state.month = item.date.slice(0, 7);
  }
  localStorage.setItem('lastAccount', form.account);
  closeSheet();
  render();
}

// ---------- Diary ----------

function moodByDay() {
  const out = {};
  for (const e of [...state.diary].sort((a, b) => a.createdAt - b.createdAt)) out[e.date] = e.mood;
  return out;
}
function streak() {
  const days = new Set(state.diary.map((e) => e.date));
  const d = new Date();
  if (!days.has(ymd(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function streakNote() {
  const n = streak();
  const wroteToday = state.diary.some((e) => e.date === today());
  if (!n) return 'Write today to start a streak.';
  if (!wroteToday) return 'Write today to keep it going!';
  const next = [3, 7, 14, 30, 50, 100, 365].find((m) => m > n);
  return next ? `${next - n} more day${next - n === 1 ? '' : 's'} to reach ${next}.` : 'Incredible consistency.';
}
function commonMood(year) {
  const counts = [0, 0, 0, 0, 0];
  for (const e of state.diary) if (e.date.startsWith(String(year))) counts[e.mood - 1]++;
  const best = counts.indexOf(Math.max(...counts));
  return counts[best] ? `${MOODS[best][0]} ${MOODS[best][1]}` : '–';
}
function pixelInfo() {
  if (!state.pixelDay) return '<span class="muted">Each square is a day, coloured by your mood. Tap one to see it.</span>';
  const e = state.diary.filter((x) => x.date === state.pixelDay).pop();
  if (!e) return '';
  const preview = (e.text.trim() || e.prompt || '').slice(0, 120);
  return `<b>${dayLabel(e.date)}</b> ${MOODS[e.mood - 1][0]} ${esc(preview)}${preview ? '…' : ''} <a href="#" data-action="open-diary" data-id="${e.id}">Open</a>`;
}

function renderDiary() {
  const sorted = [...state.diary].sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  const now = new Date();
  const md = `-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const memory = sorted.find((e) => e.date.endsWith(md) && !e.date.startsWith(String(now.getFullYear())));
  const since = new Date(now);
  since.setDate(since.getDate() - 30);
  const recent = sorted.filter((e) => fromYmd(e.date) >= since).reverse();

  return `
  <div class="header">
    <h1>Diary</h1>
    <button class="primary" data-action="new-diary">✏️ Write today</button>
  </div>
  ${state.diary.length ? `
    <div class="grid2" style="margin-top:4px">
      <div class="tile"><div class="small muted">Writing streak</div>
        <div class="streak">${streak() ? '<span class="flame">🔥</span> ' : ''}${streak()} <span class="small muted" style="font-weight:400">day${streak() === 1 ? '' : 's'}</span></div>
        <div class="small muted">${streakNote()}</div></div>
      <div class="tile"><div class="small muted">Entries this year</div>
        <div class="big">${state.diary.filter((e) => e.date.startsWith(String(state.pixelYear))).length}</div>
        <div class="small muted">Most common mood: ${commonMood(state.pixelYear)}</div></div>
    </div>
    <div class="row" style="margin:28px 4px 8px">
      <h2 style="margin:0" class="grow">Year in pixels</h2>
      <button class="plain" data-action="pixel-year" data-by="-1">‹</button><strong>${state.pixelYear}</strong>
      <button class="plain" data-action="pixel-year" data-by="1" ${state.pixelYear >= now.getFullYear() ? 'disabled' : ''}>›</button>
    </div>
    <div class="card">
      ${yearPixels(state.pixelYear, moodByDay(), { selected: state.pixelDay })}
      <div class="legend">${MOODS.map(([f, n], i) => `<span><i style="background:${MOOD_COLORS[i]}"></i>${f} ${n}</span>`).join('')}</div>
      <div class="small" style="margin-top:8px">${pixelInfo()}</div>
    </div>` : ''}
  ${memory ? `<h2>On this day</h2><div class="list">${diaryRow(memory, true)}</div>` : ''}
  <h2>Entries</h2>
  <input type="search" placeholder="Search your diary" value="${esc(state.diarySearch)}" data-change="diary-search" style="margin-bottom:8px">
  <div class="chips" style="margin-bottom:10px">
    ${TAGS.map((t) => `<button class="chip ${state.diaryTag === t ? 'on' : ''}" data-action="diary-tag" data-tag="${t}">${t}</button>`).join('')}
  </div>
  <div id="diary-list">${diaryList()}</div>`;
}

function diaryList() {
  const q = state.diarySearch.trim().toLowerCase();
  const items = [...state.diary]
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
    .filter((e) => (!q || (e.text + ' ' + e.prompt).toLowerCase().includes(q)) && (!state.diaryTag || (e.tags || []).includes(state.diaryTag)));
  if (!items.length) {
    return `<div class="card empty">${state.diary.length ? 'Nothing matches.' : '<div class="big">📔</div><p>No entries yet.</p><p>Tap <b>Write today</b> to start. To bring over old entries from Notes, copy the text into a new entry and change its date.</p>'}</div>`;
  }
  return `<div class="list">${items.map((e) => diaryRow(e, false)).join('')}</div>`;
}

function diaryRow(e, withYear) {
  const preview = e.text.trim() || e.prompt || 'Empty entry';
  const date = withYear ? dayLabel(e.date) : longDay(e.date);
  return `<div class="item tap" data-action="open-diary" data-id="${e.id}">
    <div style="font-size:28px">${MOODS[e.mood - 1][0]}</div>
    <div class="grow">
      <div><strong>${esc(date)}</strong></div>
      <div class="small muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(preview)}</div>
      ${e.tags?.length ? `<div class="small" style="color:var(--accent)">${esc(e.tags.join(', '))}</div>` : ''}
    </div>
  </div>`;
}

function openDiary(entry, isNew = false) {
  let timer = null;
  const persist = () => db.put('diary', { ...entry, updatedAt: Date.now() });
  openSheet({
    entry,
    isNew,
    scheduleSave() {
      clearTimeout(timer);
      timer = setTimeout(persist, 400);
    },
    async onClose() {
      clearTimeout(timer);
      if (!entry.text.trim() && isNew) {
        state.diary = state.diary.filter((e) => e.id !== entry.id);
        await db.remove('diary', entry.id);
      } else {
        await persist();
        celebrate();
      }
      render();
    },
    render: () => `${sheetHead(longDay(entry.date), '<span style="width:60px"></span>', '<button class="primary" data-action="close-sheet">Done</button>')}
      <div class="sheet-body">
        <label class="field"><span>Date</span><input type="date" data-diary="date" value="${entry.date}"></label>
        <h3 style="margin-top:8px">How are you feeling?</h3>
        <div class="moods">${MOODS.map(([f, n], i) => `<button data-action="mood" data-mood="${i + 1}" class="${entry.mood === i + 1 ? 'on' : ''}"><span>${f}</span>${n}</button>`).join('')}</div>
        <div class="row wrap" style="margin-top:20px">
          <div class="prompt grow">${esc(entry.prompt || 'Free writing')}</div>
          <button class="chip" data-action="shuffle-prompt">🔀 Another question</button>
          ${entry.prompt ? '<button class="chip" data-action="no-prompt">No question</button>' : ''}
        </div>
        <textarea data-diary="text" placeholder="Start writing…">${esc(entry.text)}</textarea>
        <h3 style="margin-top:16px">Tags</h3>
        <div class="chips wrap">${TAGS.map((t) => `<button class="chip ${entry.tags.includes(t) ? 'on' : ''}" data-action="toggle-tag" data-tag="${t}">${t}</button>`).join('')}</div>
        <p style="margin-top:24px"><button class="danger" data-action="delete-diary">Delete entry</button></p>
      </div>`,
  });
}

// ---------- Investments ----------

function platforms() {
  const list = [...PLATFORMS];
  for (const s of state.investments) if (!list.includes(s.platform)) list.push(s.platform);
  return list;
}
const sortedSnaps = () => [...state.investments].sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
function latest(platform, upTo = '9999') {
  return sortedSnaps().filter((s) => s.platform === platform && s.date <= upTo).pop();
}

/** What was put in (cost basis) for a platform, as of a date. Null if never entered. */
function basisAt(platform, upTo = '9999') {
  const s = sortedSnaps().filter((x) => x.platform === platform && x.date <= upTo && x.invested != null).pop();
  return s ? s.invested : null;
}
/** Value, cost basis and gain over the platforms that have a cost basis. */
function gainNow(plats) {
  let value = 0, basis = 0, n = 0;
  for (const p of plats) {
    const v = latest(p), b = basisAt(p);
    if (!v || b == null) continue;
    value += v.value; basis += b; n++;
  }
  return n ? { value, basis, gain: value - basis, pct: basis ? ((value - basis) / basis) * 100 : null } : null;
}
/** Month-by-month performance: change in value minus new money put in. */
function monthlyPerformance(plats) {
  const months = [...new Set(state.investments.map((x) => x.date.slice(0, 7)))].sort();
  const rows = [];
  months.forEach((m, i) => {
    const end = m + '-31';
    const prevEnd = i ? months[i - 1] + '-31' : null;
    let gain = 0, added = 0, startValue = 0, value = 0, basis = 0, n = 0;
    for (const p of plats) {
      const cur = latest(p, end), bc = basisAt(p, end);
      if (!cur || bc == null) continue;
      const prev = prevEnd ? latest(p, prevEnd) : null, bp = prevEnd ? basisAt(p, prevEnd) : null;
      const vp = prev && bp != null ? prev.value : 0, bpp = prev && bp != null ? bp : 0;
      gain += (cur.value - bc) - (vp - bpp);
      added += bc - bpp;
      startValue += vp; value += cur.value; basis += bc; n++;
    }
    if (!n) return;
    const base = startValue + Math.max(0, added);
    rows.push({ month: m, first: !rows.length, gain, added, value, basis, pct: base ? (gain / base) * 100 : null });
  });
  return rows;
}
const monthName = (m) => fromYmd(m + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const signed = (v) => `${v >= 0 ? '+' : '−'}${idr(Math.abs(v))}`;
const pctTxt = (v) => v == null ? '' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;

/** Platforms keep the same colour slot forever (by name), so colours never shuffle. */
function allocation(plats) {
  const parts = [];
  let other = 0;
  plats.forEach((p, i) => {
    const v = latest(p)?.value || 0;
    if (i < SERIES.length) parts.push({ label: p, value: v, color: SERIES[i] });
    else other += v;
  });
  if (other) parts.push({ label: 'Other', value: other, color: 'var(--other)' });
  return parts;
}

function renderInvest() {
  const snaps = sortedSnaps();
  const plats = platforms();
  const total = plats.reduce((s, p) => s + (latest(p)?.value || 0), 0);
  const days = [...new Set(snaps.map((s) => s.date))];
  const history = days.map((d) => ({ x: fromYmd(d).getTime(), y: plats.reduce((s, p) => s + (latest(p, d)?.value || 0), 0) }));
  const last = snaps[snaps.length - 1];
  const g = gainNow(plats);
  const noBasis = plats.filter((p) => latest(p) && basisAt(p) == null);
  const perf = monthlyPerformance(plats);
  const perfMax = Math.max(1, ...perf.map((r) => Math.abs(r.gain)));

  return `
  <div class="header">
    <h1>Investments</h1>
    <button class="primary" data-action="update-values">✏️ Update values</button>
  </div>
  <div class="card">
    <div class="small muted">Total investments</div>
    <div style="font-size:34px;font-weight:700" class="amount" data-count="${total}">${idr(total)}</div>
    ${last ? `<div class="small muted">Last updated ${dayLabel(last.date)}</div>` : '<div class="small muted">Tap Update values to enter what each account is worth today.</div>'}
    ${g ? `<div class="inv-gain">
      <div><span class="small muted">You put in</span><b>${idr(g.basis)}</b></div>
      <div><span class="small muted">Gain / loss</span><b class="${g.gain >= 0 ? 'delta-good' : 'delta-bad'}">${g.gain >= 0 ? '▲' : '▼'} ${signed(g.gain)}</b></div>
      <div><span class="small muted">Return</span><b class="${g.gain >= 0 ? 'delta-good' : 'delta-bad'}">${pctTxt(g.pct)}</b></div>
    </div>${noBasis.length && last ? `<div class="small muted" style="margin-top:6px">Not counted yet: ${noBasis.map(esc).join(', ')}. Add what you put in to include them.</div>` : ''}`
    : last ? '<div class="banner" style="margin:12px 0 0">💡 Add <b>what you put in</b> for each account (tap Update values) to see your gain and monthly performance.</div>' : ''}
  </div>
  ${perf.length ? `<h2>Monthly performance</h2>
  <div class="card perf">
    ${perf.slice().reverse().map((r) => `<div class="perf-row">
      <div class="perf-m"><b>${monthName(r.month)}</b><div class="small muted">${r.first ? 'Starting point' : r.added > 0 ? `You added ${idr(r.added)}` : r.added < 0 ? `You took out ${idr(-r.added)}` : 'No money added'}</div></div>
      <div class="perf-bar"><i class="${r.gain >= 0 ? 'up' : 'down'}" style="width:${Math.max(2, (Math.abs(r.gain) / perfMax) * 50)}%"></i></div>
      <div class="perf-v"><b class="${r.gain >= 0 ? 'delta-good' : 'delta-bad'}">${r.gain >= 0 ? '▲' : '▼'} ${signed(r.gain)}</b><div class="small muted">${r.first ? `${pctTxt(r.pct)} overall` : pctTxt(r.pct)}</div></div>
    </div>`).join('')}
    <p class="small muted" style="margin:10px 0 0">Gain = change in value minus money you added that month, so top-ups don't count as performance.</p>
  </div>` : ''}
  ${history.length >= 2 ? `<h2>Over time</h2><div class="card">${lineChart(history, {
    height: 200, xLabel: (x) => new Date(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) })}</div>` : ''}
  ${total ? `
    <h2>How it's split</h2>
    <div class="card donut-wrap">
      ${donut(allocation(plats), { center: state.invSel ? short(latest(state.invSel)?.value || 0) : short(total), sub: state.invSel || 'total', selected: state.invSel })}
      <div class="donut-legend">
        ${allocation(plats).filter((p) => p.value > 0).map((p) => `<div class="lg ${state.invSel === p.label ? 'on' : ''}" data-action="donut-part" data-label="${esc(p.label)}">
          <i style="background:${p.color}"></i>${esc(p.label)}<span class="v">${Math.round((p.value / total) * 100)}%</span></div>`).join('')}
      </div>
    </div>` : ''}
  <h2>Accounts</h2>
  <div class="list">
    ${plats.map((p) => {
      const now = latest(p);
      const items = snaps.filter((s) => s.platform === p);
      const before = items.length >= 2 ? items[items.length - 2] : null;
      const change = now && before && before.value > 0 ? ((now.value - before.value) / before.value) * 100 : null;
      const b = basisAt(p);
      const pg = now && b != null ? now.value - b : null;
      return `<div class="item tap" data-action="platform-history" data-platform="${esc(p)}">
        <div class="grow"><div><strong>${esc(p)}</strong></div>
          <div class="small muted">${now ? dayLabel(now.date) : 'No value yet'}</div></div>
        <div style="text-align:right">
          <div class="amount">${now ? idr(now.value) : '–'}</div>
          ${pg != null ? `<div class="small ${pg >= 0 ? 'delta-good' : 'delta-bad'}">${signed(pg)} (${pctTxt(b ? (pg / b) * 100 : null)})</div><div class="small muted">put in ${idr(b)}</div>`
            : change != null ? `<div class="small" style="color:${change >= 0 ? 'var(--green)' : 'var(--red)'}">${change >= 0 ? '+' : ''}${change.toFixed(1)}%</div>` : ''}
          ${now && total ? `<div class="small muted">${Math.round((now.value / total) * 100)}% of total</div>` : ''}
        </div></div>`;
    }).join('')}
  </div>
  <p class="small muted" style="margin:10px 4px">Once a month, open each app, check its total value and tap Update values. For Gotrade, Binance and MEXC, enter the value in rupiah (USD × today's rate).</p>`;
}

function openUpdateValues() {
  const values = {};
  const invested = {};
  for (const p of platforms()) { values[p] = latest(p)?.value ?? ''; invested[p] = basisAt(p) ?? ''; }
  const form = { date: today(), values, invested };
  openSheet({
    form,
    render: () => `${sheetHead('Update values',
      '<button class="plain" data-action="close-sheet">Cancel</button>',
      '<button class="primary" data-action="save-values">Save</button>')}
      <div class="sheet-body">
        <label class="field"><span>Date</span><input type="date" data-values-date value="${form.date}"></label>
        <div class="val-grid">
          <div></div><div class="small muted">Value now (Rp)</div><div class="small muted">Total put in (Rp)</div>
          ${Object.keys(form.values).map((p) => `<div class="val-name">${esc(p)}</div>
            <input inputmode="numeric" data-value="${esc(p)}" value="${form.values[p] === '' ? '' : num(form.values[p])}" placeholder="skip">
            <input inputmode="numeric" data-invested="${esc(p)}" value="${form.invested[p] === '' || form.invested[p] == null ? '' : num(form.invested[p])}" placeholder="cost basis">`).join('')}
        </div>
        <p class="small muted"><b>Value now</b> is what the app shows today. <b>Total put in</b> is all the money you've deposited minus withdrawals (your cost basis). Raise it when you top up; your gain won't count top-ups. Last numbers are filled in, clear a value to skip that account.</p>
        <div class="row" style="margin-top:12px"><input id="new-platform" placeholder="Another account, e.g. Bibit"><button data-action="add-platform">Add</button></div>
      </div>`,
  });
}

async function saveValues() {
  const { form } = sheet;
  const items = [];
  let t = Date.now();
  for (const [platform, v] of Object.entries(form.values)) {
    if (v === '' || v == null) continue;
    const inv = form.invested?.[platform];
    items.push({ id: db.newId(), platform, date: form.date, value: Number(v), ...(inv === '' || inv == null ? {} : { invested: Number(inv) }), createdAt: t++ });
  }
  await db.putMany('investments', items);
  state.investments.push(...items);
  closeSheet();
  render();
  toast('Values saved');
}

function openPlatformHistory(platform) {
  openSheet({
    render: () => {
      const items = sortedSnaps().filter((s) => s.platform === platform);
      return `${sheetHead(platform)}
      <div class="sheet-body">
        ${items.length >= 2 ? `<div class="card">${lineChart(items.map((s) => ({ x: fromYmd(s.date).getTime(), y: s.value })), {
          xLabel: (x) => new Date(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) })}</div>` : ''}
        <h2>History</h2>
        <p class="small muted">Fill in <b>Put in</b> for past dates to see older monthly performance.</p>
        <div class="list">
          ${items.length ? items.slice().reverse().map((s) => `<div class="item"><div class="grow">${dayLabel(s.date)}<div class="amount">${idr(s.value)}</div></div>
            <label class="small muted" style="text-align:right">Put in (Rp)<br><input style="max-width:150px;text-align:right" inputmode="numeric" data-snap-basis="${s.id}" value="${s.invested == null ? '' : num(s.invested)}" placeholder="add"></label>
            <button class="plain danger" data-action="delete-snapshot" data-id="${s.id}">Delete</button></div>`).join('')
            : '<div class="item muted">No values yet.</div>'}
        </div>
      </div>`;
    },
  });
}

// ---------- Settings ----------

function renderSettings() {
  const pinOn = !!localStorage.getItem('pinHash');
  const lastBackup = Number(localStorage.getItem('lastBackup') || 0);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return `
  <h1>Settings</h1>
  ${standalone ? '' : `<div class="banner">📲 <b>Add Reflect to your Home Screen:</b> tap the Share button in Safari, then <b>Add to Home Screen</b>. Then always open Reflect from its icon, because data you enter in the Home Screen app is kept separately from Safari.</div>`}
  <h2>Personal</h2>
  <div class="list">
    <div class="item"><div class="grow">Your name<div class="small muted">Used for the greeting on Today.</div></div>
      <input style="max-width:200px" data-setting="name" value="${esc(localStorage.getItem('name') || '')}" placeholder="Optional"></div>
    <div class="item"><div class="grow">Monthly spending budget<div class="small muted">Shows a budget ring on Money and Today. Leave empty for none.</div></div>
      <span class="muted">Rp</span><input style="max-width:180px;text-align:right" inputmode="numeric" data-setting="budget" value="${Number(localStorage.getItem('budget') || 0) ? num(localStorage.getItem('budget')) : ''}" placeholder="none"></div>
  </div>
  <h2>Privacy</h2>
  <div class="list">
    <div class="item"><div class="grow">PIN lock<div class="small muted">Asks for a PIN each time you open Reflect.</div></div>
      ${pinOn ? '<button data-action="set-pin">Change</button><button class="danger" data-action="remove-pin">Turn off</button>' : '<button data-action="set-pin">Set a PIN</button>'}</div>
  </div>
  <h2>Backup</h2>
  <div class="list">
    <div class="item tap" data-action="backup"><div class="icon">💾</div><div class="grow">Back up everything</div></div>
    <label class="item tap"><div class="icon">📂</div><div class="grow">Restore from a backup</div>
      <input type="file" accept="application/json,.json" hidden data-change="restore"></label>
    <div class="item tap" data-action="csv"><div class="icon">📊</div><div class="grow">Export transactions for Google Sheets (CSV)</div></div>
  </div>
  <p class="small muted" style="margin:8px 4px">Your data lives only on this iPad. Save a backup to Files (iCloud Drive or Google Drive) about once a month. ${lastBackup ? `Last backup: ${dayLabel(ymd(new Date(lastBackup)))}.` : "You haven't made a backup yet."}</p>
  <h2>Categories Reflect has learned</h2>
  <div class="list">
    ${state.rules.length ? [...state.rules].sort((a, b) => a.keyword.localeCompare(b.keyword)).map((r) => `<div class="item">
      <div class="grow"><code>${esc(r.keyword)}</code></div><div class="muted small">${iconFor(r.category)} ${esc(r.category)}</div>
      <button class="plain danger" data-action="delete-rule" data-id="${esc(r.id)}">Forget</button></div>`).join('')
      : '<div class="item muted small">None yet. When you change a category while reviewing a screenshot, Reflect remembers it here.</div>'}
  </div>
  <h2>About</h2>
  <div class="list">
    <div class="item"><div class="grow">Your data</div><div class="muted small">Only on this iPad</div></div>
    <div class="item"><div class="grow">Screenshot reading</div><div class="muted small">On this iPad (Tesseract)</div></div>
    <div class="item"><div class="grow">Storage</div><div class="muted small" id="storage-info">…</div></div>
    <div class="item"><div class="grow">Version</div><div class="muted small">${VERSION}</div></div>
  </div>`;
}

async function fillStorageInfo() {
  const el = $('#storage-info');
  if (!el) return;
  let text = '';
  try {
    const persisted = await navigator.storage?.persisted?.();
    const est = await navigator.storage?.estimate?.();
    if (est?.usage != null) text = `${(est.usage / 1e6).toFixed(1)} MB used`;
    if (persisted) text += (text ? ' · ' : '') + 'protected';
  } catch {}
  el.textContent = text || 'Available';
}

async function hashPin(pin) {
  let salt = localStorage.getItem('pinSalt');
  if (!salt) {
    salt = db.newId();
    localStorage.setItem('pinSalt', salt);
  }
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function openSetPin() {
  openSheet({
    render: () => `${sheetHead('Set a PIN', '<button class="plain" data-action="close-sheet">Cancel</button>', '<button class="primary" data-action="save-pin">Save</button>')}
      <div class="sheet-body">
        <label class="field"><span>New PIN (4 to 8 digits)</span><input id="pin1" type="password" inputmode="numeric" autocomplete="off"></label>
        <label class="field"><span>Type it again</span><input id="pin2" type="password" inputmode="numeric" autocomplete="off"></label>
        <p class="small muted">If you forget it, you'll need to delete the app from your Home Screen, which deletes its data. Keep a backup.</p>
      </div>`,
  });
}

async function makeBackup() {
  const data = { app: 'Reflect', version: 1, exportedAt: new Date().toISOString(), money: state.money, rules: state.rules, diary: state.diary, investments: state.investments };
  await saveFile(`Reflect backup ${today()}.json`, 'application/json', JSON.stringify(data, null, 2));
  localStorage.setItem('lastBackup', String(Date.now()));
  render();
}

async function restoreBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'Reflect') throw new Error("This doesn't look like a Reflect backup.");
    let added = 0;
    for (const store of db.STORES) {
      const items = Array.isArray(data[store]) ? data[store] : [];
      const have = new Set(state[store].map((x) => x.id));
      const fresh = items.filter((x) => x && x.id && !have.has(x.id));
      await db.putMany(store, fresh);
      state[store].push(...fresh);
      added += fresh.length;
    }
    render();
    toast(added ? `Restored ${added} items` : 'Everything in that backup is already here');
  } catch (e) {
    alert("Couldn't restore: " + e.message);
  }
}

function exportCSV() {
  const q = (s) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
  const rows = [['Date', 'Description', 'Amount (IDR)', 'Type', 'Category', 'Account', 'Note']];
  for (const e of [...state.money].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push([e.date, e.details, e.isIncome ? e.amount : -e.amount, e.isIncome ? 'In' : 'Out', e.category, e.account, e.note]);
  }
  saveFile(`Reflect transactions ${today()}.csv`, 'text/csv', rows.map((r) => r.map(q).join(',')).join('\n'));
}

// ---------- Lock ----------

let hiddenAt = 0;
function showLock() {
  if (!localStorage.getItem('pinHash')) return;
  const lock = $('#lock');
  lock.hidden = false;
  lock.innerHTML = `<div style="font-size:48px">🔒</div><h2 style="margin:0">Reflect is locked</h2>
    <input id="pin" type="password" inputmode="numeric" autocomplete="off" placeholder="PIN">
    <button class="primary" data-action="unlock">Unlock</button><div id="pin-error" class="small" style="color:var(--red)"></div>`;
  setTimeout(() => $('#pin')?.focus(), 50);
}
async function tryUnlock() {
  const pin = $('#pin').value;
  if ((await hashPin(pin)) === localStorage.getItem('pinHash')) {
    $('#lock').hidden = true;
    $('#lock').innerHTML = '';
  } else {
    $('#pin-error').textContent = 'Wrong PIN';
    $('#pin').value = '';
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 60000) showLock();
});

// ---------- Events ----------

const actions = {
  ...pageActions,
  ...travelActions,
  'open-review': (el) => openMonthReview(el.dataset.month),
  'go-tab': (el) => {
    state.tab = el.dataset.tab;
    render();
    window.scrollTo(0, 0);
  },
  checkin: async (el) => {
    const mood = Number(el.dataset.mood);
    let entry = state.diary.filter((e) => e.date === today()).pop();
    if (entry) entry.mood = mood;
    else {
      entry = { id: db.newId(), date: today(), mood, prompt: promptOfDay(), text: '', tags: [], createdAt: Date.now() };
      state.diary.push(entry);
    }
    await db.put('diary', { ...entry, updatedAt: Date.now() });
    render();
    $(`[data-action="checkin"][data-mood="${mood}"] span`)?.classList.add('pop');
    celebrate();
  },
  'answer-prompt': async () => {
    let entry = state.diary.filter((e) => e.date === today()).pop();
    if (!entry) {
      entry = { id: db.newId(), date: today(), mood: 3, prompt: promptOfDay(), text: '', tags: [], createdAt: Date.now() };
      state.diary.push(entry);
      openDiary(entry, true);
    } else {
      if (!entry.text.trim()) entry.prompt = promptOfDay();
      openDiary(entry);
    }
  },
  'cal-day': (el) => {
    const d = el.dataset.day;
    state.calDay = !d || state.calDay === d ? null : d;
    render();
  },
  'pixel-year': (el) => {
    state.pixelYear += Number(el.dataset.by);
    state.pixelDay = null;
    render();
  },
  pixel: (el) => {
    state.pixelDay = state.pixelDay === el.dataset.day ? null : el.dataset.day;
    render();
  },
  'donut-part': (el) => {
    state.invSel = state.invSel === el.dataset.label ? null : el.dataset.label;
    render();
  },
  'close-sheet': () => closeSheet(),
  month: (el) => {
    const [y, m] = state.month.split('-').map(Number);
    state.month = monthKey(new Date(y, m - 1 + Number(el.dataset.by), 1));
    state.catFilter = null;
    state.calDay = null;
    render();
  },
  'cat-filter': (el) => {
    const c = el.dataset.cat;
    state.catFilter = !c || state.catFilter === c ? null : c;
    render();
  },
  'add-entry': () => openEntry(null),
  'edit-entry': (el) => openEntry(state.money.find((e) => e.id === el.dataset.id)),
  'entry-type': (el) => {
    const f = sheet.form;
    f.isIncome = el.dataset.income === '1';
    if (!categoriesFor(f.isIncome).includes(f.category)) f.category = f.isIncome ? 'Other Income' : 'Other';
    renderSheet();
  },
  'save-entry': () => saveEntry(),
  'delete-entry': async () => {
    if (!confirm('Delete this transaction?')) return;
    const id = sheet.entry.id;
    await db.remove('money', id);
    state.money = state.money.filter((e) => e.id !== id);
    closeSheet();
    render();
  },
  'draft-type': (el) => {
    const d = sheet.review.drafts[Number(el.dataset.i)];
    d.isIncome = el.dataset.income === '1';
    if (!categoriesFor(d.isIncome).includes(d.category)) {
      d.category = suggestCategory(d.details, d.isIncome, learnedMap());
      d.suggested = d.category;
    }
    renderSheet();
  },
  'draft-add': () => {
    sheet.review.drafts.push({ include: true, date: today(), details: '', amount: 0, isIncome: false, category: 'Other', suggested: 'Other', dup: false, account: localStorage.getItem('lastAccount') || 'BCA' });
    renderSheet();
    const body = $('#sheet-root .sheet-body');
    body.scrollTop = body.scrollHeight;
  },
  'save-review': () => saveReview(),

  'new-diary': () => {
    const existing = state.diary.filter((e) => e.date === today()).pop();
    if (existing) return openDiary(existing);
    const entry = { id: db.newId(), date: today(), mood: 3, prompt: randomPrompt(), text: '', tags: [], createdAt: Date.now() };
    state.diary.push(entry);
    openDiary(entry, true);
  },
  'open-diary': (el) => openDiary(state.diary.find((e) => e.id === el.dataset.id)),
  'diary-tag': (el) => {
    state.diaryTag = state.diaryTag === el.dataset.tag ? null : el.dataset.tag;
    render();
  },
  mood: (el) => {
    sheet.entry.mood = Number(el.dataset.mood);
    sheet.scheduleSave();
    renderSheet();
  },
  'shuffle-prompt': () => {
    sheet.entry.prompt = randomPrompt(sheet.entry.prompt);
    sheet.scheduleSave();
    renderSheet();
  },
  'no-prompt': () => {
    sheet.entry.prompt = '';
    sheet.scheduleSave();
    renderSheet();
  },
  'toggle-tag': (el) => {
    const tags = sheet.entry.tags;
    const t = el.dataset.tag;
    sheet.entry.tags = tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t];
    sheet.scheduleSave();
    renderSheet();
  },
  'delete-diary': async () => {
    if (!confirm('Delete this diary entry?')) return;
    const id = sheet.entry.id;
    sheet.onClose = null;
    await db.remove('diary', id);
    state.diary = state.diary.filter((e) => e.id !== id);
    closeSheet();
    render();
  },

  'update-values': () => openUpdateValues(),
  'add-platform': () => {
    const input = $('#new-platform');
    const name = input.value.trim();
    if (name && !(name in sheet.form.values)) { sheet.form.values[name] = ''; sheet.form.invested[name] = ''; }
    renderSheet();
  },
  'save-values': () => saveValues(),
  'platform-history': (el) => openPlatformHistory(el.dataset.platform),
  'delete-snapshot': async (el) => {
    if (!confirm('Delete this value?')) return;
    await db.remove('investments', el.dataset.id);
    state.investments = state.investments.filter((s) => s.id !== el.dataset.id);
    renderSheet();
    render();
  },

  'set-pin': () => openSetPin(),
  'save-pin': async () => {
    const a = $('#pin1').value, b = $('#pin2').value;
    if (!/^\d{4,8}$/.test(a)) return toast('Use 4 to 8 digits');
    if (a !== b) return toast("The two PINs don't match");
    localStorage.setItem('pinHash', await hashPin(a));
    closeSheet();
    render();
    toast('PIN set');
  },
  'remove-pin': () => {
    if (!confirm('Turn off the PIN lock?')) return;
    localStorage.removeItem('pinHash');
    render();
  },
  unlock: () => tryUnlock(),
  backup: () => makeBackup(),
  csv: () => exportCSV(),
  'delete-rule': async (el) => {
    await db.remove('rules', el.dataset.id);
    state.rules = state.rules.filter((r) => r.id !== el.dataset.id);
    render();
  },
};

document.addEventListener('click', (ev) => {
  if (ev.target.closest('a[data-stop]')) return; // map links open normally
  const tab = ev.target.closest('#tabs button');
  if (tab) {
    state.tab = tab.dataset.tab;
    render();
    window.scrollTo(0, 0);
    return;
  }
  const el = ev.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) {
    ev.preventDefault();
    actions[el.dataset.action](el);
    return;
  }
  // Tap outside a sheet closes it (except while reading screenshots).
  if (ev.target.classList.contains('sheet-backdrop') && sheet && !sheet.render.toString().includes('Reading screenshots')) {
    closeSheet();
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target.id === 'pin') tryUnlock();
});

document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (travelChange(el) || pageChange(el)) return;
  if (el.dataset.change === 'import-files') {
    const files = [...el.files];
    el.value = '';
    importFiles(files);
  } else if (el.dataset.change === 'restore') {
    const f = el.files[0];
    el.value = '';
    if (f) restoreBackup(f);
  } else if (el.dataset.review === 'account') {
    if (el.value) {
      for (const d of sheet.review.drafts) d.account = el.value;
      renderSheet();
    }
  } else if (el.dataset.draft !== undefined) {
    const d = sheet.review.drafts[Number(el.dataset.draft)];
    const f = el.dataset.field;
    if (f === 'include') {
      d.include = el.checked;
      renderSheet();
    } else if (f === 'category' || f === 'date' || f === 'account') {
      d[f] = el.value;
    }
  } else if (el.dataset.form === 'category' || el.dataset.form === 'account' || el.dataset.form === 'date') {
    sheet.form[el.dataset.form] = el.value;
    if (el.dataset.form === 'category') sheet.categoryTouched = true;
  } else if (el.dataset.diary === 'date' && el.value) {
    sheet.entry.date = el.value;
    sheet.scheduleSave();
    renderSheet();
  } else if (el.hasAttribute('data-values-date') && el.value) {
    sheet.form.date = el.value;
  } else if (el.dataset.snapBasis !== undefined) {
    const snap = state.investments.find((x) => x.id === el.dataset.snapBasis);
    if (snap) {
      const v = el.value.trim();
      if (v === '') delete snap.invested; else snap.invested = digits(v);
      db.put('investments', snap).then(() => { render(); toast('Saved'); });
    }
  }
});

document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.dataset.goalStep || el.dataset.g === 'type' || el.dataset.g === 'area') return; // handled on change
  if (el.type === 'checkbox' && el.dataset.ex) return; // handled on change
  if (travelInput(el) || reviewInput(el) || pageInput(el)) return;
  if (el.dataset.change === 'diary-search') {
    state.diarySearch = el.value;
    $('#diary-list').innerHTML = diaryList();
  } else if (el.dataset.draft !== undefined) {
    const d = sheet.review.drafts[Number(el.dataset.draft)];
    if (el.dataset.field === 'details') d.details = el.value;
    if (el.dataset.field === 'amount') {
      d.amount = digits(el.value);
      el.value = d.amount ? num(d.amount) : '';
      const n = sheet.review.drafts.filter((x) => x.include && x.amount > 0).length;
      const btn = $('#sheet-root [data-action="save-review"]');
      if (btn) { btn.textContent = `Save ${n}`; btn.disabled = !n; }
    }
  } else if (el.dataset.form === 'details' || el.dataset.form === 'note') {
    sheet.form[el.dataset.form] = el.value;
    if (el.dataset.form === 'details' && !sheet.entry && !sheet.categoryTouched) {
      sheet.form.category = suggestCategory(el.value, sheet.form.isIncome, learnedMap());
      const sel = $('#sheet-root select[data-form="category"]');
      if (sel) sel.value = sheet.form.category;
    }
  } else if (el.dataset.form === 'amount') {
    sheet.form.amount = digits(el.value);
    el.value = sheet.form.amount ? num(sheet.form.amount) : '';
  } else if (el.dataset.diary === 'text') {
    sheet.entry.text = el.value;
    sheet.scheduleSave();
  } else if (el.dataset.setting === 'name') {
    localStorage.setItem('name', el.value.trim());
  } else if (el.dataset.setting === 'budget') {
    const v = digits(el.value);
    if (v) localStorage.setItem('budget', String(v));
    else localStorage.removeItem('budget');
    el.value = v ? num(v) : '';
  } else if (el.dataset.value !== undefined) {
    const v = el.value.trim();
    sheet.form.values[el.dataset.value] = v === '' ? '' : digits(v);
    if (v !== '') el.value = num(digits(v));
  } else if (el.dataset.invested !== undefined) {
    const v = el.value.trim();
    sheet.form.invested[el.dataset.invested] = v === '' ? '' : digits(v);
    if (v !== '') el.value = num(digits(v));
  } else if (el.dataset.snapBasis !== undefined) {
    const v = el.value.trim();
    if (v !== '') el.value = num(digits(v));
  }
});

// ---------- Start ----------

async function start() {
  try {
    const all = await Promise.all(db.STORES.map((s) => db.getAll(s)));
    db.STORES.forEach((name, i) => (state[name] = all[i]));
    await prepareGlow();
    await prepareMindset();
  } catch (e) {
    $('#view').innerHTML = `<div class="banner">Reflect couldn't open its storage: ${esc(e.message)}. If you're in a Private Browsing tab, open Reflect in a normal tab.</div>`;
    return;
  }
  for (const e of state.diary) e.tags ||= [];
  render();
  showLock();
  db.requestPersistence();
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch((e) => console.warn('Offline mode unavailable', e));
    // When a new version arrives, reload once so the new screens show straight away.
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  }
}

async function addMoney(fields) {
  const item = { id: db.newId(), createdAt: Date.now(), note: '', ...fields };
  await db.put('money', item);
  state.money.push(item);
  return item;
}
initTravel({
  state, db, esc, idr, num, short, digits, today, ymd, fromYmd, dayLabel, toast,
  openSheet, closeSheet, renderSheet, sheetHead, render, confetti, ring, addMoney,
  sheet: () => sheet,
});
initPages({
  state, db, esc, idr, signedIdr, num, short, digits, today, ymd, fromYmd, dayLabel, monthLabel, toast,
  openSheet, closeSheet, renderSheet, sheetHead, render, confetti, ring, MOODS, MOOD_COLORS, iconFor,
  sheet: () => sheet,
});
start();
