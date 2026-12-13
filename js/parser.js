// Turns the text of a bank app screenshot (BCA, OCBC, Jago, ...) into transactions.
// Deliberately forgiving: the user always reviews the result before saving.

/** Group OCR words ({text, x0, y0, x1, y1}) into visual rows, top to bottom, left to right. */
export function groupIntoLines(words) {
  const items = words
    .filter((w) => w.text && w.text.trim())
    .map((w) => ({ ...w, midY: (w.y0 + w.y1) / 2, h: Math.max(1, w.y1 - w.y0) }))
    .sort((a, b) => a.midY - b.midY);
  const rows = [];
  for (const w of items) {
    const row = rows[rows.length - 1];
    if (row) {
      const avgMid = row.reduce((s, r) => s + r.midY, 0) / row.length;
      const avgH = row.reduce((s, r) => s + r.h, 0) / row.length;
      if (Math.abs(avgMid - w.midY) < Math.max(avgH, w.h) * 0.5) {
        row.push(w);
        continue;
      }
    }
    rows.push([w]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x0 - b.x0);
    let out = '';
    let prev = null;
    for (const w of row) {
      if (prev) {
        // A wide horizontal gap means a separate column (e.g. amount on the right).
        out += w.x0 - prev.x1 > prev.h * 1.5 ? '  ' : ' ';
      }
      out += w.text.trim();
      prev = w;
    }
    return out;
  });
}

const AMOUNT_RE =
  /([+\-−–]?)\s*(Rp\.?|IDR)?\s*([+\-−–]?)\s*(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{2}|\d+)(?![\d.,]*\d)/gi;

/** "50.000" -> 50000, "50,000.00" -> 50000, "1.250.000,50" -> 1250000.5 */
export function parseNumber(text) {
  let t = text;
  let fraction = '';
  const m = t.match(/[.,](\d{1,2})$/);
  if (m) {
    fraction = m[1];
    t = t.slice(0, -m[0].length);
  }
  const digits = t.replace(/\D/g, '');
  if (!digits) return null;
  const whole = Number(digits);
  return fraction ? whole + Number(fraction) / 10 ** fraction.length : whole;
}

export function findAmount(line) {
  const candidates = [];
  AMOUNT_RE.lastIndex = 0;
  let m;
  while ((m = AMOUNT_RE.exec(line))) {
    const numberText = m[4];
    const hasCurrency = !!m[2];
    const hasGrouping = /^\d{1,3}([.,]\d{3})+/.test(numberText);
    // Plain numbers without "Rp" or thousand separators are usually
    // account numbers, times or reference codes, not amounts.
    if (!hasCurrency && !hasGrouping) continue;
    const value = parseNumber(numberText);
    if (!value || value <= 0) continue;
    const sign = [m[1], m[3]].find((s) => s);
    candidates.push({
      value,
      signHint: sign ? sign === '+' : null, // true = income, false = expense
      start: m.index,
      end: m.index + m[0].length,
      hasCurrency,
    });
  }
  // Prefer amounts written with Rp/IDR; otherwise the first (later ones are usually a balance).
  return candidates.find((c) => c.hasCurrency) || candidates[0] || null;
}

