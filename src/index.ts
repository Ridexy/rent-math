/** All rent arithmetic. Pure functions, no DOM; unit tested in rent.test.ts. */

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Parse a money-ish string: "1,850", "$1850.50", " 1850 " -> number, or null if not a non-negative number. */
export function parseMoney(s: string): number | null {
  const t = (s ?? '').replace(/[\s,$£€]/g, '');
  if (!t) return null;
  if (!/^\d*\.?\d+$/.test(t) && !/^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return isFinite(n) && n >= 0 ? n : null;
}

export function money(n: number, cur = '$'): string {
  const neg = n < 0;
  const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${neg ? '-' : ''}${cur}${s}`;
}

/** Whole-dollar display for budgets ("$1,875"). */
export function moneyRound(n: number, cur = '$'): string {
  return `${cur}${Math.round(n).toLocaleString('en-US')}`;
}

/* ------------------------------------------------------------------ */
/* Affordability                                                        */
/* ------------------------------------------------------------------ */

export type IncomePeriod = 'year' | 'month' | 'biweekly' | 'week' | 'hour';

/** Convert an income figure to gross per month. Hourly uses hours per week x 52 / 12. */
export function monthlyIncome(amount: number, per: IncomePeriod, hoursPerWeek = 40): number {
  switch (per) {
    case 'year': return amount / 12;
    case 'month': return amount;
    case 'biweekly': return (amount * 26) / 12;
    case 'week': return (amount * 52) / 12;
    case 'hour': return (amount * hoursPerWeek * 52) / 12;
  }
}

export type Affordability = {
  grossMonthly: number;
  /** 30% of gross monthly income (identical to annual income / 40). */
  rule30: number;
  comfortable: number; // 25%
  stretch: number; // 35%
  /** Rent + monthly debt payments kept under 36% of gross. null when no debts entered. */
  debtCap: number | null;
  /** 50/30/20: half of take-home pay for needs, minus debts and other essentials. null without take-home. */
  needsCap: number | null;
  /** The lowest of the caps that apply. */
  budget: number;
  /** Which rule set the budget. */
  limitedBy: 'rule30' | 'debt' | 'needs';
};

export function affordability(input: { grossMonthly: number; debts?: number; takeHomeMonthly?: number | null; essentials?: number }): Affordability {
  const g = Math.max(0, input.grossMonthly);
  const debts = Math.max(0, input.debts ?? 0);
  const rule30 = g * 0.3;
  const debtCap = debts > 0 ? Math.max(0, g * 0.36 - debts) : null;
  const th = input.takeHomeMonthly;
  const needsCap = th != null && th > 0 ? Math.max(0, th * 0.5 - debts - Math.max(0, input.essentials ?? 0)) : null;
  let budget = rule30;
  let limitedBy: Affordability['limitedBy'] = 'rule30';
  if (debtCap != null && debtCap < budget) { budget = debtCap; limitedBy = 'debt'; }
  if (needsCap != null && needsCap < budget) { budget = needsCap; limitedBy = 'needs'; }
  return { grossMonthly: g, rule30, comfortable: g * 0.25, stretch: g * 0.35, debtCap, needsCap, budget, limitedBy };
}

/** Income landlords usually ask for: 40x the monthly rent per year, or 3x the rent per month. */
export function incomeNeeded(rent: number) {
  return { annual40x: rent * 40, monthly3x: rent * 3, annual3x: rent * 36, monthly2_5x: rent * 2.5 };
}

/* ------------------------------------------------------------------ */
/* Dates                                                                */
/* ------------------------------------------------------------------ */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseISO(s: string): { y: number; m: number; d: number } | null {
  const r = ISO.exec(s ?? '');
  if (!r) return null;
  const y = +r[1], m = +r[2], d = +r[3];
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function formatDate(s: string, style: 'long' | 'short' = 'long'): string {
  const p = parseISO(s);
  if (!p) return '';
  const mon = MONTHS[p.m - 1];
  return style === 'long' ? `${mon} ${p.d}, ${p.y}` : `${mon.slice(0, 3)} ${p.d}, ${p.y}`;
}

export const monthName = (m: number) => MONTHS[m - 1];

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Days from a to b inclusive (both ISO). Negative/zero if b is before a. */
export function daysInclusive(a: string, b: string): number {
  const pa = parseISO(a), pb = parseISO(b);
  if (!pa || !pb) return 0;
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000) + 1;
}

export function addDaysISO(s: string, n: number): string {
  const p = parseISO(s);
  if (!p) return s;
  const t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Same day next month, clamped to the month's last day (Jan 31 -> Feb 28/29). */
export function addMonthsISO(s: string, n: number): string {
  const p = parseISO(s);
  if (!p) return s;
  const idx = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(idx / 12), m = (idx % 12) + 1;
  return iso(y, m, Math.min(p.d, daysInMonth(y, m)));
}

/* ------------------------------------------------------------------ */
/* Prorated rent                                                        */
/* ------------------------------------------------------------------ */

export type ProrateMethod = 'month' | 'year' | 'banker';
export type ProrateType = 'in' | 'out';

export type Proration = {
  method: ProrateMethod;
  daysCharged: number;
  /** Days in the billing month (for 'banker' this is always 30). */
  basisDays: number;
  dailyRate: number; // unrounded
  amount: number; // rounded to cents
  from: string;
  to: string;
};

/**
 * Prorated rent for a move-in (date through the end of that month, inclusive)
 * or a move-out (1st of the month through the date, inclusive).
 * - month:  rent / days in that month
 * - year:   rent x 12 / 365 (366 in a leap year)
 * - banker: rent / 30 (a "banker's month"), times the actual days
 * Never more than one month's rent; a whole month is exactly the rent.
 */
export function prorate(rent: number, date: string, type: ProrateType, method: ProrateMethod): Proration | null {
  const p = parseISO(date);
  if (!p || !(rent >= 0)) return null;
  const dim = daysInMonth(p.y, p.m);
  const from = type === 'in' ? date : iso(p.y, p.m, 1);
  const to = type === 'in' ? iso(p.y, p.m, dim) : date;
  const days = type === 'in' ? dim - p.d + 1 : p.d;
  let basisDays: number;
  let dailyRate: number;
  if (method === 'month') { basisDays = dim; dailyRate = rent / dim; }
  else if (method === 'year') { basisDays = isLeap(p.y) ? 366 : 365; dailyRate = (rent * 12) / basisDays; }
  else { basisDays = 30; dailyRate = rent / 30; }
  return { method, daysCharged: days, basisDays, dailyRate, amount: round2(days >= dim ? rent : Math.min(rent, dailyRate * days)), from, to };
}

/** Rent for any span of days (e.g. a lease that starts mid-month and ends mid-month), using the month method per month. */
export function prorateRange(rent: number, start: string, end: string): { months: { label: string; days: number; dim: number; amount: number }[]; total: number } | null {
  const a = parseISO(start), b = parseISO(end);
  if (!a || !b || daysInclusive(start, end) < 1 || !(rent >= 0)) return null;
  const months: { label: string; days: number; dim: number; amount: number }[] = [];
  let y = a.y, m = a.m;
  for (let guard = 0; guard < 240; guard++) {
    const dim = daysInMonth(y, m);
    const first = y === a.y && m === a.m ? a.d : 1;
    const last = y === b.y && m === b.m ? b.d : dim;
    const days = last - first + 1;
    months.push({ label: `${monthName(m)} ${y}`, days, dim, amount: days === dim ? round2(rent) : round2((rent / dim) * days) });
    if (y === b.y && m === b.m) break;
    m++; if (m > 12) { m = 1; y++; }
  }
  return { months, total: round2(months.reduce((s, x) => s + x.amount, 0)) };
}

/* ------------------------------------------------------------------ */
/* Rent split                                                           */
/* ------------------------------------------------------------------ */

export type SplitMethod = 'equal' | 'income' | 'room';
export type Person = { name: string; income: number; room: number };

/**
 * Split an amount into cents so the parts add up exactly (largest-remainder rounding).
 * Weights must be >= 0; if they are all 0, splits equally.
 */
export function allocate(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (!n) return [];
  const cents = Math.round(total * 100);
  const sum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  const w = sum > 0 ? weights.map((x) => Math.max(0, x) / sum) : weights.map(() => 1 / n);
  const raw = w.map((x) => x * cents);
  const floor = raw.map(Math.floor);
  let left = cents - floor.reduce((s, x) => s + x, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
  for (let k = 0; left > 0; k = (k + 1) % n, left--) floor[order[k][1]]++;
  return floor.map((c) => c / 100);
}

export type SplitResult = { rent: number[]; utilities: number[]; total: number[]; share: number[] };

/**
 * equal:  everyone pays the same.
 * income: rent in proportion to income.
 * room:   `sharedPct` of the rent covers shared space (kitchen, living room) and is split equally;
 *         the rest is split by bedroom size.
 * Utilities are always split equally.
 */
export function splitRent(rent: number, people: Person[], method: SplitMethod, opts: { utilities?: number; sharedPct?: number } = {}): SplitResult {
  const n = people.length;
  let rentParts: number[];
  if (method === 'equal') rentParts = allocate(rent, people.map(() => 1));
  else if (method === 'income') rentParts = allocate(rent, people.map((p) => p.income));
  else {
    const shared = Math.min(100, Math.max(0, opts.sharedPct ?? 40)) / 100;
    const totalRoom = people.reduce((s, p) => s + Math.max(0, p.room), 0);
    // Weight = equal slice of the shared part + room-size slice of the private part.
    const weights = people.map((p) => shared / n + (1 - shared) * (totalRoom > 0 ? Math.max(0, p.room) / totalRoom : 1 / n));
    rentParts = allocate(rent, weights);
  }
  const utilities = allocate(Math.max(0, opts.utilities ?? 0), people.map(() => 1));
  const total = rentParts.map((r, i) => round2(r + utilities[i]));
  const grand = total.reduce((s, x) => s + x, 0);
  return { rent: rentParts, utilities, total, share: total.map((t) => (grand > 0 ? t / grand : 0)) };
}

/* ------------------------------------------------------------------ */
/* Receipts                                                             */
/* ------------------------------------------------------------------ */

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function under1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} hundred`);
  if (r) parts.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : ''));
  return parts.join(' ');
}

