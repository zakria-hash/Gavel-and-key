// Small self-check for the site's money maths. Run: node check.js
const assert = require('assert');
const { reservationFee, money, toPence, shortMoney, isEmail, passwordProblems, monthlyMortgagePence, grossYieldPct, FEE_MIN_PENCE, stampDuty } = require('./app.js');

// Example buyer reservation fee: 4.8% including VAT, minimum £6,000 (docs rule).
assert.strictEqual(reservationFee(35000000), 1680000); // £350,000 -> £16,800
assert.strictEqual(reservationFee(63000000), 3024000); // £630,000 -> £30,240
assert.strictEqual(reservationFee(10000000), FEE_MIN_PENCE); // £100,000 -> 4.8% £4,800, so £6,000 minimum
assert.strictEqual(reservationFee(40000000), 1920000); // £400,000 -> £19,200
assert.strictEqual(reservationFee(25000000), 1200000); // £250,000 -> £12,000
assert.strictEqual(reservationFee(4000000), FEE_MIN_PENCE); // £40,000 -> minimum
assert.strictEqual(reservationFee(12500000), 600000); // £125,000 -> £6,000 exact

assert.strictEqual(money(35000000), '£350,000');
assert.strictEqual(money(3150000), '£31,500');
assert.strictEqual(money(175050), '£1,750.50');
assert.strictEqual(shortMoney(340000000), '£3.4m');
assert.strictEqual(shortMoney(45000000), '£450k');

assert.strictEqual(toPence('350000'), 35000000);
assert.strictEqual(toPence('£1,250.50'), 125050);
assert.ok(Number.isNaN(toPence('abc')));
assert.ok(Number.isNaN(toPence('-5')));
assert.ok(Number.isNaN(toPence('')));

assert.ok(isEmail('buyer1@example.com'));
assert.ok(isEmail('first.last+tag@sub.example.co.uk'));
assert.ok(!isEmail('not-an-email'));
assert.ok(!isEmail('a@b..com'));
assert.ok(!isEmail('a@.com'));
assert.ok(!isEmail('a@b.com.'));
assert.ok(!isEmail('a b@c.com'));
assert.ok(!isEmail('a@@b.com'));
assert.ok(!isEmail('@b.com'));

// Stamp duty estimate (England and Northern Ireland, rates from 1 April 2025).
assert.strictEqual(stampDuty(0), 0);
assert.strictEqual(stampDuty(12500000), 0); // £125,000
assert.strictEqual(stampDuty(35000000), 750000); // £350,000 -> £7,500
assert.strictEqual(stampDuty(35000000, 'STANDARD'), 750000);
assert.strictEqual(stampDuty(35000000, 'FIRST_TIME'), 250000); // £350,000 first-time buyer -> £2,500
assert.strictEqual(stampDuty(35000000, 'SECOND_HOME'), 2500000); // £350,000 additional home -> £25,000
assert.strictEqual(stampDuty(50000000, 'FIRST_TIME'), 1000000); // £500,000 first-time buyer -> £10,000
assert.strictEqual(stampDuty(50000100, 'FIRST_TIME'), 1500005); // £500,001 -> no relief
assert.strictEqual(stampDuty(150000000), 9375000); // £1.5m -> £93,750

// Password policy: 8+ characters, upper case, lower case, a number, a special character.
assert.deepStrictEqual(passwordProblems('Strong-Pass-123'), []);
assert.deepStrictEqual(passwordProblems('Abcdef1!'), []);
assert.deepStrictEqual(passwordProblems('Ab1!'), ['At least 8 characters']);
assert.deepStrictEqual(passwordProblems('abcdefg1!'), ['One uppercase letter (A–Z)']);
assert.deepStrictEqual(passwordProblems('ABCDEFG1!'), ['One lowercase letter (a–z)']);
assert.deepStrictEqual(passwordProblems('Abcdefg!'), ['One number (0–9)']);
assert.deepStrictEqual(passwordProblems('Abcdefg1'), ['One special character (for example ! @ # $ %)']);

// Mortgage and yield helpers used on the lot and market pages.
assert.strictEqual(monthlyMortgagePence(30000000, 0, 25), 100000); // £300,000 interest-free over 300 months = £1,000
const m5 = monthlyMortgagePence(30000000, 5, 25);
assert.ok(m5 > 175000 && m5 < 176000, '5% repayment on £300,000 over 25 years is about £1,754');
assert.strictEqual(grossYieldPct(2220000, 36500000), 6.1); // £1,850 rent on £365,000 = 6.1% gross
assert.strictEqual(grossYieldPct(1200000, 0), null);

console.log('All site checks passed.');
