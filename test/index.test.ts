import { describe, expect, it } from 'vitest';
import {
  addMonthsISO, affordability, allocate, amountInWords, daysInclusive, incomeNeeded, monthlyIncome, nextReceiptNo,
  parseMoney, prorate, prorateRange, splitRent,
} from '../src/index';

describe('parseMoney', () => {
  it('accepts common formats', () => {
    expect(parseMoney('1,850')).toBe(1850);
    expect(parseMoney('$1850.50')).toBe(1850.5);
    expect(parseMoney(' 900 ')).toBe(900);
    expect(parseMoney('.5')).toBe(0.5);
  });
  it('rejects junk and negatives', () => {
    for (const s of ['', 'abc', '-5', '1.2.3', '12a']) expect(parseMoney(s)).toBeNull();
  });
});

describe('affordability', () => {
  it('converts income periods to monthly', () => {
    expect(monthlyIncome(60000, 'year')).toBe(5000);
    expect(monthlyIncome(2000, 'biweekly')).toBeCloseTo(4333.33, 2);
    expect(monthlyIncome(1000, 'week')).toBeCloseTo(4333.33, 2);
    expect(monthlyIncome(20, 'hour', 40)).toBeCloseTo(3466.67, 2);
  });
  it('30% rule equals annual income / 40', () => {
    const a = affordability({ grossMonthly: 5000 });
    expect(a.rule30).toBe(1500);
    expect(a.rule30).toBe(60000 / 40);
    expect(a.budget).toBe(1500);
    expect(a.limitedBy).toBe('rule30');
    expect(a.debtCap).toBeNull();
    expect(a.needsCap).toBeNull();
  });
  it('debts lower the budget when rent + debts would pass 36%', () => {
    const a = affordability({ grossMonthly: 5000, debts: 500 });
    expect(a.debtCap).toBe(1300);
    expect(a.budget).toBe(1300);
    expect(a.limitedBy).toBe('debt');
    // Small debts don't bite: 36% - 100 = 1700 > 1500.
    expect(affordability({ grossMonthly: 5000, debts: 100 }).limitedBy).toBe('rule30');
  });
  it('50/30/20 uses take-home pay minus debts and essentials', () => {
    const a = affordability({ grossMonthly: 5000, takeHomeMonthly: 3800, essentials: 600 });
    expect(a.needsCap).toBe(1300);
    expect(a.budget).toBe(1300);
    expect(a.limitedBy).toBe('needs');
    expect(affordability({ grossMonthly: 1000, takeHomeMonthly: 900, essentials: 2000 }).budget).toBe(0);
  });
  it('income needed for a rent', () => {
    expect(incomeNeeded(1500)).toEqual({ annual40x: 60000, monthly3x: 4500, annual3x: 54000, monthly2_5x: 3750 });
  });
});

