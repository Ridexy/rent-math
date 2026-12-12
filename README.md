# rent-math

**Free rent calculator for Node.js and the command line.** Work out how much rent you can
afford (30% rule, 40x rule, debt-to-income, 50/30/20), prorated rent for a move-in or move-out,
and how to split rent between roommates by income or room size, exact to the cent. TypeScript
types included, zero runtime dependencies.

This is the calculation engine behind **[RentCents](https://rentcents.xyz)**: a free
[rent affordability calculator](https://rentcents.xyz/),
[prorated rent calculator](https://rentcents.xyz/prorated-rent-calculator/),
[rent split calculator](https://rentcents.xyz/rent-split-calculator/) and
[rent receipt generator](https://rentcents.xyz/rent-receipt-generator/) that run entirely in your browser.

## Try it

### How much rent can I afford?

```bash
npx rent-math afford 65000 --debts 450
```

```text

  Gross monthly income                  $5,416.67
  ────────────────────────────────────────────────────────────
  Comfortable (25%)                     $1,354.17
  30% rule                              $1,625.00
  Stretch (35%)                         $1,895.83
  Debt-to-income cap (36%)              $1,500.00
  ────────────────────────────────────────────────────────────
  Rent you can afford                   $1,500.00  keeps rent + debts under 36% of gross

  Try other incomes and debts: https://rentcents.xyz/
```

`--per` takes `year` (the default), `month`, `biweekly`, `week` or `hour`. Add `--take-home` and
`--essentials` to apply the 50/30/20 budget too. `npx rent-math income 1850` shows the income
landlords ask for on a given rent (40x, 3x and 2.5x rules).

### Prorated rent

```bash
npx rent-math prorate 1850 2026-12-15
```

```text

  Move-in December 15, 2026: rent due for December 15, 2026 to December 31, 2026 (17 days)

  Days in the month                     $1,014.52  $59.68 a day
  Yearly daily rate (x12 / 365)         $1,033.97  $60.82 a day
  Banker's month (30 days)              $1,048.33  $61.67 a day

  Your lease decides the method. "Days in the month" is the most common.

  Prorated rent calculator: https://rentcents.xyz/prorated-rent-calculator/
```

Add `--out` for a move-out, `--method month|year|banker` to pick one method, or give two dates
(`npx rent-math prorate 1850 2026-12-15 2027-02-10`) for rent across any span of days.

### Split rent between roommates

```bash
npx rent-math split 2400 "Ana:70000,Ben:45000" --by income --utilities 160
```

```text

  $2,400.00 rent split by income, utilities split equally

  Ana                                   $1,540.87  60.2% · rent $1,460.87 + utilities $80.00
  Ben                                   $1,019.13  39.8% · rent $939.13 + utilities $80.00

  Rent split calculator with a shareable link: https://rentcents.xyz/rent-split-calculator/
```

People are a count (`3`) or a list of `name:income:roomSize`. `--by` is `equal`, `income` or
`room`. With `room`, `--shared 40` puts 40% of the rent on shared space, split equally.

Every command takes `--json`.

## Use it as a library

```bash
npm install rent-math
```

```ts
import { affordability, monthlyIncome, incomeNeeded, prorate, prorateRange, splitRent, amountInWords } from 'rent-math';

affordability({ grossMonthly: monthlyIncome(65000, 'year'), debts: 450 }).budget; // 1500.00
incomeNeeded(1850).annual40x;                       // 74000
prorate(1850, '2026-12-15', 'in', 'month')?.amount;  // 1014.52
prorateRange(1850, '2026-12-15', '2027-02-10')?.total;
splitRent(2400, [{ name: 'Ana', income: 70000, room: 0 }, { name: 'Ben', income: 45000, room: 0 }], 'income');
amountInWords(1250.5); // "One thousand two hundred fifty and 50/100"
```

| Function | Purpose |
|---|---|
| `affordability({ grossMonthly, debts?, takeHomeMonthly?, essentials? })` | 25%, 30% and 35% levels, the 36% debt cap, the 50/30/20 needs cap, and the lowest of them |
| `monthlyIncome(amount, per, hoursPerWeek?)` | Convert yearly, biweekly, weekly or hourly pay to gross monthly |
| `incomeNeeded(rent)` | 40x, 3x and 2.5x landlord income requirements |
| `prorate(rent, date, 'in' \| 'out', method)` | Prorated rent by days in the month, yearly daily rate or a 30-day banker's month |
| `prorateRange(rent, start, end)` | Rent for any span of days, month by month |
| `splitRent(rent, people, method, { utilities?, sharedPct? })` | Equal, income-based or room-size split, totalling exactly |
| `allocate(total, weights)` | Split money by weights so the cents add up (largest remainder) |
| `amountInWords(n)`, `nextReceiptNo(s)` | Helpers for rent receipts and checks |

## Need a rent receipt?

[RentCents](https://rentcents.xyz/rent-receipt-generator/) makes a signed rent receipt PDF in
your browser, two copies per page, with a "next month" button. No sign-up and nothing uploaded.

## Accuracy

These are common budgeting rules and proration methods. Your lease decides how rent is
prorated, and local law can cap deposits, fees and proration. This package does arithmetic, not
legal or financial advice.

## Contributing

Issues and pull requests are welcome. Run `npm install`, `npm test` and `npm run build`.

## License

[MIT](LICENSE) © RentCents. If you use this in a product, a link back to
[rentcents.xyz](https://rentcents.xyz) is appreciated.
