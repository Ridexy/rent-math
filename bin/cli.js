#!/usr/bin/env node
// rent-math: rent affordability, prorated rent and roommate splits from the command line.
// Zero dependencies. Full calculators and rent receipt PDFs: https://rentcents.xyz

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  affordability, incomeNeeded, monthlyIncome, parseMoney, money, prorate, prorateRange, splitRent, formatDate,
} from '../dist/index.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const SITE = 'https://rentcents.xyz';

const HELP = `
rent-math v${pkg.version}
Rent affordability, income needed, prorated rent and roommate splits.

Usage
  npx rent-math afford <income> [--per year|month|biweekly|week|hour] [--debts <n>]
                                [--take-home <n>] [--essentials <n>] [--hours <n>]
  npx rent-math income <rent>
  npx rent-math prorate <rent> <YYYY-MM-DD> [--out] [--method month|year|banker]
  npx rent-math prorate <rent> <start YYYY-MM-DD> <end YYYY-MM-DD>
  npx rent-math split <rent> <people> [--by equal|income|room] [--utilities <n>] [--shared <pct>]

Examples
  npx rent-math afford 65000
  npx rent-math afford 28 --per hour --debts 400
  npx rent-math income 1850
  npx rent-math prorate 1850 2026-12-15
  npx rent-math prorate 1850 2026-12-10 --out --method banker
  npx rent-math prorate 1850 2026-12-15 2027-02-10
  npx rent-math split 2400 3 --utilities 180
  npx rent-math split 2400 "Ana:70000,Ben:45000" --by income
  npx rent-math split 3000 "Ana:0:180,Ben:0:120,Cy:0:100" --by room --shared 40

  <people> is a count, or a comma list of name[:income[:room size]].
  Add --json to any command for machine-readable output.

Calculators, the rent receipt generator and shareable results: ${SITE}
`;

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (color ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const bold = c(1), dim = c(2), green = c(32), cyan = c(36);

function parseArgs(argv) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '-v' || a === '--version') opts.version = true;
    else if (a === '--json' || a === '--out') opts[a.slice(2)] = true;
    else if (a.startsWith('--')) {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      opts[a.slice(2)] = argv[++i];
    } else pos.push(a);
  }
  return { pos, opts };
}

function num(s, what) {
  const n = parseMoney(String(s ?? ''));
  if (n == null) throw new Error(`${what} must be a number (got "${s ?? ''}")`);
  return n;
}

const row = (label, value, note = '') => console.log(`  ${label.padEnd(34)} ${bold(String(value).padStart(12))}${note ? '  ' + dim(note) : ''}`);
const line = () => console.log(dim('  ' + '─'.repeat(60)));
const footer = (text, path = '/') => console.log('\n' + dim(`  ${text} `) + cyan(SITE + path) + '\n');

function cmdAfford(pos, opts) {
  const per = opts.per || 'year';
  if (!['year', 'month', 'biweekly', 'week', 'hour'].includes(per)) throw new Error('--per must be year, month, biweekly, week or hour');
  const gross = monthlyIncome(num(pos[0], 'income'), per, opts.hours ? num(opts.hours, '--hours') : 40);
  const res = affordability({
    grossMonthly: gross,
    debts: opts.debts ? num(opts.debts, '--debts') : 0,
    takeHomeMonthly: opts['take-home'] ? num(opts['take-home'], '--take-home') : null,
    essentials: opts.essentials ? num(opts.essentials, '--essentials') : 0,
  });
  if (opts.json) return void console.log(JSON.stringify(res, null, 2));
  const why = { rule30: '30% of gross income', debt: 'keeps rent + debts under 36% of gross', needs: '50/30/20 budget on take-home pay' };
  console.log('');
  row('Gross monthly income', money(res.grossMonthly));
  line();
  row('Comfortable (25%)', money(res.comfortable));
  row('30% rule', money(res.rule30));
  row('Stretch (35%)', money(res.stretch));
  if (res.debtCap != null) row('Debt-to-income cap (36%)', money(res.debtCap));
  if (res.needsCap != null) row('50/30/20 needs cap', money(res.needsCap));
  line();
  console.log(`  ${bold('Rent you can afford'.padEnd(34))} ${green(bold(money(res.budget).padStart(12)))}  ${dim(why[res.limitedBy])}`);
  footer('Try other incomes and debts:', '/');
}

function cmdIncome(pos, opts) {
  const rent = num(pos[0], 'rent');
  const res = incomeNeeded(rent);
  if (opts.json) return void console.log(JSON.stringify({ rent, ...res }, null, 2));
  console.log('');
  row('Monthly rent', money(rent));
  line();
  row('40x rule (yearly income)', money(res.annual40x), 'most common landlord check');
  row('3x rule (monthly income)', money(res.monthly3x), `= ${money(res.annual3x)} a year`);
  row('2.5x rule (monthly income)', money(res.monthly2_5x));
  footer('See how much rent your income supports:', '/');
}

