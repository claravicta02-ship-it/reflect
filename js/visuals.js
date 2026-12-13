// Small visual building blocks: calendar heatmap, mood pixels, donut, ring, confetti, count-up.

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = (n) => String(n).padStart(2, '0');

/** Sequential one-hue ramp (light -> dark) for "how much was spent". Index 0 = nothing. */
export const SPEND_STEPS = ['var(--seq-0)', 'var(--seq-1)', 'var(--seq-2)', 'var(--seq-3)', 'var(--seq-4)'];

/** Diverging scale for mood 1..5: red <-> gray <-> blue. */
export const MOOD_COLORS = ['var(--mood-1)', 'var(--mood-2)', 'var(--mood-3)', 'var(--mood-4)', 'var(--mood-5)'];

/** Fixed categorical slots, assigned by entity (platform), never by rank. */
export const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)'];

/**
 * Month calendar where each day is shaded by how much was spent.
 * days: { 'YYYY-MM-DD': amount }, month: 'YYYY-MM'
 */
export function spendCalendar(month, days, { selected, fmt }) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const count = new Date(y, m, 0).getDate();
  const offset = (first.getDay() + 6) % 7; // Monday first
  const max = Math.max(1, ...Object.values(days));
  const todayKey = (() => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })();
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push('<div class="cal-cell blank"></div>');
  for (let d = 1; d <= count; d++) {
    const key = `${month}-${pad(d)}`;
    const v = days[key] || 0;
    const step = v ? Math.min(4, 1 + Math.floor((v / max) * 3.999)) : 0;
    const future = key > todayKey;
    cells.push(`<button class="cal-cell ${selected === key ? 'sel' : ''} ${future ? 'future' : ''} ${step >= 3 ? 'darkfill' : ''}"
      style="background:${SPEND_STEPS[step]}" data-action="cal-day" data-day="${key}"
      aria-label="${d}: ${esc(v ? fmt(v) : 'nothing spent')}"><span>${d}</span></button>`);
  }
  return `<div class="cal">
    ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<div class="cal-head">${x}</div>`).join('')}
    ${cells.join('')}
  </div>
  <div class="cal-legend small muted">Less ${SPEND_STEPS.map((c) => `<i style="background:${c}"></i>`).join('')} More</div>`;
}

/** A year of small squares, one per day, coloured by that day's mood. entries: { 'YYYY-MM-DD': mood } */
export function yearPixels(year, moods, { selected } = {}) {
  const months = [];
  for (let m = 0; m < 12; m++) {
    const count = new Date(year, m + 1, 0).getDate();
    const cells = [];
    for (let d = 1; d <= 31; d++) {
      if (d > count) { cells.push('<i class="px none"></i>'); continue; }
      const key = `${year}-${pad(m + 1)}-${pad(d)}`;
      const mood = moods[key];
      cells.push(mood
        ? `<i class="px ${selected === key ? 'sel' : ''}" style="background:${MOOD_COLORS[mood - 1]}" data-action="pixel" data-day="${key}"></i>`
        : '<i class="px px-empty"></i>');
    }
    months.push(`<div class="px-col"><div class="px-month">${'JFMAMJJASOND'[m]}</div>${cells.join('')}</div>`);
  }
  return `<div class="pixels">${months.join('')}</div>`;
}

/** Donut chart. parts: [{label, value, color}] in fixed entity order. */
export function donut(parts, { center = '', sub = '', size = 200, thickness = 26, selected } = {}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = parts.filter((p) => p.value > 0).length > 1 ? 2 : 0; // 2px surface gap between segments
  let acc = 0;
  const arcs = parts
    .filter((p) => p.value > 0)
    .map((p) => {
      const len = (p.value / total) * c;
      const dash = Math.max(0, len - gap);
      const seg = `<circle r="${r}" cx="${size / 2}" cy="${size / 2}" fill="none" stroke="${p.color}"
        stroke-width="${selected === p.label ? thickness + 6 : thickness}" stroke-dasharray="${dash} ${c - dash}"
        stroke-dashoffset="${-acc}" data-action="donut-part" data-label="${esc(p.label)}" class="donut-seg"
        style="opacity:${selected && selected !== p.label ? 0.35 : 1}"><title>${esc(p.label)}</title></circle>`;
      acc += len;
      return seg;
    })
    .join('');
  return `<svg class="donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">
    <g transform="rotate(-90 ${size / 2} ${size / 2})">
      <circle r="${r}" cx="${size / 2}" cy="${size / 2}" fill="none" stroke="var(--line)" stroke-width="${thickness}"/>
      ${arcs}
    </g>
    <text x="50%" y="${size / 2 - 2}" text-anchor="middle" class="donut-center">${esc(center)}</text>
    <text x="50%" y="${size / 2 + 18}" text-anchor="middle" class="donut-sub">${esc(sub)}</text>
  </svg>`;
}

/** Single-value progress ring (e.g. budget used). */
export function ring(fraction, { size = 120, thickness = 12, color = 'var(--accent)', label = '', sub = '' } = {}) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraction));
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">
    <g transform="rotate(-90 ${size / 2} ${size / 2})">
      <circle r="${r}" cx="${size / 2}" cy="${size / 2}" fill="none" stroke="var(--line)" stroke-width="${thickness}"/>
      <circle class="ring-fill" r="${r}" cx="${size / 2}" cy="${size / 2}" fill="none" stroke="${color}" stroke-width="${thickness}"
        stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" style="--c:${c}"/>
    </g>
    <text x="50%" y="${size / 2 + 2}" text-anchor="middle" class="ring-label">${esc(label)}</text>
    <text x="50%" y="${size / 2 + 20}" text-anchor="middle" class="ring-sub">${esc(sub)}</text>
  </svg>`;
}

/** Animate every [data-count] number from 0 to its value. */
export function countUp(root, format) {
  const els = root.querySelectorAll('[data-count]');
  if (!els.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const start = performance.now();
  const dur = 700;
  const targets = [...els].map((el) => [el, Number(el.dataset.count), el.dataset.sign]);
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - t, 3);
    for (const [el, v, sign] of targets) el.textContent = format(v * e, sign);
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** A short burst of confetti. */
export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const colors = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2'];
  const bits = Array.from({ length: 120 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 120,
    y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 12 - 4,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    w: 6 + Math.random() * 6,
    h: 8 + Math.random() * 8,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const startT = performance.now();
  const frame = (now) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += 0.35;
      b.vx *= 0.99;
      b.x += b.vx;
      b.y += b.vy;
      b.r += b.vr;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.r);
      ctx.fillStyle = b.c;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
    if (now - startT < 2600) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
