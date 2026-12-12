/** All rent arithmetic. Pure functions, no DOM; unit tested in rent.test.ts. */
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
/** Parse a money-ish string: "1,850", "$1850.50", " 1850 " -> number, or null if not a non-negative number. */
export function parseMoney(s) {
    const t = (s ?? '').replace(/[\s,$£€]/g, '');
    if (!t)
        return null;
    if (!/^\d*\.?\d+$/.test(t) && !/^\d+\.$/.test(t))
        return null;
    const n = Number(t);
    return isFinite(n) && n >= 0 ? n : null;
}
export function money(n, cur = '$') {
    const neg = n < 0;
    const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${neg ? '-' : ''}${cur}${s}`;
}
/** Whole-dollar display for budgets ("$1,875"). */
export function moneyRound(n, cur = '$') {
    return `${cur}${Math.round(n).toLocaleString('en-US')}`;
}
/** Convert an income figure to gross per month. Hourly uses hours per week x 52 / 12. */
export function monthlyIncome(amount, per, hoursPerWeek = 40) {
    switch (per) {
        case 'year': return amount / 12;
        case 'month': return amount;
        case 'biweekly': return (amount * 26) / 12;
        case 'week': return (amount * 52) / 12;
        case 'hour': return (amount * hoursPerWeek * 52) / 12;
    }
}
export function affordability(input) {
    const g = Math.max(0, input.grossMonthly);
    const debts = Math.max(0, input.debts ?? 0);
    const rule30 = g * 0.3;
    const debtCap = debts > 0 ? Math.max(0, g * 0.36 - debts) : null;
    const th = input.takeHomeMonthly;
    const needsCap = th != null && th > 0 ? Math.max(0, th * 0.5 - debts - Math.max(0, input.essentials ?? 0)) : null;
    let budget = rule30;
    let limitedBy = 'rule30';
    if (debtCap != null && debtCap < budget) {
        budget = debtCap;
        limitedBy = 'debt';
    }
    if (needsCap != null && needsCap < budget) {
        budget = needsCap;
        limitedBy = 'needs';
    }
    return { grossMonthly: g, rule30, comfortable: g * 0.25, stretch: g * 0.35, debtCap, needsCap, budget, limitedBy };
}
/** Income landlords usually ask for: 40x the monthly rent per year, or 3x the rent per month. */
export function incomeNeeded(rent) {
    return { annual40x: rent * 40, monthly3x: rent * 3, annual3x: rent * 36, monthly2_5x: rent * 2.5 };
}
/* ------------------------------------------------------------------ */
/* Dates                                                                */
/* ------------------------------------------------------------------ */
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
export function parseISO(s) {
    const r = ISO.exec(s ?? '');
    if (!r)
        return null;
    const y = +r[1], m = +r[2], d = +r[3];
    if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m))
        return null;
    return { y, m, d };
}
export function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function formatDate(s, style = 'long') {
    const p = parseISO(s);
    if (!p)
        return '';
    const mon = MONTHS[p.m - 1];
    return style === 'long' ? `${mon} ${p.d}, ${p.y}` : `${mon.slice(0, 3)} ${p.d}, ${p.y}`;
}
export const monthName = (m) => MONTHS[m - 1];
const pad = (n) => String(n).padStart(2, '0');
export const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
/** Days from a to b inclusive (both ISO). Negative/zero if b is before a. */
export function daysInclusive(a, b) {
    const pa = parseISO(a), pb = parseISO(b);
    if (!pa || !pb)
        return 0;
    return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000) + 1;
}
export function addDaysISO(s, n) {
    const p = parseISO(s);
    if (!p)
        return s;
    const t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
/** Same day next month, clamped to the month's last day (Jan 31 -> Feb 28/29). */
export function addMonthsISO(s, n) {
    const p = parseISO(s);
    if (!p)
        return s;
    const idx = p.y * 12 + (p.m - 1) + n;
    const y = Math.floor(idx / 12), m = (idx % 12) + 1;
    return iso(y, m, Math.min(p.d, daysInMonth(y, m)));
}
/**
 * Prorated rent for a move-in (date through the end of that month, inclusive)
 * or a move-out (1st of the month through the date, inclusive).
 * - month:  rent / days in that month
 * - year:   rent x 12 / 365 (366 in a leap year)
 * - banker: rent / 30 (a "banker's month"), times the actual days
 * Never more than one month's rent; a whole month is exactly the rent.
 */
export function prorate(rent, date, type, method) {
    const p = parseISO(date);
    if (!p || !(rent >= 0))
        return null;
    const dim = daysInMonth(p.y, p.m);
    const from = type === 'in' ? date : iso(p.y, p.m, 1);
    const to = type === 'in' ? iso(p.y, p.m, dim) : date;
    const days = type === 'in' ? dim - p.d + 1 : p.d;
    let basisDays;
    let dailyRate;
    if (method === 'month') {
        basisDays = dim;
        dailyRate = rent / dim;
    }
    else if (method === 'year') {
        basisDays = isLeap(p.y) ? 366 : 365;
        dailyRate = (rent * 12) / basisDays;
    }
    else {
        basisDays = 30;
        dailyRate = rent / 30;
    }
    return { method, daysCharged: days, basisDays, dailyRate, amount: round2(days >= dim ? rent : Math.min(rent, dailyRate * days)), from, to };
}
/** Rent for any span of days (e.g. a lease that starts mid-month and ends mid-month), using the month method per month. */
export function prorateRange(rent, start, end) {
    const a = parseISO(start), b = parseISO(end);
    if (!a || !b || daysInclusive(start, end) < 1 || !(rent >= 0))
        return null;
    const months = [];
    let y = a.y, m = a.m;
    for (let guard = 0; guard < 240; guard++) {
        const dim = daysInMonth(y, m);
        const first = y === a.y && m === a.m ? a.d : 1;
        const last = y === b.y && m === b.m ? b.d : dim;
        const days = last - first + 1;
        months.push({ label: `${monthName(m)} ${y}`, days, dim, amount: days === dim ? round2(rent) : round2((rent / dim) * days) });
        if (y === b.y && m === b.m)
            break;
        m++;
        if (m > 12) {
            m = 1;
            y++;
        }
    }
    return { months, total: round2(months.reduce((s, x) => s + x.amount, 0)) };
}
/**
 * Split an amount into cents so the parts add up exactly (largest-remainder rounding).
 * Weights must be >= 0; if they are all 0, splits equally.
 */
export function allocate(total, weights) {
    const n = weights.length;
    if (!n)
        return [];
    const cents = Math.round(total * 100);
    const sum = weights.reduce((s, w) => s + Math.max(0, w), 0);
    const w = sum > 0 ? weights.map((x) => Math.max(0, x) / sum) : weights.map(() => 1 / n);
    const raw = w.map((x) => x * cents);
    const floor = raw.map(Math.floor);
    let left = cents - floor.reduce((s, x) => s + x, 0);
    const order = raw.map((x, i) => [x - Math.floor(x), i]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
    for (let k = 0; left > 0; k = (k + 1) % n, left--)
        floor[order[k][1]]++;
    return floor.map((c) => c / 100);
}
/**
 * equal:  everyone pays the same.
 * income: rent in proportion to income.
 * room:   `sharedPct` of the rent covers shared space (kitchen, living room) and is split equally;
 *         the rest is split by bedroom size.
 * Utilities are always split equally.
 */
export function splitRent(rent, people, method, opts = {}) {
    const n = people.length;
    let rentParts;
    if (method === 'equal')
        rentParts = allocate(rent, people.map(() => 1));
    else if (method === 'income')
        rentParts = allocate(rent, people.map((p) => p.income));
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
function under1000(n) {
    const h = Math.floor(n / 100), r = n % 100;
    const parts = [];
    if (h)
        parts.push(`${ONES[h]} hundred`);
    if (r)
        parts.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : ''));
    return parts.join(' ');
}
/** 1250.5 -> "One thousand two hundred fifty and 50/100" (check style). */
export function amountInWords(amount) {
    if (!(amount >= 0) || amount >= 1e12)
        return '';
    const cents = Math.round(amount * 100);
    let whole = Math.floor(cents / 100);
    const c = cents % 100;
    if (whole === 0)
        return `Zero and ${pad(c)}/100`;
    const scales = ['', 'thousand', 'million', 'billion'];
    const chunks = [];
    for (let i = 0; whole > 0; i++, whole = Math.floor(whole / 1000)) {
        const part = whole % 1000;
        if (part)
            chunks.unshift(under1000(part) + (scales[i] ? ' ' + scales[i] : ''));
    }
    const words = chunks.join(' ');
    return `${words[0].toUpperCase()}${words.slice(1)} and ${pad(c)}/100`;
}
/** "R-007" -> "R-008"; "12" -> "13"; "" -> "1". Keeps zero padding and any prefix. */
export function nextReceiptNo(s) {
    const m = /^(.*?)(\d+)(\D*)$/.exec(s ?? '');
    if (!m)
        return s ? `${s}-2` : '1';
    const n = String(Number(m[2]) + 1).padStart(m[2].length, '0');
    return `${m[1]}${n}${m[3]}`;
}
