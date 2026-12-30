// Small self-check for the money maths and the bid rule. Run: node check.js
const assert = require('assert');
const { sellerFees, buyerFees, minBid, bidError } = require('./app.js');

// £350,000 example from the report.
const s = sellerFees(350000);
assert.strictEqual(s.commission, 10500);
assert.strictEqual(s.admin, 500);
assert.strictEqual(s.receive, 339000);

const b = buyerFees(350000);
assert.strictEqual(b.premium, 7000);
assert.strictEqual(b.total, 357000);

// Income for both sides together: £10,500 + £500 + £7,000 = £18,000.
assert.strictEqual(s.commission + s.admin + b.premium, 18000);

// Bid rule: a bid must reach the current bid plus the £2,500 step.
const lot = { bid: 350000 };
assert.strictEqual(minBid(lot), 352500);
assert.match(bidError(lot, 352499, false), /too low/);
assert.strictEqual(bidError(lot, 352500, false), '');
assert.strictEqual(bidError(lot, 400000, false), '');
assert.match(bidError(lot, 400000, true), /ended/);
assert.match(bidError(lot, NaN, false), /Enter a bid/);

// Every seed lot has 3 to 5 nearby facility strings.
const { LOTS } = require('./lots.js');
for (const lot of LOTS) {
  assert.ok(Array.isArray(lot.nearby) && lot.nearby.length >= 3 && lot.nearby.length <= 5, lot.name + ' nearby');
}

console.log('All checks passed.');
