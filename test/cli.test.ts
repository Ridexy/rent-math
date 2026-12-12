import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';

const cli = (...args: string[]) => execFileSync('node', ['bin/cli.js', ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });

describe('cli', () => {
  it('affordability uses the 30% rule by default', () => {
    expect(JSON.parse(cli('afford', '60000', '--json')).budget).toBe(1500);
  });
  it('income needed uses 40x', () => {
    expect(cli('income', '1850')).toContain('$74,000.00');
  });
  it('prorates a move-in by days in the month', () => {
    expect(JSON.parse(cli('prorate', '1850', '2026-12-15', '--method', 'month', '--json')).amount).toBe(1014.52);
  });
  it('splits to the cent', () => {
    const r = JSON.parse(cli('split', '1000', '3', '--json'));
    expect(r.total.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(1000, 6);
  });
  it('rejects bad dates', () => {
    expect(() => cli('prorate', '1850', '2026-13-01')).toThrow();
  });
});