describe('prorate', () => {
  it('move-in, days-in-month method (most common)', () => {
    const p = prorate(1500, '2026-09-20', 'in', 'month')!;
    expect(p.daysCharged).toBe(11); // Sep 20-30 inclusive
    expect(p.basisDays).toBe(30);
    expect(p.amount).toBe(550);
    expect(p.from).toBe('2026-09-20');
    expect(p.to).toBe('2026-09-30');
  });
  it('move-out includes the move-out day', () => {
    const p = prorate(1550, '2026-03-10', 'out', 'month')!;
    expect(p.daysCharged).toBe(10);
    expect(p.amount).toBe(500);
    expect(p.from).toBe('2026-03-01');
  });
  it('yearly method uses 365 or 366 days', () => {
    const p = prorate(1200, '2026-02-15', 'in', 'year')!;
    expect(p.daysCharged).toBe(14);
    expect(p.basisDays).toBe(365);
    expect(p.amount).toBe(552.33); // 1200*12/365*14
    expect(prorate(1200, '2028-02-15', 'in', 'year')!.basisDays).toBe(366);
    expect(prorate(1200, '2028-02-15', 'in', 'year')!.daysCharged).toBe(15);
  });
  it("banker's month divides by 30", () => {
    const p = prorate(1500, '2026-01-22', 'in', 'banker')!;
    expect(p.daysCharged).toBe(10);
    expect(p.amount).toBe(500);
  });
  it('a whole month is exactly the rent, never more', () => {
    for (const m of ['month', 'year', 'banker'] as const) {
      expect(prorate(1234.56, '2026-01-01', 'in', m)!.amount).toBe(1234.56);
      expect(prorate(1234.56, '2026-01-31', 'out', m)!.amount).toBe(1234.56);
    }
  });
  it('rejects bad dates', () => {
    expect(prorate(1000, '2026-02-30', 'in', 'month')).toBeNull();
    expect(prorate(1000, 'soon', 'in', 'month')).toBeNull();
  });
  it('range across months', () => {
    const r = prorateRange(1500, '2026-09-20', '2026-11-05')!;
    expect(r.months.map((m) => m.days)).toEqual([11, 31, 5]);
    expect(r.months[1].amount).toBe(1500);
    expect(r.total).toBe(round(550 + 1500 + (1500 / 30) * 5));
    expect(prorateRange(1500, '2026-09-20', '2026-09-19')).toBeNull();
  });
  it('date helpers', () => {
    expect(daysInclusive('2026-12-30', '2027-01-02')).toBe(4);
    expect(addMonthsISO('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsISO('2026-12-05', 1)).toBe('2027-01-05');
  });
});

const round = (n: number) => Math.round(n * 100) / 100;

describe('split', () => {
  it('allocate keeps cents exact', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([33.34, 33.33, 33.33]);
    expect(allocate(0.05, [1, 1])).toEqual([0.03, 0.02]);
    expect(allocate(90, [0, 0])).toEqual([45, 45]);
  });
  it('equal and by income', () => {
    const people = [{ name: 'A', income: 60000, room: 0 }, { name: 'B', income: 40000, room: 0 }];
    expect(splitRent(2000, people, 'equal').rent).toEqual([1000, 1000]);
    expect(splitRent(2000, people, 'income').rent).toEqual([1200, 800]);
  });
  it('by room size with a shared-space portion', () => {
    const people = [{ name: 'A', income: 0, room: 200 }, { name: 'B', income: 0, room: 100 }];
    // 40% shared: 800 split equally = 400 each; 1200 by size = 800 / 400.
    const r = splitRent(2000, people, 'room', { sharedPct: 40 });
    expect(r.rent).toEqual([1200, 800]);
    expect(splitRent(2000, people, 'room', { sharedPct: 100 }).rent).toEqual([1000, 1000]);
  });
  it('utilities split equally and totals add up', () => {
    const people = [1, 2, 3].map((i) => ({ name: String(i), income: i * 10000, room: 100 }));
    const r = splitRent(2500, people, 'income', { utilities: 200 });
    expect(r.utilities).toEqual([66.67, 66.67, 66.66]);
    expect(round(r.total.reduce((s, x) => s + x, 0))).toBe(2700);
  });
});

describe('receipts', () => {
  it('amount in words', () => {
    expect(amountInWords(1250.5)).toBe('One thousand two hundred fifty and 50/100');
    expect(amountInWords(15)).toBe('Fifteen and 00/100');
    expect(amountInWords(2001000.99)).toBe('Two million one thousand and 99/100');
    expect(amountInWords(0)).toBe('Zero and 00/100');
    expect(amountInWords(42)).toBe('Forty-two and 00/100');
  });
  it('next receipt number', () => {
    expect(nextReceiptNo('R-007')).toBe('R-008');
    expect(nextReceiptNo('12')).toBe('13');
    expect(nextReceiptNo('099')).toBe('100');
    expect(nextReceiptNo('')).toBe('1');
    expect(nextReceiptNo('2026-03A')).toBe('2026-04A');
  });
});
