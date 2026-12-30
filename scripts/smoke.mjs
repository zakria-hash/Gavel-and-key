// End-to-end HTTP smoke test through the Next.js origin (same path as the browser).
// Usage: node scripts/smoke.mjs   (needs API + web running, seeded dev DB)
import assert from 'node:assert/strict';

const WEB = 'http://127.0.0.1:3000';
const ORIGIN = { Origin: WEB };

class Client {
  constructor() {
    this.cookie = '';
  }
  async call(path, { method = 'GET', body } = {}) {
    const headers = { Accept: 'application/json', ...ORIGIN };
    if (this.cookie) headers.Cookie = this.cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${WEB}/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      if (pair.includes('=') && !pair.endsWith('=')) this.cookie = pair;
      else this.cookie = '';
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, data, headers: res.headers };
  }
}

function step(name) {
  console.log('·', name);
}

async function main() {
  // 0. Page + headers + public API through the rewrite
  const home = await fetch(WEB);
  assert.equal(home.status, 200, 'home page loads');
  const csp = home.headers.get('content-security-policy') ?? '';
  assert.ok(csp.includes("frame-ancestors 'none'"), 'CSP header present');
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');

  const visitor = new Client();
  const health = await visitor.call('/health');
  assert.equal(health.status, 200);
  const list = await visitor.call('/listings?pageSize=24');
  assert.equal(list.status, 200);
  assert.ok(list.data.items.length >= 3, 'seeded public listings');
  const publicJson = JSON.stringify(list.data);
  assert.ok(!publicJson.includes('reservePricePence'), 'reserve never in public list');
  assert.ok(!publicJson.includes('seller@') && !publicJson.includes('@example.com'), 'no emails in public list');
  step('public listing API + reserve privacy + headers');

  const forbiddenOrigin = await fetch(`${WEB}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: '{}',
  });
  assert.equal(forbiddenOrigin.status, 403, 'cross-origin mutation rejected');
  step('origin check rejects foreign origin');

  // 1. Seller registers -> creates listing -> submits
  const stamp = Date.now();
  const seller = new Client();
  const regSeller = await seller.call('/auth/register', {
    method: 'POST',
    body: { fullName: 'Smoke Seller', email: `smoke-seller-${stamp}@example.com`, password: 'Smoke-Pass-12345', role: 'SELLER' },
  });
  assert.equal(regSeller.status, 201, 'seller registers');

  const startAt = new Date(Date.now() + 15_000);
  startAt.setMilliseconds(0);
  const endAt = new Date(startAt.getTime() + 2 * 24 * 3600_000);
  const listingBody = {
    title: `Smoke test 3-bed house ${stamp}`,
    description: 'A smoke test listing description with enough characters to pass validation.',
    addressLine1: '1 Test Street',
    addressLine2: '',
    town: 'Sale',
    postcode: 'M33 4AB',
    propertyType: 'HOUSE',
    bedrooms: 3,
    tenure: 'FREEHOLD',
    epcRating: 'C',
    guidePricePence: 20_000_000,
    startingBidPence: 18_000_000,
    reservePricePence: 19_000_000,
    bidStepPence: 100_000,
    auctionStartAt: startAt.toISOString(),
    auctionEndAt: endAt.toISOString(),
    imageUrls: [],
    useSampleImage: true,
  };
  const badListing = await seller.call('/seller/listings', {
    method: 'POST',
    body: { ...listingBody, reservePricePence: 17_000_000 },
  });
  assert.equal(badListing.status, 400, 'reserve below starting bid is rejected');
  assert.ok(badListing.data.error.fields.reservePricePence, 'field error for reserve');

  const created = await seller.call('/seller/listings', { method: 'POST', body: listingBody });
  assert.equal(created.status, 201, `listing created: ${JSON.stringify(created.data)}`);
  const listingId = created.data.id;
  assert.equal(created.data.status, 'DRAFT');
  assert.ok(created.data.imageUrls.length === 1, 'sample image added');

  const submitted = await seller.call(`/seller/listings/${listingId}/submit`, { method: 'POST' });
  assert.equal(submitted.status, 201, 'submitted for review');
  assert.equal(submitted.data.status, 'PENDING_REVIEW');

  const lockedEdit = await seller.call(`/seller/listings/${listingId}`, { method: 'PUT', body: listingBody });
  assert.equal(lockedEdit.status, 409, 'cannot edit while in review');
  step('seller register → listing validation → draft → submit → edit locked');

  // 2. Admin login -> queue -> approve -> lot number
  const admin = new Client();
  const adminLogin = await admin.call('/auth/login', {
    method: 'POST',
    body: { email: 'admin@example.com', password: 'admin-demo-pass' },
  });
  if (adminLogin.status !== 200) {
    const adminLogin2 = await admin.call('/auth/login', {
      method: 'POST',
      body: { email: 'admin@example.com', password: 'demo-admin-pass-2026' },
    });
    assert.equal(adminLogin2.status, 200, 'admin login with env password');
  }
  const queue = await admin.call('/admin/listings?status=PENDING_REVIEW');
  assert.equal(queue.status, 200);
  assert.ok(queue.data.some((l) => l.id === listingId), 'listing in admin queue');

  const buyerProbe = new Client();
  await buyerProbe.call('/auth/register', {
    method: 'POST',
    body: { fullName: 'Probe Buyer', email: `smoke-probe-${stamp}@example.com`, password: 'Smoke-Pass-12345', role: 'BUYER' },
  });
  assert.equal((await buyerProbe.call('/admin/listings')).status, 403, 'buyer blocked from admin');

  const approved = await admin.call(`/admin/listings/${listingId}/approve`, { method: 'POST' });
  assert.equal(approved.status, 201, `approved: ${JSON.stringify(approved.data)}`);
  assert.equal(approved.data.status, 'PUBLISHED');
  const lotNumber = approved.data.lotNumber;
  assert.ok(Number.isInteger(lotNumber) && lotNumber > 0, 'lot number assigned');
  assert.equal((await admin.call(`/admin/listings/${listingId}/approve`, { method: 'POST' })).status, 409, 'double decide blocked');
  step(`admin queue → approve (lot ${lotNumber}) → audit + double-decide 409`);

  // 3. Wait for auction to go live (lazy state transition)
  let detail = null;
  for (let i = 0; i < 20; i++) {
    const r = await visitor.call(`/listings/${listingId}`);
    assert.equal(r.status, 200, 'approved listing is public');
    detail = r.data;
    if (detail.auction.status === 'LIVE') break;
    await new Promise((r2) => setTimeout(r2, 1500));
  }
  assert.equal(detail.auction.status, 'LIVE', 'auction goes live at start time');
  const auctionId = detail.auction.id;
  assert.ok(!JSON.stringify(detail).includes('reservePricePence'), 'detail hides reserve');
  assert.ok(!JSON.stringify(detail).includes('smoke-seller'), 'no seller email in public detail');
  step('auction goes live lazily; public detail hides reserve and seller email');

  // 4. Buyers bid: auth guard, seller blocked, min bid, step grid, concurrency
  assert.equal((await visitor.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_000_000 } })).status, 401, 'visitor cannot bid');
  assert.equal((await seller.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_000_000 } })).status, 403, 'seller cannot bid own listing');
  assert.equal((await admin.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_000_000 } })).status, 403, 'admin cannot bid');

  const buyer1 = new Client();
  const reg1 = await buyer1.call('/auth/register', {
    method: 'POST',
    body: { fullName: 'Samantha Smoke', email: `smoke-buyer1-${stamp}@example.com`, password: 'Smoke-Pass-12345', role: 'BUYER' },
  });
  assert.equal(reg1.status, 201);
  const buyer2 = new Client();
  const reg2 = await buyer2.call('/auth/register', {
    method: 'POST',
    body: { fullName: 'Omar Smoke', email: `smoke-buyer2-${stamp}@example.com`, password: 'Smoke-Pass-12345', role: 'BUYER' },
  });
  assert.equal(reg2.status, 201);

  // Bidding needs a registered (demo ID check) bidder for this lot.
  const notRegistered = await buyerProbe.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_000_000 } });
  assert.equal(notRegistered.status, 403, 'unregistered buyer cannot bid');
  assert.equal(notRegistered.data.error.code, 'BIDDER_NOT_REGISTERED');
  assert.equal((await buyerProbe.call(`/auctions/${auctionId}/auto-bid`, { method: 'PUT', body: { maxAmountPence: 18_500_000 } })).status, 403, 'unregistered buyer cannot set an auto-bid');

  const regBody = { idType: 'PASSPORT', idNumber: 'SMOKE123456', acceptTerms: true };
  const regB1 = await buyer1.call(`/listings/${listingId}/bid-registration`, { method: 'POST', body: regBody });
  assert.equal(regB1.status, 201, `buyer1 registers: ${JSON.stringify(regB1.data)}`);
  assert.equal(regB1.data.status, 'APPROVED');
  assert.equal(regB1.data.idLast4, '3456', 'only the last 4 ID characters are kept');
  assert.ok(!JSON.stringify(regB1.data).includes('SMOKE123456'), 'full ID number is not returned');
  const regB2 = await buyer2.call(`/listings/${listingId}/bid-registration`, { method: 'POST', body: regBody });
  assert.equal(regB2.status, 201);
  assert.equal((await buyer1.call(`/listings/${listingId}/bid-registration`, { method: 'POST', body: { ...regBody, acceptTerms: false } })).status, 400, 'terms must be accepted');
  const myRegs = await buyer1.call('/me/registrations');
  assert.equal(myRegs.status, 200);
  assert.ok(myRegs.data.some((r) => r.listingId === listingId && r.status === 'APPROVED'), 'registration listed in the account');
  step('bidder registration gate: unregistered 403, register with demo ID check, account lists it');

  const tooLow = await buyer1.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 17_900_000 } });
  assert.equal(tooLow.status, 400);
  assert.equal(tooLow.data.error.code, 'BID_TOO_LOW');
  assert.equal(tooLow.data.error.details.minimumBidPence, 18_000_000);

  const offStep = await buyer1.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_050_000 } });
  assert.equal(offStep.status, 400);
  assert.equal(offStep.data.error.code, 'BID_OFF_STEP');

  const bid1 = await buyer1.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_000_000 } });
  assert.equal(bid1.status, 201, `first bid accepted: ${JSON.stringify(bid1.data)}`);
  assert.equal(bid1.data.extended, false, 'far from end: no extension');
  assert.equal(bid1.data.auction.minimumBidPence, 18_100_000);

  const belowMin = await buyer2.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_000_000 } });
  assert.equal(belowMin.status, 400);
  assert.equal(belowMin.data.error.details.minimumBidPence, 18_100_000);

  // Concurrency: two simultaneous bids at the same valid amount -> exactly one wins.
  const [raceA, raceB] = await Promise.all([
    buyer1.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_100_000 } }),
    buyer2.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: 18_100_000 } }),
  ]);
  const statuses = [raceA.status, raceB.status].sort();
  assert.deepEqual(statuses, [201, 400], `exactly one concurrent bid wins, got ${statuses}`);

  // Make sure buyer2 is leading with a clean higher bid, then buyer1 outbids at 18.3m.
  const loserBefore = raceA.status === 201 ? buyer2 : buyer1;
  const cur = await visitor.call(`/listings/${listingId}`);
  const nextMin = cur.data.auction.minimumBidPence;
  const leadBid = await loserBefore.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: nextMin } });
  assert.equal(leadBid.status, 201, 'loser can bid the new minimum');

  const b1Bids = await buyer1.call('/me/bids');
  assert.equal(b1Bids.status, 200);
  const b1Row = b1Bids.data.find((b) => b.auctionId === auctionId);
  assert.ok(b1Row, 'buyer dashboard lists the auction');
  assert.ok(['LEADING', 'OUTBID'].includes(b1Row.status), 'buyer dashboard has a bid state');
  const detailAfter = await visitor.call(`/listings/${listingId}`);
  assert.ok(detailAfter.data.bids.length >= 2, 'bid history public');
  assert.ok(detailAfter.data.bids.every((b) => !b.bidderName.includes('@')), 'bid history masks emails');
  step('bid rules, role blocks, outbid history and parallel-bid safety');

  // 4b. Auto-bid (maximum bidding): proxy answer, privacy, cancel; plus watchlist
  const live1 = await visitor.call(`/listings/${listingId}`);
  const stepNow = live1.data.auction.bidStepPence;
  const minNow = live1.data.auction.minimumBidPence;
  const b1Now = (await buyer1.call('/me/bids')).data.find((b) => b.auctionId === auctionId);
  const leader = b1Now && b1Now.status === 'LEADING' ? buyer1 : buyer2;
  const follower = leader === buyer1 ? buyer2 : buyer1;
  const autoMax = minNow + 2 * stepNow;

  const setAuto = await follower.call(`/auctions/${auctionId}/auto-bid`, { method: 'PUT', body: { maxAmountPence: autoMax } });
  assert.equal(setAuto.status, 200, `auto-bid set: ${JSON.stringify(setAuto.data)}`);
  assert.equal(setAuto.data.placedBid, true, 'follower bids the minimum straight away');
  assert.equal(setAuto.data.leading, true);
  assert.equal(setAuto.data.autoBid.maxAmountPence, autoMax);
  assert.equal(setAuto.data.auction.currentBidPence, minNow, 'follower leads at the minimum, not the maximum');

  const reply = await leader.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: minNow + stepNow } });
  assert.equal(reply.status, 201, `manual bid accepted: ${JSON.stringify(reply.data)}`);
  assert.equal(reply.data.leading, false, 'follower\u2019s auto-bid answered');
  assert.equal(reply.data.outbidByAutoBid, true);
  assert.equal(reply.data.bid.status, 'OUTBID');
  assert.equal(reply.data.auction.currentBidPence, autoMax, 'auto-bid stops at its maximum');

  const autoPublic = await visitor.call(`/listings/${listingId}`);
  assert.ok(!/autoBid|maxAmountPence/i.test(JSON.stringify(autoPublic.data)), 'no auto-bid fields in the public lot');
  assert.equal((await visitor.call('/admin/audit')).status, 401, 'visitors cannot read the audit log');
  assert.equal((await buyer1.call('/admin/audit')).status, 403, 'buyers cannot read the audit log');
  assert.equal((await leader.call(`/auctions/${auctionId}/auto-bid`)).data.autoBid, null, 'other bidders see no auto-bid');
  assert.equal((await follower.call(`/auctions/${auctionId}/auto-bid`)).data.autoBid.maxAmountPence, autoMax);

  const topBid = await leader.call(`/auctions/${auctionId}/bids`, { method: 'POST', body: { amountPence: autoMax + stepNow } });
  assert.equal(topBid.status, 201);
  assert.equal(topBid.data.leading, true, 'bid above the maximum is not answered');
  assert.equal(topBid.data.outbidByAutoBid, false);

  const dashAuto = (await follower.call('/me/bids')).data.find((b) => b.auctionId === auctionId);
  assert.equal(dashAuto.autoBidPence, autoMax, 'account shows the active auto-bid maximum');
  const cancelAuto = await follower.call(`/auctions/${auctionId}/auto-bid`, { method: 'DELETE' });
  assert.equal(cancelAuto.status, 200);
  assert.equal((await follower.call(`/auctions/${auctionId}/auto-bid`)).data.autoBid, null, 'cancelled auto-bid is gone');
  step('auto-bid: follower bids the minimum, proxy answers once, maximum stays private, cancel works');

  const watchAdd = await buyer1.call(`/listings/${listingId}/watch`, { method: 'POST' });
  assert.equal(watchAdd.status, 201);
  assert.equal(watchAdd.data.watching, true);
  const watchList = await buyer1.call('/me/watchlist');
  assert.equal(watchList.status, 200);
  assert.ok(watchList.data.items.some((i) => i.id === listingId), 'saved lot is in the account watchlist');
  assert.ok((await buyer1.call('/me/watchlist/ids')).data.includes(listingId));
  const watchDel = await buyer1.call(`/listings/${listingId}/watch`, { method: 'DELETE' });
  assert.equal(watchDel.status, 200);
  assert.equal(watchDel.data.watching, false);
  assert.ok(!(await buyer1.call('/me/watchlist/ids')).data.includes(listingId));
  step('watchlist: save, list in account, ids, remove');

  // 5. Seeded ended-sold lot: winner-only test checkout, decline then success, non-winner 404
  const endedListing = '00000000-0000-4000-8000-000000000108';
  const endedAuction = '00000000-0000-4000-8000-000000000208';
  const ended = await visitor.call(`/listings/${endedListing}`);
  assert.equal(ended.status, 200);
  assert.equal(ended.data.status, 'ENDED_SOLD');
  assert.equal(ended.data.winningBidPence, 89_000_000);

  const seedBuyer2 = new Client();
  const login2 = await seedBuyer2.call('/auth/login', { method: 'POST', body: { email: 'buyer2@example.com', password: 'DemoPass123!' } });
  assert.equal(login2.status, 200, 'seeded buyer2 login');
  const buyer1Seed = new Client();
  assert.equal((await buyer1Seed.call('/auth/login', { method: 'POST', body: { email: 'buyer1@example.com', password: 'DemoPass123!' } })).status, 200);

  assert.equal((await buyer1Seed.call(`/payments/checkout/${endedAuction}`, { method: 'POST' })).status, 404, 'non-winner cannot start checkout');
  assert.equal((await admin.call(`/payments/checkout/${endedAuction}`, { method: 'POST' })).status, 404, 'admin cannot start checkout as winner');

  const checkout = await seedBuyer2.call(`/payments/checkout/${endedAuction}`, { method: 'POST' });
  assert.equal(checkout.status, 201, `checkout created: ${JSON.stringify(checkout.data)}`);
  assert.equal(checkout.data.amountPence, 4_272_000, '4.8% example fee on £890,000');
  assert.equal(checkout.data.demoCheckout, true, 'local demo checkout when no Stripe keys');
  assert.ok(checkout.data.checkoutUrl.includes('/checkout/mock/'), 'mock checkout URL');
  const paymentId = checkout.data.id;

  const decline = await seedBuyer2.call(`/payments/${paymentId}/mock-confirm`, { method: 'POST', body: { outcome: 'decline' } });
  assert.equal(decline.status, 402);
  assert.equal(decline.data.error.code, 'CARD_DECLINED');
  const stillPending = await seedBuyer2.call(`/payments/${paymentId}`);
  assert.equal(stillPending.data.status, 'PENDING', 'declined payment stays PENDING');

  const paid = await seedBuyer2.call(`/payments/${paymentId}/mock-confirm`, { method: 'POST', body: { outcome: 'success' } });
  assert.equal(paid.status, 200, `payment marked paid: ${JSON.stringify(paid.data)}`);
  assert.equal(paid.data.status, 'PAID');

  const again = await seedBuyer2.call(`/payments/${paymentId}/mock-confirm`, { method: 'POST', body: { outcome: 'success' } });
  assert.equal(again.status, 200, 'repeat confirm is idempotent');
  assert.equal(again.data.status, 'PAID');

  const bids2 = await seedBuyer2.call('/me/bids');
  const wonRow = bids2.data.find((b) => b.auctionId === endedAuction);
  assert.equal(wonRow.status, 'DEPOSIT_PAID', 'buyer dashboard shows deposit paid');

  assert.equal((await buyer1Seed.call(`/payments/${paymentId}`)).status, 404, 'other buyer cannot read payment');
  step('winner-only checkout → decline keeps PENDING → success → PAID → DEPOSIT_PAID');

  // 6. Audit log records key actions
  const audit = await admin.call('/admin/audit');
  assert.equal(audit.status, 200);
  const actions = new Set(audit.data.items.map((a) => a.action));
  for (const need of ['listing.approved', 'bid.placed', 'payment.paid']) {
    assert.ok(actions.has(need), `audit contains ${need}`);
  }
  assert.ok(!JSON.stringify(audit.data).includes('Smoke-Pass'), 'audit has no passwords');
  for (const need of ['bidder.registered', 'autobid.set', 'bid.auto_placed', 'autobid.cancelled']) {
    assert.ok(actions.has(need), `audit contains ${need}`);
  }
  step('audit log records approvals, bids, auto-bids, registrations, payment');

  // 6b. Enquiries: viewing request from a guest, admin list + mark handled
  const viewer = new Client();
  const viewing = await viewer.call('/enquiries', {
    method: 'POST',
    body: {
      type: 'VIEWING',
      listingId: endedListing,
      name: 'Smoke Viewer',
      email: 'smoke.viewer@example.com',
      phone: '01632 960 300',
      preferredDate: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
      message: 'Could I view the property this week, please?',
    },
  });
  assert.equal(viewing.status, 201, `viewing request: ${JSON.stringify(viewing.data)}`);
  assert.equal(viewing.data.type, 'VIEWING');
  assert.equal(viewing.data.status, 'NEW');
  assert.equal(
    (await viewer.call('/enquiries', { method: 'POST', body: { type: 'VIEWING', name: 'No Lot', email: 'no.lot@example.com', message: 'Missing lot id' } })).status,
    400,
    'viewing needs a lot',
  );
  const valuation = await viewer.call('/enquiries', {
    method: 'POST',
    body: { type: 'VALUATION', name: 'Smoke Seller', email: 'smoke.owner@example.com', message: 'I would like an auction valuation for my house.' },
  });
  assert.equal(valuation.status, 201);
  assert.equal((await buyer1Seed.call('/admin/enquiries')).status, 403, 'buyers cannot read enquiries');
  const enqList = await admin.call('/admin/enquiries');
  assert.equal(enqList.status, 200);
  assert.ok(enqList.data.some((e) => e.id === viewing.data.id), 'viewing is in the staff list');
  const enqHandled = await admin.call(`/admin/enquiries/${viewing.data.id}/handle`, { method: 'POST', body: { handled: true } });
  assert.equal(enqHandled.status, 201);
  assert.equal(enqHandled.data.status, 'HANDLED');
  step('enquiries: guest viewing + valuation requests, admin list + mark handled');

  // 7. Public site pages load (static site at the repo root)
  assert.equal((await fetch(`${WEB}/`)).status, 200, 'home page');
  const detailHtml = await fetch(`${WEB}/property.html?lot=${encodeURIComponent(listingId)}`);
  assert.equal(detailHtml.status, 200, 'property page');
  assert.ok((await detailHtml.text()).includes('id="lot"'), 'property page shell');
  const pages = [
    'calendar.html', 'buying.html', 'selling.html', 'faq.html', 'glossary.html', 'about.html',
    'contact.html', 'valuation.html', 'partners.html', 'insights.html', 'terms.html',
    'privacy.html', 'complaints.html', 'cookies.html', 'how-it-works.html', 'fees.html', 'results.html', 'market.html', 'agency.html',
  ];
  for (const page of pages) {
    assert.equal((await fetch(`${WEB}/${page}`)).status, 200, `${page} loads`);
  }
  step('site pages return 200 (home, property, new content pages)');

  console.log('\nSMOKE PASSED');
}

main().catch((err) => {
  console.error('\nSMOKE FAILED:', err.message);
  process.exit(1);
});
