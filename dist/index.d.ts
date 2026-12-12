/** All rent arithmetic. Pure functions, no DOM; unit tested in rent.test.ts. */
export declare const round2: (n: number) => number;
/** Parse a money-ish string: "1,850", "$1850.50", " 1850 " -> number, or null if not a non-negative number. */
export declare function parseMoney(s: string): number | null;
export declare function money(n: number, cur?: string): string;
/** Whole-dollar display for budgets ("$1,875"). */
export declare function moneyRound(n: number, cur?: string): string;
export type IncomePeriod = 'year' | 'month' | 'biweekly' | 'week' | 'hour';
/** Convert an income figure to gross per month. Hourly uses hours per week x 52 / 12. */
export declare function monthlyIncome(amount: number, per: IncomePeriod, hoursPerWeek?: number): number;
export type Affordability = {
    grossMonthly: number;
    /** 30% of gross monthly income (identical to annual income / 40). */
    rule30: number;
    comfortable: number;
    stretch: number;
    /** Rent + monthly debt payments kept under 36% of gross. null when no debts entered. */
    debtCap: number | null;
    /** 50/30/20: half of take-home pay for needs, minus debts and other essentials. null without take-home. */
    needsCap: number | null;
    /** The lowest of the caps that apply. */
    budget: number;
    /** Which rule set the budget. */
    limitedBy: 'rule30' | 'debt' | 'needs';
};
export declare function affordability(input: {
    grossMonthly: number;
    debts?: number;
    takeHomeMonthly?: number | null;
    essentials?: number;
}): Affordability;
/** Income landlords usually ask for: 40x the monthly rent per year, or 3x the rent per month. */
export declare function incomeNeeded(rent: number): {
    annual40x: number;
    monthly3x: number;
    annual3x: number;
    monthly2_5x: number;
};
export declare function parseISO(s: string): {
    y: number;
    m: number;
    d: number;
} | null;
export declare function daysInMonth(y: number, m: number): number;
export declare const isLeap: (y: number) => boolean;
export declare function formatDate(s: string, style?: 'long' | 'short'): string;
export declare const monthName: (m: number) => string;
export declare const iso: (y: number, m: number, d: number) => string;
/** Days from a to b inclusive (both ISO). Negative/zero if b is before a. */
export declare function daysInclusive(a: string, b: string): number;
export declare function addDaysISO(s: string, n: number): string;
/** Same day next month, clamped to the month's last day (Jan 31 -> Feb 28/29). */
export declare function addMonthsISO(s: string, n: number): string;
export type ProrateMethod = 'month' | 'year' | 'banker';
export type ProrateType = 'in' | 'out';
export type Proration = {
    method: ProrateMethod;
    daysCharged: number;
    /** Days in the billing month (for 'banker' this is always 30). */
    basisDays: number;
    dailyRate: number;
    amount: number;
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
export declare function prorate(rent: number, date: string, type: ProrateType, method: ProrateMethod): Proration | null;
/** Rent for any span of days (e.g. a lease that starts mid-month and ends mid-month), using the month method per month. */
export declare function prorateRange(rent: number, start: string, end: string): {
    months: {
        label: string;
        days: number;
        dim: number;
        amount: number;
    }[];
    total: number;
} | null;
export type SplitMethod = 'equal' | 'income' | 'room';
export type Person = {
    name: string;
    income: number;
    room: number;
};
/**
 * Split an amount into cents so the parts add up exactly (largest-remainder rounding).
 * Weights must be >= 0; if they are all 0, splits equally.
 */
export declare function allocate(total: number, weights: number[]): number[];
export type SplitResult = {
    rent: number[];
    utilities: number[];
    total: number[];
    share: number[];
};
/**
 * equal:  everyone pays the same.
 * income: rent in proportion to income.
 * room:   `sharedPct` of the rent covers shared space (kitchen, living room) and is split equally;
 *         the rest is split by bedroom size.
 * Utilities are always split equally.
 */
export declare function splitRent(rent: number, people: Person[], method: SplitMethod, opts?: {
    utilities?: number;
    sharedPct?: number;
}): SplitResult;
/** 1250.5 -> "One thousand two hundred fifty and 50/100" (check style). */
export declare function amountInWords(amount: number): string;
/** "R-007" -> "R-008"; "12" -> "13"; "" -> "1". Keeps zero padding and any prefix. */
export declare function nextReceiptNo(s: string): string;
