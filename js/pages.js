// 2027 Resolutions, Glow (self-care) and Mindset pages.
// Everything is stored locally in IndexedDB, like the rest of Reflect.

let C; // shared helpers and state from app.js
export function initPages(ctx) {
  C = ctx;
}

export const GOAL_YEAR = new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear();

// ---------------------------------------------------------------- shared bits

const AREAS = [
  ['Money', '💰'], ['Career', '💼'], ['Health', '🏃‍♀️'], ['Growth', '🌱'],
  ['Relationships', '💞'], ['Fun & Travel', '✈️'], ['Self-care', '🌸'], ['Mindset', '💪'],
];
const areaEmoji = (a) => (AREAS.find((x) => x[0] === a) || ['', '⭐'])[1];

function meta(key, fallback = '') {
  return C.state.notes.find((n) => n.id === 'meta:' + key)?.value ?? fallback;
}
async function setMeta(key, value) {
  const item = { id: 'meta:' + key, kind: 'meta', value };
  C.state.notes = C.state.notes.filter((n) => n.id !== item.id).concat(item);
  await C.db.put('notes', item);
}
const notes = (kind) => C.state.notes.filter((n) => n.kind === kind);
async function saveNote(item) {
  C.state.notes = C.state.notes.filter((n) => n.id !== item.id).concat(item);
  await C.db.put('notes', item);
}
async function deleteNote(id) {
  C.state.notes = C.state.notes.filter((n) => n.id !== id);
  await C.db.remove('notes', id);
}
const daily = (list, salt = 0) => {
  const d = new Date();
  const day = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
  return list[(day + salt) % list.length];
};
const bar = (f, cls = '') => `<div class="pbar ${cls}"><div style="width:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%"></div></div>`;

// ---------------------------------------------------------------- habits (Glow + Mindset)

const DEFAULT_HABITS = {
  glow: [
    ['💧', 'Drink 2 litres of water'], ['🧴', 'Morning skincare'], ['🌙', 'Night skincare'],
    ['🧘‍♀️', 'Stretch or move'], ['💤', 'In bed before 11'], ['🌸', 'One thing just for me'],
  ],
  mindset: [
    ['⏰', 'Up without snoozing'], ['🏋️‍♀️', 'Train or walk 30 min'], ['🎯', '2 hours of deep work'],
    ['📵', 'No social media before noon'], ['📖', 'Read 10 pages'], ['🧊', 'Do one hard thing'],
  ],
};

async function ensureHabits(page) {
  if (C.state.habits.some((h) => h.page === page)) return;
  const items = DEFAULT_HABITS[page].map(([emoji, name], i) => ({ id: C.db.newId(), page, emoji, name, order: i, createdAt: Date.now() + i }));
  C.state.habits.push(...items);
  await C.db.putMany('habits', items);
}
const habitsFor = (page) => C.state.habits.filter((h) => h.page === page && !h.archived).sort((a, b) => a.order - b.order);
const isChecked = (habitId, date) => C.state.checks.some((c) => c.id === habitId + '|' + date);

async function toggleCheck(habitId, date) {
  const id = habitId + '|' + date;
  if (C.state.checks.some((c) => c.id === id)) {
    C.state.checks = C.state.checks.filter((c) => c.id !== id);
    await C.db.remove('checks', id);
    return false;
  }
  const item = { id, habitId, date };
  C.state.checks.push(item);
  await C.db.put('checks', item);
  return true;
}