function cmdProrate(pos, opts) {
  const rent = num(pos[0], 'rent');
  if (pos.length >= 3) {
    const res = prorateRange(rent, pos[1], pos[2]);
    if (!res) throw new Error('Dates must be YYYY-MM-DD, with the end on or after the start');
    if (opts.json) return void console.log(JSON.stringify({ rent, start: pos[1], end: pos[2], ...res }, null, 2));
    console.log(`\n  ${dim(`${formatDate(pos[1])} to ${formatDate(pos[2])} at ${money(rent)}/month`)}\n`);
    for (const m of res.months) row(m.label, money(m.amount), `${m.days} of ${m.dim} days`);
    line();
    console.log(`  ${bold('Total rent'.padEnd(34))} ${green(bold(money(res.total).padStart(12)))}`);
    footer('Compare proration methods:', '/prorated-rent-calculator/');
    return;
  }
  const type = opts.out ? 'out' : 'in';
  const methods = opts.method ? [opts.method] : ['month', 'year', 'banker'];
  for (const m of methods) if (!['month', 'year', 'banker'].includes(m)) throw new Error('--method must be month, year or banker');
  const results = methods.map((m) => prorate(rent, pos[1], type, m));
  if (results.some((r) => !r)) throw new Error('Date must be YYYY-MM-DD, for example 2026-12-15');
  if (opts.json) return void console.log(JSON.stringify(opts.method ? results[0] : results, null, 2));
  const r0 = results[0];
  console.log(`\n  ${dim(`Move-${type} ${formatDate(pos[1])}: rent due for ${formatDate(r0.from)} to ${formatDate(r0.to)} (${r0.daysCharged} days)`)}\n`);
  const names = { month: 'Days in the month', year: 'Yearly daily rate (x12 / 365)', banker: "Banker's month (30 days)" };
  for (const r of results) row(names[r.method], money(r.amount), `${money(r.dailyRate)} a day`);
  if (results.length > 1) console.log(dim('\n  Your lease decides the method. "Days in the month" is the most common.'));
  footer('Prorated rent calculator:', '/prorated-rent-calculator/');
}

function parsePeople(spec) {
  if (/^\d+$/.test(spec)) {
    const n = Number(spec);
    if (n < 2 || n > 20) throw new Error('Split between 2 and 20 people');
    return Array.from({ length: n }, (_, i) => ({ name: `Person ${i + 1}`, income: 0, room: 0 }));
  }
  const people = spec.split(',').map((p, i) => {
    const [name, income, room] = p.split(':');
    return { name: name?.trim() || `Person ${i + 1}`, income: Number(income) || 0, room: Number(room) || 0 };
  });
  if (people.length < 2) throw new Error('Give at least 2 people, e.g. 3 or "Ana:70000,Ben:45000"');
  return people;
}

function cmdSplit(pos, opts) {
  const rent = num(pos[0], 'rent');
  if (!pos[1]) throw new Error('Say who is splitting: a count (3) or "Ana:70000,Ben:45000"');
  const people = parsePeople(pos[1]);
  const by = opts.by || 'equal';
  if (!['equal', 'income', 'room'].includes(by)) throw new Error('--by must be equal, income or room');
  const res = splitRent(rent, people, by, {
    utilities: opts.utilities ? num(opts.utilities, '--utilities') : 0,
    sharedPct: opts.shared ? Number(opts.shared) : undefined,
  });
  if (opts.json) return void console.log(JSON.stringify({ rent, by, people, ...res }, null, 2));
  console.log(`\n  ${dim(`${money(rent)} rent split ${by === 'equal' ? 'equally' : `by ${by === 'room' ? 'room size' : 'income'}`}${res.utilities.some(Boolean) ? ', utilities split equally' : ''}`)}\n`);
  people.forEach((p, i) => row(p.name, money(res.total[i]), `${(res.share[i] * 100).toFixed(1)}%${res.utilities[i] ? ` · rent ${money(res.rent[i])} + utilities ${money(res.utilities[i])}` : ''}`));
  footer('Rent split calculator with a shareable link:', '/rent-split-calculator/');
}

export function run(argv) {
  const { pos, opts } = parseArgs(argv);
  if (opts.version) return void console.log(pkg.version);
  const cmd = pos.shift();
  if (opts.help || !cmd) { process.stdout.write(HELP); if (!cmd && !opts.help) process.exitCode = 1; return; }
  const commands = { afford: cmdAfford, income: cmdIncome, prorate: cmdProrate, split: cmdSplit };
  if (!commands[cmd]) throw new Error(`Unknown command "${cmd}". Use afford, income, prorate or split (or --help).`);
  commands[cmd](pos, opts);
}

let isMain = false;
try { isMain = realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch {}
if (isMain) {
  try { run(process.argv.slice(2)); }
  catch (e) { console.error(`rent-math: ${e.message}`); process.exitCode = 1; }
}