/** 1250.5 -> "One thousand two hundred fifty and 50/100" (check style). */
export function amountInWords(amount: number): string {
  if (!(amount >= 0) || amount >= 1e12) return '';
  const cents = Math.round(amount * 100);
  let whole = Math.floor(cents / 100);
  const c = cents % 100;
  if (whole === 0) return `Zero and ${pad(c)}/100`;
  const scales = ['', 'thousand', 'million', 'billion'];
  const chunks: string[] = [];
  for (let i = 0; whole > 0; i++, whole = Math.floor(whole / 1000)) {
    const part = whole % 1000;
    if (part) chunks.unshift(under1000(part) + (scales[i] ? ' ' + scales[i] : ''));
  }
  const words = chunks.join(' ');
  return `${words[0].toUpperCase()}${words.slice(1)} and ${pad(c)}/100`;
}

/** "R-007" -> "R-008"; "12" -> "13"; "" -> "1". Keeps zero padding and any prefix. */
export function nextReceiptNo(s: string): string {
  const m = /^(.*?)(\d+)(\D*)$/.exec(s ?? '');
  if (!m) return s ? `${s}-2` : '1';
  const n = String(Number(m[2]) + 1).padStart(m[2].length, '0');
  return `${m[1]}${n}${m[3]}`;
}