/** Days in a row (ending today or yesterday) where every habit on the page was done. */
function perfectStreak(page) {
  const hs = habitsFor(page);
  if (!hs.length) return 0;
  const full = (date) => hs.every((h) => isChecked(h.id, date));
  const d = new Date();
  if (!full(C.ymd(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (full(C.ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function habitSummary(page) {
  const hs = habitsFor(page);
  const done = hs.filter((h) => isChecked(h.id, C.today())).length;
  return { done, total: hs.length, streak: perfectStreak(page) };
}

function habitList(page) {
  const hs = habitsFor(page);
  const t = C.today();
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    week.push(C.ymd(d));
  }
  return `<div class="habits">
    ${hs.map((h) => `<div class="habit ${isChecked(h.id, t) ? 'done' : ''}">
      <button class="habit-check" data-action="habit" data-id="${h.id}" aria-label="Done">${isChecked(h.id, t) ? '✓' : ''}</button>
      <div class="grow"><div>${C.esc(h.emoji)} ${C.esc(h.name)}</div>
        <div class="dots">${week.map((d) => `<i class="${isChecked(h.id, d) ? 'on' : ''}" title="${d}"></i>`).join('')}</div></div>
      <button class="plain small" data-action="habit-edit" data-id="${h.id}">Edit</button>
    </div>`).join('')}
    <button class="plain" data-action="habit-add" data-page="${page}">＋ Add your own</button>
  </div>`;
}

function openHabitEditor(page, habit) {
  const form = habit ? { ...habit } : { emoji: page === 'glow' ? '✨' : '🔥', name: '' };
  C.openSheet({
    form,
    render: () => `${C.sheetHead(habit ? 'Edit habit' : 'New habit', '<button class="plain" data-action="close-sheet">Cancel</button>',
      `<button class="primary" data-action="habit-save" data-page="${page}" data-id="${habit?.id || ''}">Save</button>`)}
      <div class="sheet-body">
        <label class="field"><span>Emoji</span><input data-p="emoji" value="${C.esc(form.emoji)}" maxlength="4" style="max-width:90px;font-size:24px"></label>
        <label class="field"><span>Habit</span><input data-p="name" value="${C.esc(form.name)}" placeholder="e.g. Hair mask on Sundays"></label>
        ${habit ? '<button class="danger" data-action="habit-delete" data-id="' + habit.id + '">Remove this habit</button>' : ''}
      </div>`,
  });
}

// ---------------------------------------------------------------- 2027 resolutions

const TEMPLATES = [
  { area: 'Money', title: 'Save Rp 50.000.000', type: 'number', target: 50000000, unit: 'Rp' },
  { area: 'Money', title: 'Invest every month', type: 'number', target: 12, unit: 'months' },
  { area: 'Money', title: 'No-spend weekends', type: 'number', target: 20, unit: 'weekends' },
  { area: 'Career', title: 'Get promoted or land a new role', type: 'steps', steps: ['Update CV & LinkedIn', 'Talk to my manager about growth', 'Finish one big project I can show', 'Ask for the promotion'] },
  { area: 'Career', title: 'Learn a new skill', type: 'steps', steps: ['Pick the skill', 'Finish a course', 'Build a small project with it'] },
  { area: 'Health', title: 'Work out 150 times', type: 'number', target: 150, unit: 'workouts' },
  { area: 'Health', title: 'Run a 10K', type: 'steps', steps: ['Run 3K without stopping', 'Run 5K', 'Sign up for a race', 'Finish 10K'] },
  { area: 'Growth', title: 'Read 12 books', type: 'number', target: 12, unit: 'books' },
  { area: 'Growth', title: 'Journal 200 days', type: 'diary', target: 200, unit: 'days' },
  { area: 'Relationships', title: 'Monthly date with friends or family', type: 'number', target: 12, unit: 'dates' },
  { area: 'Fun & Travel', title: 'Travel somewhere new', type: 'steps', steps: ['Choose the place', 'Save for it', 'Book it', 'Go!'] },
  { area: 'Self-care', title: 'Skincare routine 300 days', type: 'number', target: 300, unit: 'days' },
  { area: 'Mindset', title: 'Do 100 hard things', type: 'hard', target: 100, unit: 'hard things' },
];

function goalProgress(g) {
  if (g.type === 'steps') {
    const steps = g.steps || [];
    return { cur: steps.filter((s) => s.done).length, target: steps.length || 1 };
  }
  if (g.type === 'diary') {
    const days = new Set(C.state.diary.filter((e) => e.date.startsWith(String(g.year))).map((e) => e.date));
    return { cur: days.size, target: g.target || 1 };
  }
  if (g.type === 'hard') {
    return { cur: notes('hard').filter((n) => n.date.startsWith(String(g.year))).length, target: g.target || 1 };
  }
  return { cur: g.current || 0, target: g.target || 1 };
}
const goalFraction = (g) => {
  const p = goalProgress(g);
  return Math.min(1, p.cur / p.target);
};
const fmtVal = (v, unit) => (unit === 'Rp' ? C.idr(v) : `${C.num(v)}`);

function yearInfo() {
  const now = new Date();
  const start = new Date(GOAL_YEAR, 0, 1);
  const end = new Date(GOAL_YEAR + 1, 0, 1);
  if (now < start) return { before: true, daysTo: Math.ceil((start - now) / 86400000), frac: 0 };
  const frac = (now - start) / (end - start);
  return { before: false, day: Math.floor((now - start) / 86400000) + 1, frac };
}

const goalsOfYear = () => C.state.goals.filter((g) => g.year === GOAL_YEAR).sort((a, b) => a.createdAt - b.createdAt);

export function resolutionsSummary() {
  const goals = goalsOfYear();
  const overall = goals.length ? goals.reduce((s, g) => s + goalFraction(g), 0) / goals.length : 0;
  return { goals, overall, info: yearInfo() };
}

/** The 2027 card on Today, so the resolutions are seen every day. */
export function todayResolutionsCard() {
  const { goals, overall, info } = resolutionsSummary();
  const top = goals.filter((g) => goalFraction(g) < 1).slice(0, 3);
  return `<div class="ny-card tap" data-action="go-tab" data-tab="goals">
    <div class="row">
      <div class="grow">
        <div class="ny-year">${GOAL_YEAR}</div>
        <div>${info.before
          ? `🎆 Starts in <b>${info.daysTo} day${info.daysTo === 1 ? '' : 's'}</b>. ${goals.length ? `${goals.length} resolution${goals.length === 1 ? '' : 's'} ready.` : 'Set your resolutions now.'}`
          : `Day ${info.day} · ${Math.round(info.frac * 100)}% of the year gone · <b>${Math.round(overall * 100)}%</b> of your goals done`}</div>
        ${meta('word') ? `<div class="ny-word">Word of the year: <b>${C.esc(meta('word'))}</b></div>` : ''}
      </div>
      ${goals.length ? C.ring(overall, { size: 84, thickness: 9, color: '#ffd166', label: Math.round(overall * 100) + '%', sub: 'done' }) : '<span class="button" style="background:#ffd166;color:#2b2257">Plan it →</span>'}
    </div>
    ${top.length ? `<div class="ny-mini">${top.map((g) => `<div><span>${areaEmoji(g.area)} ${C.esc(g.title)}</span>${bar(goalFraction(g), 'gold')}</div>`).join('')}</div>` : ''}
  </div>`;
}

export function renderGoals() {
  const { goals, overall, info } = resolutionsSummary();
  const filter = C.state.goalArea;
  const shown = filter ? goals.filter((g) => g.area === filter) : goals;
  return `
  <div class="ny-hero">
    <div class="ny-sparkle">✦</div>
    <div class="ny-big">${GOAL_YEAR}</div>
    <div class="ny-sub">${info.before
      ? `${info.daysTo} day${info.daysTo === 1 ? '' : 's'} to go. Dream big, plan small.`
      : `Day ${info.day} of the year`}</div>
    ${info.before ? '' : `<div style="margin-top:10px;max-width:420px">${bar(info.frac, 'gold')}<div class="small" style="opacity:.8;margin-top:4px">${Math.round(info.frac * 100)}% of ${GOAL_YEAR} gone · ${Math.round(overall * 100)}% of your goals done</div></div>`}
    <div class="ny-word-edit">
      <span>My word of the year</span>
      <input data-meta="word" value="${C.esc(meta('word'))}" placeholder="e.g. Brave" maxlength="24">
    </div>
  </div>

  <div class="grid2" style="margin-top:12px">
    <div class="tile">
      <div class="small muted">Overall progress</div>
      <div class="row">${C.ring(overall, { size: 96, thickness: 10, label: Math.round(overall * 100) + '%', sub: 'done' })}
        <div class="small">${goals.length ? `${goals.filter((g) => goalFraction(g) >= 1).length} of ${goals.length} resolutions complete` : 'Add your first resolution below.'}</div></div>
    </div>
    <div class="tile">
      <div class="small muted">By 31 December ${GOAL_YEAR}, I am…</div>
      <textarea data-meta="vision" placeholder="Write the person you're becoming. e.g. calm with money, strong, promoted, well-travelled…" style="min-height:96px">${C.esc(meta('vision'))}</textarea>
    </div>
  </div>

  <div class="row" style="margin:28px 4px 8px">
    <h2 style="margin:0" class="grow">My resolutions</h2>
    <button class="primary" data-action="goal-new">＋ Add resolution</button>
  </div>
  <div class="chips" style="margin-bottom:10px">
    ${AREAS.filter(([a]) => goals.some((g) => g.area === a)).map(([a, e]) => `<button class="chip ${filter === a ? 'on' : ''}" data-action="goal-area" data-area="${a}">${e} ${a}</button>`).join('')}
  </div>
  ${shown.length ? `<div class="goals">${shown.map(goalCard).join('')}</div>` : `
    <div class="card empty"><div class="big">🎯</div><p><strong>What do you want ${GOAL_YEAR} to be about?</strong></p>
    <p>Tap <b>Add resolution</b> to pick from ideas for money, career, health and more, or write your own.</p></div>`}
  `;
}

function goalCard(g) {
  const p = goalProgress(g);
  const f = goalFraction(g);
  const done = f >= 1;
  return `<div class="goal ${done ? 'done' : ''}">
    <div class="row" style="align-items:flex-start">
      <div class="goal-emoji">${done ? '🏆' : areaEmoji(g.area)}</div>
      <div class="grow">
        <div class="goal-title">${C.esc(g.title)}</div>
        <div class="small muted">${C.esc(g.area)}${g.type === 'diary' ? ' · counts your diary days' : g.type === 'hard' ? ' · counts your hard-things log' : ''}</div>
      </div>
      <button class="plain small" data-action="goal-edit" data-id="${g.id}">Edit</button>
    </div>
    ${bar(f)}
    <div class="row small" style="margin-top:6px">
      <span class="grow muted">${g.type === 'steps' ? `${p.cur} of ${p.target} steps` : `${fmtVal(p.cur, g.unit)} of ${fmtVal(p.target, g.unit)} ${g.unit === 'Rp' ? '' : C.esc(g.unit || '')}`}</span>
      <b>${Math.round(f * 100)}%</b>
    </div>
    ${g.type === 'steps' ? `<div class="steps">${(g.steps || []).map((s, i) => `<label class="step ${s.done ? 'on' : ''}"><input type="checkbox" data-goal-step="${g.id}" data-i="${i}" ${s.done ? 'checked' : ''}> ${C.esc(s.text)}</label>`).join('')}</div>` : ''}
    ${g.type === 'number' ? `<div class="row" style="margin-top:8px;gap:8px">
      ${g.unit === 'Rp' ? '' : `<button data-action="goal-plus" data-id="${g.id}" data-by="1">＋1</button>`}
      <button data-action="goal-add-amount" data-id="${g.id}">${g.unit === 'Rp' ? '＋ Add savings' : 'Update'}</button>
    </div>` : ''}
  </div>`;
}

function openGoalEditor(goal, template) {
  const src = goal || template || { area: 'Growth', title: '', type: 'number', target: 10, unit: 'times' };
  const form = {
    area: src.area, title: src.title, type: src.type, target: src.target || '', unit: src.unit || '',
    current: goal?.current || 0,
    stepsText: (src.steps || []).map((s) => (typeof s === 'string' ? s : s.text)).join('\n'),
  };
  C.openSheet({
    form,
    goal,
    render: () => `${C.sheetHead(goal ? 'Edit resolution' : 'New resolution', '<button class="plain" data-action="close-sheet">Cancel</button>',
      '<button class="primary" data-action="goal-save">Save</button>')}
      <div class="sheet-body">
        ${goal || template ? '' : `<h3>Ideas to start from</h3>
          <div class="templates">${TEMPLATES.map((t, i) => `<button class="tpl" data-action="goal-template" data-i="${i}"><span>${areaEmoji(t.area)}</span>${C.esc(t.title)}</button>`).join('')}</div>
          <h3 style="margin-top:18px">Or write your own</h3>`}
        <label class="field"><span>Resolution</span><input data-g="title" value="${C.esc(form.title)}" placeholder="e.g. Read 12 books"></label>
        <label class="field"><span>Area</span><select data-g="area">${AREAS.map(([a, e]) => `<option value="${a}" ${a === form.area ? 'selected' : ''}>${e} ${a}</option>`).join('')}</select></label>
        <label class="field"><span>How will you track it?</span><select data-g="type">
          ${[['number', 'A number to reach (books, workouts, savings)'], ['steps', 'A list of steps'], ['diary', 'Days I write in my diary (automatic)'], ['hard', 'Hard things I log on Mindset (automatic)']]
            .map(([v, l]) => `<option value="${v}" ${v === form.type ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        ${form.type === 'steps'
          ? `<label class="field"><span>Steps (one per line)</span><textarea data-g="stepsText" style="min-height:140px">${C.esc(form.stepsText)}</textarea></label>`
          : `<div class="row"><label class="field grow"><span>Target</span><input data-g="target" inputmode="numeric" value="${form.target ? C.num(form.target) : ''}"></label>
             ${form.type === 'number' ? `<label class="field" style="max-width:180px"><span>Unit</span><input data-g="unit" value="${C.esc(form.unit)}" placeholder="books, Rp, km…"></label>` : ''}</div>
             ${form.type === 'number' && goal ? `<label class="field"><span>Progress so far</span><input data-g="current" inputmode="numeric" value="${C.num(form.current)}"></label>` : ''}`}
        ${goal ? '<button class="danger" data-action="goal-delete">Delete resolution</button>' : ''}
      </div>`,
  });
}

async function saveGoalFromSheet() {
  const { form, goal } = C.sheet();
  if (!form.title.trim()) return C.toast('Give it a name first');
  const oldSteps = goal?.steps || [];
  const steps = form.stepsText.split('\n').map((t) => t.trim()).filter(Boolean)
    .map((text) => ({ text, done: !!oldSteps.find((s) => s.text === text)?.done }));
  const item = {
    ...(goal || { id: C.db.newId(), year: GOAL_YEAR, createdAt: Date.now() }),
    title: form.title.trim(), area: form.area, type: form.type,
    target: C.digits(form.target) || (form.type === 'steps' ? steps.length : 1),
    unit: form.type === 'diary' ? 'days' : form.type === 'hard' ? 'hard things' : form.unit.trim(),
    current: C.digits(form.current) || 0,
    steps,
  };
  C.state.goals = C.state.goals.filter((g) => g.id !== item.id).concat(item);
  await C.db.put('goals', item);
  C.closeSheet();
  C.render();
  C.toast(goal ? 'Saved' : 'Resolution added ✨');
}

async function updateGoal(g, change) {
  const before = goalFraction(g);
  change(g);
  await C.db.put('goals', g);
  C.render();
  if (before < 1 && goalFraction(g) >= 1) {
    C.confetti();
    C.toast(`🏆 You did it: ${g.title}!`);
  }
}

// ---------------------------------------------------------------- Glow

const LOVE_NOTES = [
  'You are allowed to take up space.', 'Soft heart, strong boundaries.', 'Romanticise your little routines.',
  'Rest is productive too.', "You're doing better than you think.", 'Glow at your own pace.',
  'Drink your water, queen.', 'Your future self is cheering for you.', 'Be the main character, kindly.',
  "Today, choose what feels good, not what's expected.", 'Invest in yourself first.', 'Be gentle with yourself today.',
];

export async function prepareGlow() {
  await ensureHabits('glow');
}

export function renderGlow() {
  const s = habitSummary('glow');
  const wishes = notes('wish').sort((a, b) => (a.bought - b.bought) || (b.priority - a.priority) || (a.createdAt - b.createdAt));
  const open = wishes.filter((w) => !w.bought);
  const total = open.reduce((x, w) => x + (w.price || 0), 0);
  const board = notes('vision').sort((a, b) => a.createdAt - b.createdAt);
  return `
  <div class="glow-hero">
    <div class="glow-sparkles">✦ ✧ ✦</div>
    <h1>Glow 💖</h1>
    <div class="glow-note">“${C.esc(daily(LOVE_NOTES))}”</div>
  </div>

  <div class="row" style="margin:24px 4px 8px">
    <h2 style="margin:0" class="grow">Today's self-care</h2>
    <span class="small"><b>${s.done}/${s.total}</b> ${s.streak ? `· 🌸 ${s.streak}-day glow streak` : ''}</span>
  </div>
  <div class="card">${bar(s.total ? s.done / s.total : 0)}<div style="margin-top:10px">${habitList('glow')}</div></div>

  <div class="row" style="margin:28px 4px 8px">
    <h2 style="margin:0" class="grow">Vision board</h2>
    <label class="button">📸 Add photos<input type="file" accept="image/*" multiple hidden data-change="vision-add"></label>
  </div>
  ${board.length ? `<div class="board">${board.map((v) => `<figure data-action="vision-open" data-id="${v.id}"><img src="${v.image}" alt="">${v.caption ? `<figcaption>${C.esc(v.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`
    : '<div class="card empty"><div class="big">🎀</div><p>Add photos of the life you want: places, outfits, your dream desk, anything that makes you feel something.</p></div>'}

  <div class="row" style="margin:28px 4px 8px">
    <h2 style="margin:0" class="grow">Wishlist</h2>
    <button data-action="wish-new">＋ Add</button>
  </div>
  <div class="list">
    ${wishes.length ? wishes.map((w) => `<div class="item ${w.bought ? 'bought' : ''}">
      <button class="plain" data-action="wish-bought" data-id="${w.id}" style="font-size:22px;padding:0 4px">${w.bought ? '🛍️' : '🤍'}</button>
      <div class="grow tap" data-action="wish-edit" data-id="${w.id}"><div class="ellipsis">${C.esc(w.name)}</div>
        <div class="small muted">${'💗'.repeat(w.priority || 1)}${w.note ? ' · ' + C.esc(w.note) : ''}</div></div>
      <div class="amount">${w.price ? C.idr(w.price) : ''}</div>
    </div>`).join('') : '<div class="item muted small">Things you want, so you can save for them on purpose instead of impulse-buying.</div>'}
  </div>
  ${open.length ? `<p class="small muted" style="margin:8px 4px">${open.length} item${open.length === 1 ? '' : 's'} on your list · ${C.idr(total)} total. Tap 🤍 when you buy one.</p>` : ''}
  `;
}

function openWish(w) {
  const form = w ? { ...w } : { name: '', price: 0, priority: 2, note: '' };
  C.openSheet({
    form,
    wish: w,
    render: () => `${C.sheetHead(w ? 'Edit wish' : 'New wish', '<button class="plain" data-action="close-sheet">Cancel</button>', '<button class="primary" data-action="wish-save">Save</button>')}
      <div class="sheet-body">
        <label class="field"><span>What is it?</span><input data-w="name" value="${C.esc(form.name)}" placeholder="e.g. Dyson Airwrap"></label>
        <label class="field"><span>Price (Rp)</span><input data-w="price" inputmode="numeric" value="${form.price ? C.num(form.price) : ''}"></label>
        <label class="field"><span>How much do you want it?</span>
          <div class="seg">${[1, 2, 3].map((p) => `<button data-action="wish-priority" data-p="${p}" class="${form.priority === p ? 'on' : ''}">${'💗'.repeat(p)}</button>`).join('')}</div></label>
        <label class="field"><span>Note</span><input data-w="note" value="${C.esc(form.note || '')}" placeholder="Shade, size, where to buy…"></label>
        ${w ? '<button class="danger" data-action="wish-delete">Remove</button>' : ''}
      </div>`,
  });
}

async function addVisionPhotos(files) {
  for (const file of files) {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * scale);
      cv.height = Math.round(bmp.height * scale);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      await saveNote({ id: C.db.newId(), kind: 'vision', image: cv.toDataURL('image/jpeg', 0.82), caption: '', createdAt: Date.now() });
    } catch (e) {
      console.warn(e);
    }
  }
  C.render();
}

function openVision(v) {
  C.openSheet({
    vision: v,
    render: () => `${C.sheetHead('Vision', '<button class="danger" data-action="vision-delete">Remove</button>', '<button class="primary" data-action="close-sheet">Done</button>')}
      <div class="sheet-body">
        <img src="${v.image}" style="width:100%;border-radius:14px" alt="">
        <label class="field" style="margin-top:12px"><span>Caption</span><input data-vision-caption value="${C.esc(v.caption || '')}" placeholder="e.g. Bali, June ${GOAL_YEAR}"></label>
      </div>`,
    onClose: () => saveNote(v).then(C.render),
  });
}

// ---------------------------------------------------------------- Mindset

const MINDSET_LINES = [
  'Discipline is choosing what you want most over what you want now.',
  "You don't need to feel ready. You need to start.",
  'Comfort is the enemy of growth.',
  'Hard choices, easy life. Easy choices, hard life.',
  'Do it tired. Do it scared. Just do it.',
  'Your excuses are lying to you.',
  'Small wins every day beat big plans someday.',
  "Motivation fades. Systems don't.",
  "Be the person who keeps promises to herself.",
  'Pressure is a privilege.',
  'Feel it, then do it anyway.',
  'Nobody is coming to save you, and that is good news.',
  'The work you avoid is usually the work that matters.',
  "You've survived 100% of your worst days.",
];

export async function prepareMindset() {
  await ensureHabits('mindset');
}

function challengeState(ch) {
  const start = C.fromYmd(ch.start);
  const dayNum = Math.floor((C.fromYmd(C.today()) - start) / 86400000) + 1;
  const done = new Set(ch.doneDates || []);
  return { dayNum, done, doneCount: done.size, finished: done.size >= ch.length };
}

export function renderMindset() {
  const s = habitSummary('mindset');
  const month = C.today().slice(0, 7);
  const hard = notes('hard').sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const hardMonth = hard.filter((h) => h.date.startsWith(month));
  const ch = notes('challenge').sort((a, b) => b.createdAt - a.createdAt)[0];
  const reframes = notes('reframe').sort((a, b) => b.createdAt - a.createdAt);
  let chHtml = '<div class="card empty"><div class="big">⚔️</div><p>Start a challenge: a set number of days of something hard, like 30 days of no sugar or 75 days of training.</p></div>';
  if (ch) {
    const st = challengeState(ch);
    const cells = Array.from({ length: ch.length }, (_, i) => {
      const d = new Date(C.fromYmd(ch.start));
      d.setDate(d.getDate() + i);
      const key = C.ymd(d);
      return `<i class="${st.done.has(key) ? 'on' : key < C.today() ? 'miss' : key === C.today() ? 'now' : ''}" title="Day ${i + 1}"></i>`;
    }).join('');
    const todayDone = st.done.has(C.today());
    chHtml = `<div class="card">
      <div class="row"><div class="grow"><div class="goal-title">${C.esc(ch.name)}</div>
        <div class="small muted">${st.finished ? '🏆 Completed!' : `Day ${Math.min(st.dayNum, ch.length)} of ${ch.length} · ${st.doneCount} done`}</div></div>
        <button class="plain small" data-action="challenge-edit">Edit</button></div>
      <div class="ch-grid">${cells}</div>
      ${st.finished ? '' : `<button class="${todayDone ? '' : 'primary'}" data-action="challenge-today" style="margin-top:12px">${todayDone ? '✓ Today done (tap to undo)' : "⚔️ I did today's challenge"}</button>`}
    </div>`;
  }
  return `
  <div class="mind-hero">
    <div class="small" style="letter-spacing:2px;opacity:.7">MINDSET · TOUGH</div>
    <h1>Mindset 💪</h1>
    <div class="mind-line">${C.esc(daily(MINDSET_LINES))}</div>
  </div>

  <div class="grid2" style="margin-top:12px">
    <div class="tile"><div class="small muted">Non-negotiables today</div><div class="big">${s.done}/${s.total}</div>${bar(s.total ? s.done / s.total : 0)}</div>
    <div class="tile"><div class="small muted">Perfect-day streak</div><div class="big">${s.streak ? '🔥 ' : ''}${s.streak} day${s.streak === 1 ? '' : 's'}</div><div class="small muted">Every box ticked, day after day.</div></div>
  </div>

  <h2>Daily non-negotiables</h2>
  <div class="card">${habitList('mindset')}</div>

  <div class="row" style="margin:28px 4px 8px">
    <h2 style="margin:0" class="grow">Hard things I did</h2>
    <span class="small"><b>${hardMonth.length}</b> this month</span>
  </div>
  <div class="card">
    <div class="row"><input id="hard-text" placeholder="e.g. Said no to a bad deal, ran in the rain, had the tough conversation">
      <button class="primary" data-action="hard-add">Log it</button></div>
    <div class="seg" style="margin-top:8px">${[[1, '💪 Tough'], [2, '🔥 Very tough'], [3, '🏔️ Brutal']].map(([v, l]) => `<button data-action="hard-level" data-v="${v}" class="${(C.state.hardLevel || 1) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
  </div>
  ${hard.length ? `<div class="list" style="margin-top:10px">${hard.slice(0, 12).map((h) => `<div class="item">
    <div style="font-size:20px">${['💪', '🔥', '🏔️'][(h.level || 1) - 1]}</div>
    <div class="grow"><div>${C.esc(h.text)}</div><div class="small muted">${C.dayLabel(h.date)}</div></div>
    <button class="plain small danger" data-action="hard-delete" data-id="${h.id}">✕</button></div>`).join('')}</div>` : ''}

  <div class="row" style="margin:28px 4px 8px">
    <h2 style="margin:0" class="grow">Challenge</h2>
    ${ch ? '' : '<button data-action="challenge-edit">＋ Start one</button>'}
  </div>
  ${chHtml}

  <div class="row" style="margin:28px 4px 8px">
    <h2 style="margin:0" class="grow">Reframe it</h2>
  </div>
  <div class="card">
    <label class="field"><span>The thought in my head</span><input id="rf-thought" placeholder="e.g. I'm not good enough for that role"></label>
    <label class="field"><span>A stronger way to see it</span><input id="rf-new" placeholder="e.g. I'm not there yet, and I'm learning fast"></label>
    <button class="primary" data-action="reframe-add">Save reframe</button>
  </div>
  ${reframes.length ? `<div class="list" style="margin-top:10px">${reframes.slice(0, 10).map((r) => `<div class="item"><div class="grow">
    <div class="small muted" style="text-decoration:line-through">${C.esc(r.thought)}</div><div><b>→ ${C.esc(r.reframe)}</b></div></div>
    <button class="plain small danger" data-action="reframe-delete" data-id="${r.id}">✕</button></div>`).join('')}</div>` : ''}
  `;
}

function openChallenge() {
  const ch = notes('challenge').sort((a, b) => b.createdAt - a.createdAt)[0];
  const form = ch ? { ...ch } : { name: '30 days of no sugar', length: 30, start: C.today() };
  C.openSheet({
    form,
    ch,
    render: () => `${C.sheetHead(ch ? 'Edit challenge' : 'New challenge', '<button class="plain" data-action="close-sheet">Cancel</button>', '<button class="primary" data-action="challenge-save">Save</button>')}
      <div class="sheet-body">
        <div class="chips wrap" style="margin-bottom:12px">${['30 days of no sugar', '75 days of training', '21 days no online shopping', '30 days of 5am wake-ups', '14 days no social media']
          .map((t) => `<button class="chip" data-action="challenge-pick" data-name="${t}">${t}</button>`).join('')}</div>
        <label class="field"><span>Challenge</span><input data-c="name" value="${C.esc(form.name)}"></label>
        <div class="row"><label class="field grow"><span>Number of days</span><input data-c="length" inputmode="numeric" value="${form.length}"></label>
          <label class="field grow"><span>Start date</span><input type="date" data-c="start" value="${form.start}"></label></div>
        ${ch ? '<button class="danger" data-action="challenge-delete">Delete challenge</button>' : ''}
      </div>`,
  });
}

// ---------------------------------------------------------------- events

export const pageActions = {
  habit: async (el) => {
    const on = await toggleCheck(el.dataset.id, C.today());
    const h = C.state.habits.find((x) => x.id === el.dataset.id);
    C.render();
    if (on) {
      const s = habitSummary(h.page);
      if (s.done === s.total && s.total) {
        C.confetti();
        C.toast(h.page === 'glow' ? 'All glowed up today ✨' : 'Every non-negotiable done. Respect. 💪');
      }
    }
  },
  'habit-add': (el) => openHabitEditor(el.dataset.page, null),
  'habit-edit': (el) => {
    const h = C.state.habits.find((x) => x.id === el.dataset.id);
    openHabitEditor(h.page, h);
  },
  'habit-save': async (el) => {
    const { form } = C.sheet();
    if (!form.name.trim()) return C.toast('Name it first');
    const page = el.dataset.page;
    const existing = C.state.habits.find((h) => h.id === el.dataset.id);
    const item = existing
      ? { ...existing, emoji: form.emoji, name: form.name.trim() }
      : { id: C.db.newId(), page, emoji: form.emoji, name: form.name.trim(), order: habitsFor(page).length, createdAt: Date.now() };
    C.state.habits = C.state.habits.filter((h) => h.id !== item.id).concat(item);
    await C.db.put('habits', item);
    C.closeSheet();
    C.render();
  },
  'habit-delete': async (el) => {
    const h = C.state.habits.find((x) => x.id === el.dataset.id);
    h.archived = true;
    await C.db.put('habits', h);
    C.closeSheet();
    C.render();
  },

  'goal-new': () => openGoalEditor(null, null),
  'goal-template': (el) => {
    C.closeSheet();
    openGoalEditor(null, TEMPLATES[Number(el.dataset.i)]);
  },
  'goal-edit': (el) => openGoalEditor(C.state.goals.find((g) => g.id === el.dataset.id)),
  'goal-save': () => saveGoalFromSheet(),
  'goal-delete': async () => {
    if (!confirm('Delete this resolution?')) return;
    const { goal } = C.sheet();
    C.state.goals = C.state.goals.filter((g) => g.id !== goal.id);
    await C.db.remove('goals', goal.id);
    C.closeSheet();
    C.render();
  },
  'goal-area': (el) => {
    C.state.goalArea = C.state.goalArea === el.dataset.area ? null : el.dataset.area;
    C.render();
  },
  'goal-plus': (el) => {
    const g = C.state.goals.find((x) => x.id === el.dataset.id);
    updateGoal(g, (x) => (x.current = (x.current || 0) + Number(el.dataset.by)));
  },
  'goal-add-amount': (el) => {
    const g = C.state.goals.find((x) => x.id === el.dataset.id);
    const isRp = g.unit === 'Rp';
    const v = prompt(isRp ? 'How much did you add? (Rp)' : `New total ${g.unit ? '(' + g.unit + ')' : ''}`, isRp ? '' : String(g.current || 0));
    if (v == null) return;
    const n = C.digits(v);
    updateGoal(g, (x) => (x.current = isRp ? (x.current || 0) + n : n));
  },

  'wish-new': () => openWish(null),
  'wish-edit': (el) => openWish(notes('wish').find((w) => w.id === el.dataset.id)),
  'wish-priority': (el) => {
    C.sheet().form.priority = Number(el.dataset.p);
    C.renderSheet();
  },
  'wish-save': async () => {
    const { form, wish } = C.sheet();
    if (!form.name.trim()) return C.toast('What is it?');
    await saveNote({ ...(wish || { id: C.db.newId(), kind: 'wish', bought: false, createdAt: Date.now() }), name: form.name.trim(), price: C.digits(form.price), priority: form.priority, note: form.note });
    C.closeSheet();
    C.render();
  },
  'wish-delete': async () => {
    await deleteNote(C.sheet().wish.id);
    C.closeSheet();
    C.render();
  },
  'wish-bought': async (el) => {
    const w = notes('wish').find((x) => x.id === el.dataset.id);
    w.bought = !w.bought;
    await saveNote(w);
    C.render();
    if (w.bought) C.toast('Enjoy it, you earned it 🛍️');
  },
  'vision-open': (el) => openVision(notes('vision').find((v) => v.id === el.dataset.id)),
  'vision-delete': async () => {
    if (!confirm('Remove this photo from your board?')) return;
    const v = C.sheet().vision;
    C.sheet().onClose = null;
    await deleteNote(v.id);
    C.closeSheet();
    C.render();
  },

  'hard-level': (el) => {
    C.state.hardLevel = Number(el.dataset.v);
    for (const b of document.querySelectorAll('[data-action="hard-level"]')) b.classList.toggle('on', b === el);
  },
  'hard-add': async () => {
    const input = document.getElementById('hard-text');
    const text = input.value.trim();
    if (!text) return C.toast('What hard thing did you do?');
    await saveNote({ id: C.db.newId(), kind: 'hard', text, level: C.state.hardLevel || 1, date: C.today(), createdAt: Date.now() });
    C.render();
    const n = notes('hard').length;
    if ([1, 10, 25, 50, 100].includes(n)) { C.confetti(); C.toast(`${n} hard thing${n === 1 ? '' : 's'} logged. Keep going. 💪`); }
    else C.toast('Logged. Proud of you. 💪');
  },
  'hard-delete': async (el) => { await deleteNote(el.dataset.id); C.render(); },
  'reframe-add': async () => {
    const t = document.getElementById('rf-thought').value.trim();
    const r = document.getElementById('rf-new').value.trim();
    if (!t || !r) return C.toast('Fill in both lines');
    await saveNote({ id: C.db.newId(), kind: 'reframe', thought: t, reframe: r, createdAt: Date.now() });
    C.render();
  },
  'reframe-delete': async (el) => { await deleteNote(el.dataset.id); C.render(); },
  'challenge-edit': () => openChallenge(),
  'challenge-pick': (el) => {
    const f = C.sheet().form;
    f.name = el.dataset.name;
    f.length = Number(el.dataset.name.match(/\d+/)[0]);
    C.renderSheet();
  },
  'challenge-save': async () => {
    const { form, ch } = C.sheet();
    const length = C.digits(form.length);
    if (!form.name.trim() || !length) return C.toast('Add a name and number of days');
    await saveNote({ ...(ch || { id: C.db.newId(), kind: 'challenge', doneDates: [], createdAt: Date.now() }), name: form.name.trim(), length, start: form.start || C.today() });
    C.closeSheet();
    C.render();
  },
  'challenge-delete': async () => {
    if (!confirm('Delete this challenge?')) return;
    await deleteNote(C.sheet().ch.id);
    C.closeSheet();
    C.render();
  },
  'challenge-today': async () => {
    const ch = notes('challenge').sort((a, b) => b.createdAt - a.createdAt)[0];
    const set = new Set(ch.doneDates || []);
    if (set.has(C.today())) set.delete(C.today());
    else set.add(C.today());
    ch.doneDates = [...set];
    await saveNote(ch);
    C.render();
    if (set.size >= ch.length) { C.confetti(); C.toast(`🏆 Challenge complete: ${ch.name}`); }
  },
};

/** Handles typing in page fields. Returns true if it handled the event. */
export function pageInput(el) {
  const sh = C.sheet();
  if (el.dataset.meta) {
    const key = el.dataset.meta;
    pageInput.timers ||= {};
    clearTimeout(pageInput.timers[key]);
    pageInput.timers[key] = setTimeout(() => setMeta(key, el.value.trim()), 300);
    return true;
  }
  if (el.dataset.p && sh?.form) { sh.form[el.dataset.p] = el.value; return true; }
  if (el.dataset.g && sh?.form) {
    sh.form[el.dataset.g] = el.value;
    if (['target', 'current'].includes(el.dataset.g)) { const n = C.digits(el.value); el.value = n ? C.num(n) : ''; }
    if (el.dataset.g === 'type') C.renderSheet();
    return true;
  }
  if (el.dataset.w && sh?.form) {
    sh.form[el.dataset.w] = el.value;
    if (el.dataset.w === 'price') { const n = C.digits(el.value); el.value = n ? C.num(n) : ''; }
    return true;
  }
  if (el.dataset.c && sh?.form) { sh.form[el.dataset.c] = el.value; return true; }
  if (el.hasAttribute('data-vision-caption') && sh?.vision) { sh.vision.caption = el.value; return true; }
  return false;
}

/** Handles checkbox/select/file changes on the pages. Returns true if handled. */
export function pageChange(el) {
  if (el.dataset.goalStep) {
    const g = C.state.goals.find((x) => x.id === el.dataset.goalStep);
    updateGoal(g, (x) => (x.steps[Number(el.dataset.i)].done = el.checked));
    return true;
  }
  if (el.dataset.change === 'vision-add') {
    const files = [...el.files];
    el.value = '';
    addVisionPhotos(files);
    return true;
  }
  if (el.dataset.g === 'type' || el.dataset.g === 'area') {
    C.sheet().form[el.dataset.g] = el.value;
    if (el.dataset.g === 'type') C.renderSheet();
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- Monthly review

const REVIEW_QUESTIONS = [
  ['wins', '🏆 My wins this month'],
  ['hard', '🌧️ What was hard or didn\'t go well'],
  ['lesson', '💡 What I learned'],
  ['grateful', '🙏 Who or what I\'m grateful for'],
  ['next', '🎯 My one focus for next month'],
];

export function reviewMonth() {
  const d = new Date();
  // Early in the month, review the month that just ended.
  if (d.getDate() <= 7) d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function todayReviewCard() {
  const d = new Date();
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  if (d.getDate() > 7 && d.getDate() < last - 3) return '';
  const m = reviewMonth();
  const saved = C.state.notes.find((n) => n.id === 'review:' + m);
  return `<div class="card tap review-cta" data-action="open-review" data-month="${m}">
    <div class="row"><div style="font-size:30px">🗓️</div>
      <div class="grow"><b>${saved ? 'Your' : 'Time for your'} ${C.monthLabel(m)} review</b>
      <div class="small muted">${saved ? 'Tap to read or add to it.' : 'Five minutes to look back on money, moods and goals.'}</div></div>
      <span class="button primary">${saved ? 'Open' : 'Start'}</span></div>
  </div>`;
}

function reviewStats(m) {
  const S = C.state;
  const money = S.money.filter((e) => e.date.startsWith(m));
  const out = money.filter((e) => !e.isIncome).reduce((s, e) => s + e.amount, 0);
  const inc = money.filter((e) => e.isIncome).reduce((s, e) => s + e.amount, 0);
  const [y, mo] = m.split('-').map(Number);
  const prev = `${new Date(y, mo - 2, 1).getFullYear()}-${String(new Date(y, mo - 2, 1).getMonth() + 1).padStart(2, '0')}`;
  const prevOut = S.money.filter((e) => e.date.startsWith(prev) && !e.isIncome).reduce((s, e) => s + e.amount, 0);
  const cats = {};
  for (const e of money) if (!e.isIncome) cats[e.category] = (cats[e.category] || 0) + e.amount;
  const topCats = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const diary = S.diary.filter((e) => e.date.startsWith(m));
  const days = new Set(diary.map((e) => e.date)).size;
  const avgMood = diary.length ? diary.reduce((s, e) => s + e.mood, 0) / diary.length : 0;
  const moodCounts = [1, 2, 3, 4, 5].map((v) => diary.filter((e) => e.mood === v).length);
  const best = diary.filter((e) => e.text.trim()).sort((a, b) => b.mood - a.mood || b.text.length - a.text.length)[0];
  const daysInMonth = new Date(y, mo, 0).getDate();
  const monthEnd = `${m}-${String(daysInMonth).padStart(2, '0')}`;
  const plats = [...new Set(S.investments.map((s) => s.platform))];
  const valueAt = (day) => plats.reduce((s, p) => s + (S.investments.filter((x) => x.platform === p && x.date <= day).sort((a, b) => a.date.localeCompare(b.date)).pop()?.value || 0), 0);
  const invEnd = valueAt(monthEnd);
  const invStart = valueAt(`${prev}-31`);
  const habitRate = (page) => {
    const hs = habitsFor(page);
    if (!hs.length) return null;
    const ids = new Set(hs.map((h) => h.id));
    const n = S.checks.filter((c) => ids.has(c.habitId) && c.date.startsWith(m)).length;
    const elapsed = m === C.today().slice(0, 7) ? Number(C.today().slice(8)) : daysInMonth;
    return n / (hs.length * elapsed);
  };
  const hardCount = notes('hard').filter((h) => h.date.startsWith(m)).length;
  return { out, inc, prevOut, topCats, days, daysInMonth, avgMood, moodCounts, best, invEnd, invStart, glow: habitRate('glow'), mind: habitRate('mindset'), hardCount };
}

export function openReview(m) {
  const id = 'review:' + m;
  const saved = C.state.notes.find((n) => n.id === id);
  const review = saved ? { ...saved } : { id, kind: 'review', month: m, answers: {}, rating: 7, createdAt: Date.now() };
  const st = reviewStats(m);
  const goals = C.state.goals.filter((g) => String(g.year) === m.slice(0, 4));
  const outDiff = st.prevOut ? ((st.out - st.prevOut) / st.prevOut) * 100 : null;
  const invDiff = st.invStart ? ((st.invEnd - st.invStart) / st.invStart) * 100 : null;
  let timer;
  C.openSheet({
    review,
    scheduleSave() { clearTimeout(timer); timer = setTimeout(() => saveNote({ ...review, updatedAt: Date.now() }), 400); },
    onClose: () => { clearTimeout(timer); return saveNote({ ...review, updatedAt: Date.now() }).then(C.render); },
    render: () => `${C.sheetHead(`${C.monthLabel(m)} review`, '<span style="width:60px"></span>', '<button class="primary" data-action="close-sheet">Done</button>')}
      <div class="sheet-body">
        <div class="review-hero">
          <div class="small" style="opacity:.8">Monthly review</div>
          <div style="font-size:28px;font-weight:800">${C.monthLabel(m)}</div>
        </div>
        <h2>The month in numbers</h2>
        <div class="grid2">
          <div class="tile"><div class="small muted">💸 Money out</div><div class="big">${C.idr(st.out)}</div>
            <div class="small">${outDiff == null ? '<span class="muted">No data for the month before.</span>' : `<span class="${outDiff > 0 ? 'delta-bad' : 'delta-good'}">${outDiff > 0 ? '▲' : '▼'} ${Math.abs(Math.round(outDiff))}%</span> <span class="muted">vs. last month</span>`}</div>
            ${st.topCats.length ? `<div class="small muted">Top: ${st.topCats.map(([c, v]) => `${C.iconFor(c)} ${C.esc(c)} ${C.short(v)}`).join(' · ')}</div>` : ''}</div>
          <div class="tile"><div class="small muted">💰 Money in · left over</div><div class="big">${C.idr(st.inc)}</div>
            <div class="small" style="color:${st.inc >= st.out ? 'var(--green)' : 'var(--orange)'}">${C.signedIdr(st.inc - st.out)} left over</div></div>
          <div class="tile"><div class="small muted">📔 Diary</div><div class="big">${st.days} <span class="small muted" style="font-weight:400">of ${st.daysInMonth} days</span></div>
            <div class="small">${st.avgMood ? `Average mood ${C.MOODS[Math.round(st.avgMood) - 1][0]} ${C.MOODS[Math.round(st.avgMood) - 1][1]}` : '<span class="muted">No entries yet.</span>'}</div>
            ${st.days ? `<div class="mood-split">${st.moodCounts.map((n, i) => n ? `<span style="flex:${n};background:${C.MOOD_COLORS[i]}" title="${C.MOODS[i][1]}: ${n}"></span>` : '').join('')}</div>` : ''}</div>
          <div class="tile"><div class="small muted">📈 Investments</div><div class="big">${C.idr(st.invEnd)}</div>
            <div class="small">${invDiff == null ? '<span class="muted">Update values monthly to see change.</span>' : `<span class="${invDiff >= 0 ? 'delta-good' : 'delta-bad'}">${invDiff >= 0 ? '▲' : '▼'} ${Math.abs(invDiff).toFixed(1)}%</span> <span class="muted">this month</span>`}</div></div>
          <div class="tile"><div class="small muted">💖 Glow · 💪 Mindset</div>
            <div class="small">Self-care done: <b>${st.glow == null ? '–' : Math.round(st.glow * 100) + '%'}</b></div>
            <div class="small">Non-negotiables done: <b>${st.mind == null ? '–' : Math.round(st.mind * 100) + '%'}</b></div>
            <div class="small">Hard things logged: <b>${st.hardCount}</b></div></div>
          <div class="tile"><div class="small muted">🎯 ${m.slice(0, 4)} resolutions</div>
            ${goals.length ? goals.slice(0, 4).map((g) => `<div class="small">${C.esc(g.title)} <b>${Math.round(goalFraction(g) * 100)}%</b></div>`).join('') : '<div class="small muted">None set for this year.</div>'}</div>
        </div>
        ${st.best ? `<h2>A moment to remember</h2><div class="card">${C.MOODS[st.best.mood - 1][0]} <b>${C.dayLabel(st.best.date)}</b><div style="margin-top:6px">${C.esc(st.best.text.trim().slice(0, 300))}${st.best.text.trim().length > 300 ? '…' : ''}</div></div>` : ''}
        <h2>Reflect</h2>
        <div class="card">
          <label class="field"><span>⭐ How would I rate this month? <b id="rating-v">${review.rating}</b>/10</span>
            <input type="range" min="1" max="10" value="${review.rating}" data-review-rating style="padding:0"></label>
          ${REVIEW_QUESTIONS.map(([k, q]) => `<label class="field"><span>${q}</span>
            <textarea data-review-q="${k}" style="min-height:80px">${C.esc(review.answers[k] || '')}</textarea></label>`).join('')}
        </div>
      </div>`,
  });
}

export function renderReviews() {
  const months = [...new Set([reviewMonth(), ...notes('review').map((r) => r.month)])].sort().reverse();
  return `<div class="list">${months.map((m) => {
    const r = notes('review').find((x) => x.month === m);
    return `<div class="item tap" data-action="open-review" data-month="${m}"><div class="icon">🗓️</div>
      <div class="grow"><div><b>${C.monthLabel(m)}</b></div><div class="small muted">${r ? `Rated ${r.rating}/10${r.answers?.next ? ' · Focus: ' + C.esc(r.answers.next.slice(0, 60)) : ''}` : 'Not written yet'}</div></div>
      <span class="muted">›</span></div>`;
  }).join('')}</div>`;
}

export function reviewInput(el) {
  const sh = C.sheet();
  if (!sh?.review) return false;
  if (el.hasAttribute('data-review-rating')) {
    sh.review.rating = Number(el.value);
    const v = document.getElementById('rating-v');
    if (v) v.textContent = el.value;
  } else if (el.dataset.reviewQ) {
    sh.review.answers = { ...sh.review.answers, [el.dataset.reviewQ]: el.value };
  } else return false;
  sh.scheduleSave();
  return true;
}
