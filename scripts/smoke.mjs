// End-to-end HTTP smoke test through the site server origin (same path as the browser).
// Usage: node scripts/smoke.mjs   (needs API + site server running, seeded dev DB)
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
  // Public contract shape: every list item carries the fields the site reads, and no reserve.
  for (const item of list.data.items) {
    assert.equal(typeof item.id, 'string', 'list item id is a string');
    assert.ok(Number.isInteger(item.lotNumber), 'list item lotNumber is an integer');
    assert.ok(Number.isInteger(item.startingBidPence), 'list item startingBidPence is an integer');
    assert.ok(Number.isInteger(item.feePence), 'list item feePence is an integer');
    assert.ok(item.buyNowPence === null || Number.isInteger(item.buyNowPence), 'list item buyNowPence is a number or null');
    assert.ok(Array.isArray(item.packDocuments), 'list item packDocuments is an array');
    assert.ok(Array.isArray(item.imageUrls), 'list item imageUrls is an array');
    assert.ok(Array.isArray(item.bids), 'list item bids is an array');
    assert.ok(item.auction && typeof item.auction.id === 'string' && typeof item.auction.status === 'string', 'list item has its auction');
    assert.equal('reservePricePence' in item, false, 'a public list item has no reserve field');
  }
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

  // 1a. Uploads: seller uploads a photo (PNG) and a legal pack document (PDF) as raw bodies.
  async function upload(client, buffer, type, name, kind = 'image') {
    const headers = { ...ORIGIN, 'Content-Type': type, 'X-File-Name': encodeURIComponent(name) };
    if (client.cookie) headers.Cookie = client.cookie;
    const res = await fetch(`${WEB}/api/v1/uploads?kind=${kind}`, { method: 'POST', headers, body: buffer });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data };
  }
  const pngBytes = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from('smoke-test-photo-bytes'),
  ]);
  const pdfBytes = Buffer.from('%PDF-1.4\n% smoke test document\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
  assert.equal((await upload(visitor, pngBytes, 'image/png', 'photo.png')).status, 401, 'visitor cannot upload');
  assert.equal((await upload(seller, pngBytes, 'image/png', 'photo.png', 'document')).status, 415, 'image rejected as a document');
  assert.equal((await upload(seller, Buffer.from('not a real image file at all'), 'image/png', 'fake.png')).status, 415, 'bad file bytes rejected');
  const photoUp = await upload(seller, pngBytes, 'image/png', 'smoke-photo.png', 'image');
  assert.equal(photoUp.status, 201, `photo upload: ${JSON.stringify(photoUp.data)}`);
  assert.match(photoUp.data.url, /^\/api\/v1\/files\/[a-f0-9]{32}\.png$/, 'upload returns a server file URL');
  assert.equal(photoUp.data.name, 'smoke-photo.png', 'original file name is kept');
  const pdfUp = await upload(seller, pdfBytes, 'application/pdf', 'title-register.pdf', 'document');
  assert.equal(pdfUp.status, 201, `pdf upload: ${JSON.stringify(pdfUp.data)}`);
  const servedPhoto = await fetch(`${WEB}${photoUp.data.url}`);
  assert.equal(servedPhoto.status, 200, 'uploaded photo is served');
  assert.equal(servedPhoto.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(`${WEB}/api/v1/files/../package.json`)).status, 404, 'file path is not traversable');
  step('uploads: auth required, type sniffed, served same-origin, document and photo accepted');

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
    buyNowPence: 22_000_000,
    imageUrls: [photoUp.data.url],
    packDocuments: [{ name: 'Title register (sample).pdf', url: pdfUp.data.url }],
    useSampleImage: false,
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
  assert.equal(created.data.imageUrls[0], photoUp.data.url, 'uploaded photo is the lot photo');
  assert.equal(created.data.packDocuments.length, 1, 'uploaded PDF is in the pack');
  assert.equal(created.data.packDocuments[0].url, pdfUp.data.url);
  assert.equal(created.data.buyNowPence, 22_000_000, 'Buy It Now price saved');
  const badBuyNow = await seller.call('/seller/listings', {
    method: 'POST',
    body: { ...listingBody, reservePricePence: 19_000_000, buyNowPence: 18_500_000 },
  });
  assert.equal(badBuyNow.status, 400, 'Buy It Now below the reserve is rejected');
  assert.ok(badBuyNow.data.error.fields.buyNowPence, 'field error for Buy It Now');
  const badUploadUrl = await seller.call('/seller/listings', {
    method: 'POST',
    body: { ...listingBody, imageUrls: ['/api/v1/files/../../etc/passwd'], useSampleImage: false },
  });
  assert.equal(badUploadUrl.status, 400, 'non-upload image URL is rejected');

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
  assert.ok(checkout.data.checkoutUrl.includes('/account.html?payment=demo'), 'demo checkout URL points to the account page');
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

  // 6c. Password reset by email. The API reply never contains the link; it lands in the demo outbox.
  const probeEmail = `smoke-probe-${stamp}@example.com`;
  const forgot = await visitor.call('/auth/forgot-password', { method: 'POST', body: { email: probeEmail } });
  assert.equal(forgot.status, 200, `forgot password: ${JSON.stringify(forgot.data)}`);
  assert.equal(forgot.data.demoResetUrl, undefined, 'the API reply never contains the reset link');
  const unknownForgot = await visitor.call('/auth/forgot-password', { method: 'POST', body: { email: `nobody-${stamp}@example.com` } });
  assert.equal(unknownForgot.status, 200);
  assert.deepEqual(unknownForgot.data, forgot.data, 'the same reply for a known and an unknown email');
  assert.equal((await visitor.call('/admin/emails')).status, 401, 'the email outbox is staff only');
  const outboxToken = async () => {
    const emails = await admin.call('/admin/emails');
    const row = (emails.data || []).find((e) => e.kind === 'PASSWORD_RESET' && e.toEmail === probeEmail);
    const m = row && /[?&]reset=([A-Za-z0-9_-]+)/.exec(row.body);
    return m ? m[1] : null;
  };
  const resetToken = await outboxToken();
  assert.ok(resetToken, 'the reset link arrives in the demo email outbox');
  // Asking for a second link cancels the first one.
  const forgotAgain = await visitor.call('/auth/forgot-password', { method: 'POST', body: { email: probeEmail } });
  assert.equal(forgotAgain.status, 200, 'second reset link requested');
  const newestToken = await outboxToken();
  assert.ok(newestToken, 'the second reset link arrives in the demo email outbox');
  assert.notEqual(newestToken, resetToken, 'each reset link has its own token');
  const staleReset = await visitor.call('/auth/reset-password', { method: 'POST', body: { token: resetToken, password: 'Other-Probe-Pass-123' } });
  assert.equal(staleReset.status, 400, 'the older reset link stops working after a new link is issued');
  const weakReset = await visitor.call('/auth/reset-password', { method: 'POST', body: { token: newestToken, password: 'short' } });
  assert.equal(weakReset.status, 400, 'new password must pass the password policy');
  const reset = await visitor.call('/auth/reset-password', { method: 'POST', body: { token: newestToken, password: 'New-Probe-Pass-123' } });
  assert.equal(reset.status, 200, `password reset: ${JSON.stringify(reset.data)}`);
  const reuse = await visitor.call('/auth/reset-password', { method: 'POST', body: { token: newestToken, password: 'Other-Probe-Pass-123' } });
  assert.equal(reuse.status, 400, 'reset link works only once');
  const oldLogin = await visitor.call('/auth/login', { method: 'POST', body: { email: `smoke-probe-${stamp}@example.com`, password: 'Smoke-Pass-12345' } });
  assert.equal(oldLogin.status, 401, 'old password no longer works');
  const newLogin = await visitor.call('/auth/login', { method: 'POST', body: { email: `smoke-probe-${stamp}@example.com`, password: 'New-Probe-Pass-123' } });
  assert.equal(newLogin.status, 200, 'new password works');
  step('password reset: link issued once, policy enforced, old password fails, new password works');

  // 8. Buy It Now on a seeded live lot with no bids (Orchard Cottage, lot 2) and a lot with bids
  const bnBuyer = new Client();
  assert.equal((await bnBuyer.call('/auth/register', { method: 'POST', body: { fullName: 'Buy Now Buyer', email: `smoke-buynow-${stamp}@example.com`, password: 'Smoke-Pass-12345', role: 'BUYER' } })).status, 201);
  const bnListing = '00000000-0000-4000-8000-000000000102';
  const bnAuction = '00000000-0000-4000-8000-000000000202';
  assert.equal((await bnBuyer.call(`/auctions/${bnAuction}/buy-now`, { method: 'POST' })).status, 403, 'Buy It Now needs a bidder registration for the lot');
  assert.equal((await bnBuyer.call(`/listings/${bnListing}/bid-registration`, { method: 'POST', body: regBody })).status, 201);
  const boughtNow = await bnBuyer.call(`/auctions/${bnAuction}/buy-now`, { method: 'POST' });
  assert.equal(boughtNow.status, 201, `bought now: ${JSON.stringify(boughtNow.data)}`);
  assert.equal(boughtNow.data.bid.amountPence, 83_000_000, 'Buy It Now price is the fixed price');
  assert.equal(boughtNow.data.auction.status, 'ENDED_SOLD');
  const bnAfter = await visitor.call(`/listings/${bnListing}`);
  assert.equal(bnAfter.data.status, 'ENDED_SOLD');
  assert.equal(bnAfter.data.winningBidPence, 83_000_000);
  assert.equal((await bnBuyer.call(`/auctions/${bnAuction}/buy-now`, { method: 'POST' })).status, 409, 'ended lot cannot be bought again');
  const bnCheckout = await bnBuyer.call(`/payments/checkout/${bnAuction}`, { method: 'POST' });
  assert.equal(bnCheckout.status, 201, 'Buy It Now winner can pay the example fee');
  assert.equal(bnCheckout.data.amountPence, 3_984_000, '4.8% example fee on £830,000');
  const seedBuyer1Bn = new Client();
  assert.equal((await seedBuyer1Bn.call('/auth/login', { method: 'POST', body: { email: 'buyer1@example.com', password: 'DemoPass123!' } })).status, 200);
  const withBids = await seedBuyer1Bn.call('/auctions/00000000-0000-4000-8000-000000000204/buy-now', { method: 'POST' });
  assert.equal(withBids.status, 409, 'Buy It Now closes once bidding has started');
  assert.equal(withBids.data.error.code, 'BUY_NOW_CLOSED');
  step('Buy It Now: fixed price ends the lot sold, fee due, closed once bidding starts');

  // 8a. Two buyers race for the same Buy It Now lot (Orchard Barn, lot 14): exactly one wins.
  const bnRaceA = new Client();
  const bnRaceB = new Client();
  for (const [client, name] of [[bnRaceA, 'a'], [bnRaceB, 'b']]) {
    const reg = await client.call('/auth/register', {
      method: 'POST',
      body: { fullName: `Race Buyer ${name.toUpperCase()}`, email: `smoke-race-${name}-${stamp}@example.com`, password: 'Smoke-Pass-12345', role: 'BUYER' },
    });
    assert.equal(reg.status, 201, `race buyer ${name} registers`);
  }
  const raceListing = '00000000-0000-4000-8000-000000000115';
  const raceAuction = '00000000-0000-4000-8000-000000000215';
  for (const client of [bnRaceA, bnRaceB]) {
    assert.equal((await client.call(`/listings/${raceListing}/bid-registration`, { method: 'POST', body: regBody })).status, 201, 'race buyer is registered');
  }
  const raced = await Promise.all([
    bnRaceA.call(`/auctions/${raceAuction}/buy-now`, { method: 'POST' }),
    bnRaceB.call(`/auctions/${raceAuction}/buy-now`, { method: 'POST' }),
  ]);
  assert.deepEqual(raced.map((r) => r.status).sort((x, y) => x - y), [201, 409], 'only one concurrent Buy It Now succeeds');
  const raceAfter = await visitor.call(`/listings/${raceListing}`);
  assert.equal(raceAfter.data.status, 'ENDED_SOLD', 'raced lot is sold');
  const raceLeading = raceAfter.data.bids.filter((b) => b.status === 'LEADING');
  assert.equal(raceLeading.length, 1, 'exactly one winning bid on the raced lot');
  assert.equal(raceLeading[0].amountPence, 66_000_000, 'raced lot sold at the Buy It Now price');
  step('Buy It Now race: two buyers at once, one 201, one 409, one leading bid');

  // 8b. Demo email outbox: admin only, holds outbid, win, receipt and reset messages
  const anon = new Client();
  assert.equal((await anon.call('/admin/emails')).status, 401, 'visitors cannot read the email outbox');
  assert.equal((await bnBuyer.call('/admin/emails')).status, 403, 'buyers cannot read the email outbox');
  const outbox = await admin.call('/admin/emails');
  assert.equal(outbox.status, 200);
  const kinds = new Set(outbox.data.map((e) => e.kind));
  for (const need of ['OUTBID', 'AUCTION_WON', 'RECEIPT', 'PASSWORD_RESET']) {
    assert.ok(kinds.has(need), `outbox contains a ${need} email`);
  }
  assert.ok(!JSON.stringify(outbox.data).includes('Smoke-Pass'), 'outbox has no passwords');
  step('demo email outbox records outbid, win, receipt and password reset emails (admin only)');

  // 7. Public site pages load (static site at the repo root)
  assert.equal((await fetch(`${WEB}/`)).status, 200, 'home page');
  const detailHtml = await fetch(`${WEB}/property.html?lot=${encodeURIComponent(listingId)}`);
  assert.equal(detailHtml.status, 200, 'property page');
  assert.ok((await detailHtml.text()).includes('id="lot"'), 'property page shell');
  const pages = [
    'calendar.html', 'buying.html', 'selling.html', 'faq.html', 'glossary.html', 'about.html',
    'contact.html', 'valuation.html', 'partners.html', 'insights.html', 'terms.html',
    'privacy.html', 'complaints.html', 'cookies.html', 'how-it-works.html', 'fees.html', 'results.html', 'market.html', 'agency.html',
    'bidder-code.html', 'disclosures.html', 'acceptable-use.html', 'client-money.html',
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