export function normalize(text) {
  return text
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function incomeHint(line) {
  const upper = ' ' + normalize(line) + ' ';
  const incomeWords = [' CR ', ' KREDIT ', ' CREDIT ', ' MASUK ', ' DITERIMA ', ' RECEIVED ', ' INCOMING '];
  const expenseWords = [' DB ', ' DEBIT ', ' DEBET ', ' KELUAR ', ' OUTGOING '];
  if (incomeWords.some((w) => upper.includes(w))) return true;
  if (expenseWords.some((w) => upper.includes(w))) return false;
  return null;
}

const MONTHS = {
  JAN: 0, FEB: 1, PEB: 1, MAR: 2, APR: 3, MEI: 4, MAY: 4, JUN: 5, JUL: 6,
  AGU: 7, AGT: 7, AGS: 7, AUG: 7, SEP: 8, OKT: 9, OCT: 9, NOV: 10, NOP: 10, DES: 11, DEC: 11,
};
const TEXT_DATE_RE = /(?<!\d)(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s+(\d{4}))?(?![A-Za-z])/;
const NUM_DATE_RE = /(?<![\d.,])(\d{1,2})[/\-](\d{1,2})(?:[/\-](\d{2,4}))?(?![\d.,]*\d)/;
const RELATIVE_RE = /\b(hari ini|today|kemarin|yesterday|pend|pending)\b/i;

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function makeDate(day, month, year, ref) {
  if (day < 1 || day > 31 || month < 0 || month > 11) return null;
  if (year != null && (year < 2000 || year > 2100)) return null;
  const refYear = ref.getFullYear();
  let date = new Date(year ?? refYear, month, day, 12);
  if (date.getDate() !== day) return null;
  // "13 Des" without a year that would be in the future is from last year.
  if (year == null && date.getTime() > ref.getTime() + 86400000) {
    date = new Date(refYear - 1, month, day, 12);
  }
  return date;
}

/** Returns {date, start, end} or null. */
export function findDate(line, ref = new Date()) {
  let m = TEXT_DATE_RE.exec(line);
  if (m) {
    const month = MONTHS[m[2].slice(0, 3).toUpperCase()];
    if (month !== undefined) {
      const date = makeDate(Number(m[1]), month, m[3] ? Number(m[3]) : null, ref);
      if (date) return { date, start: m.index, end: m.index + m[0].length };
    }
  }
  m = NUM_DATE_RE.exec(line);
  if (m) {
    let year = m[3] ? Number(m[3]) : null;
    if (year != null && year < 100) year += 2000;
    const date = makeDate(Number(m[1]), Number(m[2]) - 1, year, ref);
    if (date) return { date, start: m.index, end: m.index + m[0].length };
  }
  m = RELATIVE_RE.exec(line);
  if (m) {
    const w = m[1].toLowerCase();
    const offset = w === 'kemarin' || w === 'yesterday' ? -1 : 0;
    const base = startOfDay(ref);
    base.setDate(base.getDate() + offset);
    base.setHours(12);
    return { date: base, start: m.index, end: m.index + m[0].length };
  }
  return null;
}

const NOISE = ['SALDO', 'BALANCE', 'TOTAL', 'LIMIT', 'AVAILABLE', 'TERSEDIA', 'MUTASI REKENING',
  'RIWAYAT', 'HISTORY', 'FILTER', 'UNDUH', 'DOWNLOAD'];

export function isNoise(line) {
  const upper = ' ' + normalize(line) + ' ';
  return NOISE.some((w) => upper.includes(' ' + w + ' '));
}

export function hasWords(text) {
  return (text.match(/\p{L}/gu) || []).length >= 3;
}

export function cleanDetails(text) {
  let t = text;
  for (const re of [
    /\b\d{3,4}\/\w+\/\w+\b/g, // BCA reference codes like 1312/FTSCY/WS95031
    /(?<![\w.,])\d{3,}([.,]\d+)*(?![\w.,])/g, // stray long numbers
    /\b(DB|CR|PEND)\b/g,
    /\b\d{1,2}[:.]\d{2}(\s?(WIB|AM|PM))?\b/g, // times
    /\b(Rp\.?|IDR)\b/gi,
    /^[\s+\-−–•·|]+|[\s+\-−–•·|]+$/g,
  ]) {
    t = t.replace(re, ' ');
  }
  return t.split(/\s+/).filter(Boolean).join(' ');
}

function cut(text, start, end) {
  return text.slice(0, start) + ' ' + text.slice(end);
}

/** lines: array of strings. Returns [{date: Date|null, details, amount, isIncome}] */
export function parse(lines, ref = new Date()) {
  const rows = [];
  let currentDate = null;
  let lastText = null;
  let waiting = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const lineDate = findDate(line, ref);
    const amount = findAmount(line);

    if (!amount || isNoise(line)) {
      if (lineDate) {
        currentDate = lineDate.date;
        // A date written just under a row (e.g. OCBC) belongs to the rows above it.
        if (rows.length && rows[rows.length - 1].date == null) {
          for (const i of waiting) rows[i].date = lineDate.date;
          waiting = [];
        }
        const rest = cleanDetails(cut(line, lineDate.start, lineDate.end));
        lastText = hasWords(rest) ? rest : null;
      } else if (!isNoise(line) && hasWords(line)) {
        lastText = cleanDetails(line);
      }
      continue;
    }

    let text = cut(line, amount.start, amount.end);
    let rowDate = currentDate;
    const d = findDate(text, ref);
    if (d) {
      rowDate = d.date;
      text = cut(text, d.start, d.end);
    }
    let details = cleanDetails(text);
    if (!hasWords(details) && lastText) details = lastText;
    else if (lastText && details.length < 4) details = (lastText + ' ' + details).trim();
    if (!hasWords(details)) details = 'Unknown';

    const isIncome = amount.signHint ?? incomeHint(line) ?? false;
    rows.push({ date: rowDate, details, amount: amount.value, isIncome });
    if (rowDate == null) waiting.push(rows.length - 1);
    lastText = null;
  }
  return rows;
}

export function detectBank(text) {
  const u = text.toUpperCase();
  if (u.includes('OCBC') || u.includes('NYALA')) return 'OCBC';
  if (u.includes('JAGO') || u.includes('KANTONG')) return 'Jago';
  if (u.includes('BCA') || u.includes('MUTASI REKENING')) return 'BCA';
  return null;
}
