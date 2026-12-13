import { normalize } from './parser.js';

export const EXPENSE_CATEGORIES = [
  'Food & Drinks', 'Groceries', 'Transport', 'Shopping', 'Bills & Utilities',
  'Subscriptions', 'Health', 'Entertainment', 'Travel', 'Family & Gifts',
  'Education', 'E-wallet Top-up', 'Investments', 'Transfer Out', 'Fees & Tax', 'Other',
];
export const INCOME_CATEGORIES = [
  'Salary', 'Bonus', 'Interest', 'Refund', 'Transfer In', 'Investment Return', 'Other Income',
];
export const categoriesFor = (isIncome) => (isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES);

export const CATEGORY_ICONS = {
  'Food & Drinks': '🍜', Groceries: '🛒', Transport: '🚗', Shopping: '🛍️', 'Bills & Utilities': '💡',
  Subscriptions: '🔁', Health: '💊', Entertainment: '🎬', Travel: '✈️', 'Family & Gifts': '🎁',
  Education: '📚', 'E-wallet Top-up': '📲', Investments: '📈', 'Transfer Out': '↗️', 'Fees & Tax': '🧾',
  Other: '•', Salary: '💼', Bonus: '🎉', Interest: '🏦', Refund: '↩️', 'Transfer In': '↙️',
  'Investment Return': '📈', 'Other Income': '➕',
};
export const iconFor = (c) => CATEGORY_ICONS[c] || '•';

// Common Indonesian merchants. Food comes first so "GOJEK GOFOOD" lands in food.
const BUILT_IN_EXPENSE = [
  ['GOFOOD', 'Food & Drinks'],
  ['GRABFOOD', 'Food & Drinks'],
  ['SHOPEEFOOD', 'Food & Drinks'],
  ['STARBUCKS', 'Food & Drinks'],
  ['KOPI', 'Food & Drinks'],
  ['COFFEE', 'Food & Drinks'],
  ['CAFE', 'Food & Drinks'],
  ['RESTO', 'Food & Drinks'],
  ['RESTORAN', 'Food & Drinks'],
  ['RESTAURANT', 'Food & Drinks'],
  ['BAKERY', 'Food & Drinks'],
  ['MCDONALDS', 'Food & Drinks'],
  ['MCD', 'Food & Drinks'],
  ['KFC', 'Food & Drinks'],
  ['PIZZA', 'Food & Drinks'],
  ['JANJI JIWA', 'Food & Drinks'],
  ['FORE', 'Food & Drinks'],
  ['KENANGAN', 'Food & Drinks'],
  ['CHATIME', 'Food & Drinks'],
  ['WARUNG', 'Food & Drinks'],
  ['SUSHI', 'Food & Drinks'],
  ['BAKMI', 'Food & Drinks'],
  ['SATE', 'Food & Drinks'],
  ['SOLARIA', 'Food & Drinks'],
  ['INDOMARET', 'Groceries'],
  ['ALFAMART', 'Groceries'],
  ['ALFAMIDI', 'Groceries'],
  ['SUPERINDO', 'Groceries'],
  ['RANCH MARKET', 'Groceries'],
  ['FARMERS MARKET', 'Groceries'],
  ['LOTTE MART', 'Groceries'],
  ['TRANSMART', 'Groceries'],
  ['HYPERMART', 'Groceries'],
  ['SAYURBOX', 'Groceries'],
  ['ASTRO', 'Groceries'],
  ['FAMILYMART', 'Groceries'],
  ['LAWSON', 'Groceries'],
  ['AEON', 'Groceries'],
  ['GOJEK', 'Transport'],
  ['GORIDE', 'Transport'],
  ['GOCAR', 'Transport'],
  ['GRAB', 'Transport'],
  ['BLUEBIRD', 'Transport'],
  ['BLUE BIRD', 'Transport'],
  ['MRT', 'Transport'],
  ['KRL', 'Transport'],
  ['COMMUTER', 'Transport'],
  ['TRANSJAKARTA', 'Transport'],
  ['PERTAMINA', 'Transport'],
  ['SHELL', 'Transport'],
  ['PARKIR', 'Transport'],
  ['PARKING', 'Transport'],
  ['TOL', 'Transport'],
  ['FLAZZ', 'Transport'],
  ['MAXIM', 'Transport'],
  ['INDRIVER', 'Transport'],
  ['TOKOPEDIA', 'Shopping'],
  ['SHOPEE', 'Shopping'],
  ['LAZADA', 'Shopping'],
  ['BLIBLI', 'Shopping'],
  ['ZALORA', 'Shopping'],
  ['UNIQLO', 'Shopping'],
  ['IKEA', 'Shopping'],
  ['ACE', 'Shopping'],
  ['SOCIOLLA', 'Shopping'],
  ['TIKTOK', 'Shopping'],
  ['ZARA', 'Shopping'],
  ['H M', 'Shopping'],
  ['PLN', 'Bills & Utilities'],
  ['LISTRIK', 'Bills & Utilities'],
  ['PDAM', 'Bills & Utilities'],
  ['TELKOM', 'Bills & Utilities'],
  ['INDIHOME', 'Bills & Utilities'],
  ['BIZNET', 'Bills & Utilities'],
  ['FIRST MEDIA', 'Bills & Utilities'],
  ['MYREPUBLIC', 'Bills & Utilities'],
  ['TELKOMSEL', 'Bills & Utilities'],
  ['XL', 'Bills & Utilities'],
  ['INDOSAT', 'Bills & Utilities'],
  ['SMARTFREN', 'Bills & Utilities'],
  ['PULSA', 'Bills & Utilities'],
  ['PAKET DATA', 'Bills & Utilities'],
  ['BPJS', 'Bills & Utilities'],
  ['IPL', 'Bills & Utilities'],
  ['SEWA', 'Bills & Utilities'],
  ['KOS', 'Bills & Utilities'],
  ['NETFLIX', 'Subscriptions'],
  ['SPOTIFY', 'Subscriptions'],
  ['YOUTUBE', 'Subscriptions'],
  ['APPLE COM', 'Subscriptions'],
  ['ICLOUD', 'Subscriptions'],
  ['GOOGLE', 'Subscriptions'],
  ['DISNEY', 'Subscriptions'],
  ['VIDIO', 'Subscriptions'],
  ['CHATGPT', 'Subscriptions'],
  ['OPENAI', 'Subscriptions'],
  ['CLAUDE', 'Subscriptions'],
  ['CANVA', 'Subscriptions'],
  ['APOTEK', 'Health'],
  ['KIMIA FARMA', 'Health'],
  ['GUARDIAN', 'Health'],
  ['WATSONS', 'Health'],
  ['HALODOC', 'Health'],
  ['KLINIK', 'Health'],
  ['HOSPITAL', 'Health'],
  ['RUMAH SAKIT', 'Health'],
  ['DOKTER', 'Health'],
  ['GYM', 'Health'],
  ['FITNESS', 'Health'],
  ['CGV', 'Entertainment'],
  ['XXI', 'Entertainment'],
  ['CINEPOLIS', 'Entertainment'],
  ['TIX ID', 'Entertainment'],
  ['STEAM', 'Entertainment'],
  ['LOKET', 'Entertainment'],
  ['TRAVELOKA', 'Travel'],
  ['TIKET COM', 'Travel'],
  ['AIRASIA', 'Travel'],
  ['GARUDA', 'Travel'],
  ['CITILINK', 'Travel'],
  ['LION', 'Travel'],
  ['AGODA', 'Travel'],
  ['BOOKING COM', 'Travel'],
  ['HOTEL', 'Travel'],
  ['AIRBNB', 'Travel'],
  ['KAI', 'Travel'],
  ['STOCKBIT', 'Investments'],
  ['GOTRADE', 'Investments'],
  ['PLUANG', 'Investments'],
  ['BINANCE', 'Investments'],
  ['MEXC', 'Investments'],
  ['BIBIT', 'Investments'],
  ['AJAIB', 'Investments'],
  ['INDODAX', 'Investments'],
  ['TOKOCRYPTO', 'Investments'],
  ['SEKURITAS', 'Investments'],
  ['REKSA DANA', 'Investments'],
  ['GOPAY', 'E-wallet Top-up'],
  ['OVO', 'E-wallet Top-up'],
  ['DANA', 'E-wallet Top-up'],
  ['SHOPEEPAY', 'E-wallet Top-up'],
  ['LINKAJA', 'E-wallet Top-up'],
  ['TOP UP', 'E-wallet Top-up'],
  ['TOPUP', 'E-wallet Top-up'],
  ['BIAYA ADM', 'Fees & Tax'],
  ['BIAYA ADMIN', 'Fees & Tax'],
  ['ADMIN FEE', 'Fees & Tax'],
  ['BIAYA TRANSFER', 'Fees & Tax'],
  ['PAJAK', 'Fees & Tax'],
  ['MATERAI', 'Fees & Tax'],
  ['BIAYA', 'Fees & Tax'],
  ['FEE', 'Fees & Tax'],
  ['TRANSFER', 'Transfer Out'],
  ['TRSF', 'Transfer Out'],
  ['TRF', 'Transfer Out'],
  ['BI FAST', 'Transfer Out'],
  ['BIFAST', 'Transfer Out'],
  ['KIRIM', 'Transfer Out'],
];

const BUILT_IN_INCOME = [
  ['GAJI', 'Salary'],
  ['SALARY', 'Salary'],
  ['PAYROLL', 'Salary'],
  ['BONUS', 'Bonus'],
  ['THR', 'Bonus'],
  ['BUNGA', 'Interest'],
  ['INTEREST', 'Interest'],
  ['JASA GIRO', 'Interest'],
  ['REFUND', 'Refund'],
  ['PENGEMBALIAN', 'Refund'],
  ['CASHBACK', 'Refund'],
  ['DIVIDEN', 'Investment Return'],
  ['DIVIDEND', 'Investment Return'],
  ['STOCKBIT', 'Investment Return'],
  ['GOTRADE', 'Investment Return'],
  ['PLUANG', 'Investment Return'],
  ['BINANCE', 'Investment Return'],
  ['MEXC', 'Investment Return'],
  ['TRANSFER', 'Transfer In'],
  ['TRSF', 'Transfer In'],
  ['TRF', 'Transfer In'],
  ['BI FAST', 'Transfer In'],
  ['BIFAST', 'Transfer In'],
];

// Words like "TRANSFER" only count when nothing more specific matches,
// so "TRANSFER KE GOPAY" becomes an e-wallet top-up, not a transfer.
const FALLBACK = new Set([
  'TRANSFER', 'TRSF', 'TRF', 'BI FAST', 'BIFAST', 'KIRIM', 'BIAYA', 'FEE', 'TOP UP', 'TOPUP',
]);

// Words that say *how* money moved, not *who* it went to.
const GENERIC = new Set([
  'TRANSFER', 'TRSF', 'TRF', 'KE', 'DARI', 'TO', 'FROM', 'QRIS', 'QR', 'PAYMENT', 'PEMBAYARAN', 'BAYAR', 'DB', 'CR', 'BI', 'FAST', 'BIFAST', 'DEBIT', 'KREDIT', 'CREDIT', 'E', 'BANKING', 'MBCA', 'KLIKBCA', 'MYBCA', 'SWITCHING', 'PT', 'TBK', 'CV', 'VIA', 'THE', 'AND', 'DAN', 'PURCHASE', 'PEMBELIAN', 'TRANSAKSI', 'KARTU', 'CARD', 'ONLINE', 'INDONESIA', 'ID', 'JAKARTA', 'COM', 'WWW', 'FTSCY', 'FTFVA', 'FTVA', 'OTOMATIS', 'TANGGAL', 'TGL', 'BERHASIL', 'SUCCESS', 'PENDING', 'PEND',
]);

/** learned: { KEYWORD: category } from the user's corrections. */
export function suggestCategory(details, isIncome, learned = {}) {
  const text = ' ' + normalize(details) + ' ';
  const valid = categoriesFor(isIncome);

  let hit = null;
  for (const [k, c] of Object.entries(learned)) {
    if (valid.includes(c) && text.includes(' ' + k + ' ') && (!hit || k.length > hit[0].length)) hit = [k, c];
  }
  if (hit) return hit[1];

  let best = null;
  let fallback = null;
  for (const [k, c] of isIncome ? BUILT_IN_INCOME : BUILT_IN_EXPENSE) {
    if (!text.includes(' ' + k + ' ')) continue;
    if (FALLBACK.has(k)) {
      if (!fallback || k.length > fallback[0].length) fallback = [k, c];
    } else if (!best || k.length > best[0].length) {
      best = [k, c];
    }
  }
  return (best || fallback)?.[1] ?? (isIncome ? 'Other Income' : 'Other');
}

/** The keyword remembered when the user fixes a category: "QRIS STARBUCKS SENAYAN" -> "STARBUCKS". */
export function learningKey(details) {
  const words = normalize(details)
    .split(' ')
    .filter((w) => w.length >= 2 && !GENERIC.has(w) && /\p{L}/u.test(w) && (w.match(/\d/g) || []).length <= 2);
  if (!words.length) return null;
  if (words[0].length >= 5) return words[0];
  return words.slice(0, 2).join(' ');
}
