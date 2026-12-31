// Gavel & Key static site script.
// Talks to the Gavel & Key API at /api/v1 (served through scripts/serve-site.mjs).
// Fee rule (example only, from the project docs): buyer reservation fee 4.8% including VAT, minimum £6,000.

const FEE_RATE = 0.048;
const FEE_MIN_PENCE = 600000; // £6,000
const SAMPLE_IMAGE = '/sample-property.svg';

// Planning figures used across the site. Sample estimates based on published UK averages (late 2025), not live quotes.
const MARKET = {
  baseRatePct: 3.75,
  twoYearFixPct: 5.2,
  fiveYearFixPct: 5.0,
  trackerPct: 5.3,
  svrPct: 7.0,
  avgRentUkPence: 137600, // £1,376 a month
  avgRentLondonPence: 225000, // £2,250 a month
};
const MORTGAGE_RATE_PCT = MARKET.fiveYearFixPct;
const MORTGAGE_TERM_YEARS = 25;
const MORTGAGE_DEPOSIT_PCT = 25;

function money(pence) {
  const n = Math.round(Number(pence) || 0);
  const neg = n < 0;
  const abs = Math.abs(n);
  const pounds = Math.floor(abs / 100);
  const rem = abs % 100;
  const whole = pounds.toLocaleString('en-GB');
  return (neg ? '-£' : '£') + whole + (rem === 0 ? '' : '.' + String(rem).padStart(2, '0'));
}

// £3.4m / £450k for the hero stats.
function shortMoney(pence) {
  const n = pence / 100;
  if (n >= 1000000) return '£' + (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'm';
  return '£' + Math.round(n / 1000) + 'k';
}

// 4.8% of the winning bid including VAT, minimum £6,000, rounded half up. Same rule as the API.
function reservationFee(winningPence) {
  if (!Number.isFinite(winningPence) || winningPence <= 0) return FEE_MIN_PENCE;
  return Math.max(FEE_MIN_PENCE, Math.floor((winningPence * 48 + 500) / 1000));
}

// Monthly repayment in pence for a repayment mortgage.
function monthlyMortgagePence(loanPence, annualRatePct, years) {
  const loan = Number(loanPence) || 0;
  const n = Math.round(Number(years) * 12);
  if (loan <= 0 || !Number.isFinite(n) || n <= 0) return 0;
  const r = (Number(annualRatePct) || 0) / 100 / 12;
  if (r <= 0) return Math.round(loan / n);
  return Math.round((loan * r) / (1 - Math.pow(1 + r, -n)));
}

// Gross rental yield as a percentage, rounded to one decimal place.
function grossYieldPct(annualRentPence, pricePence) {
  if (!Number.isFinite(annualRentPence) || !Number.isFinite(pricePence) || pricePence <= 0) return null;
  return Math.round((annualRentPence / pricePence) * 1000) / 10;
}

// Turn a pounds text input into integer pence. Returns NaN when invalid.
function toPence(value) {
  const cleaned = String(value == null ? '' : value).replace(/[£,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return NaN;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return NaN;
  return Math.round(n * 100);
}

function timeAgo(iso) {
  const secs = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (secs < 60) return 'just now';
  if (secs < 3600) return Math.floor(secs / 60) + 'm ago';
  if (secs < 86400) return Math.floor(secs / 3600) + 'h ago';
  return Math.floor(secs / 86400) + 'd ago';
}

function dateLabel(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function dateTimeLabel(iso) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Plain string checks, not a regex, so long bad input cannot slow the page down.
function isEmail(value) {
  const s = String(value || '').trim();
  const at = s.indexOf('@');
  if (at <= 0 || at !== s.lastIndexOf('@') || /\s/.test(s)) return false;
  const domain = s.slice(at + 1);
  return domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.') && !domain.includes('..');
}

// Same password policy as the API: 8+ characters, upper case, lower case, a number and a special character.
const PASSWORD_RULES = [
  { key: 'length', label: 'At least 8 characters', test: (v) => String(v).length >= 8 },
  { key: 'lower', label: 'One lowercase letter (a–z)', test: (v) => /[a-z]/.test(String(v)) },
  { key: 'upper', label: 'One uppercase letter (A–Z)', test: (v) => /[A-Z]/.test(String(v)) },
  { key: 'number', label: 'One number (0–9)', test: (v) => /[0-9]/.test(String(v)) },
  { key: 'special', label: 'One special character (for example ! @ # $ %)', test: (v) => /[^A-Za-z0-9\s]/.test(String(v)) },
];

function passwordProblems(value) {
  const v = String(value == null ? '' : value);
  return PASSWORD_RULES.filter((rule) => !rule.test(v)).map((rule) => rule.label);
}

function wirePasswordRules(input, list) {
  if (!input || !list) return;
  const draw = () => {
    const v = input.value || '';
    list.querySelectorAll('[data-rule]').forEach((li) => {
      const rule = PASSWORD_RULES.find((r) => r.key === li.dataset.rule);
      if (!rule) return;
      li.classList.toggle('ok', v.length > 0 && rule.test(v));
      li.classList.toggle('bad', v.length > 0 && !rule.test(v));
    });
  };
  input.addEventListener('input', draw);
  draw();
}

function show(el, ok, text) {
  el.className = 'msg ' + (ok ? 'ok' : 'error');
  el.textContent = text;
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ------------------------------- API client ------------------------------- */

async function api(path, options = {}) {
  const headers = { Accept: 'application/json' };
  let body;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  let res;
  try {
    res = await fetch('/api/v1' + path, {
      method: options.method || 'GET',
      headers,
      body,
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch (e) {
    const err = new Error('Could not reach the server. Is the API running?');
    err.status = 0;
    throw err;
  }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
  if (!res.ok) {
    const e = data && data.error ? data.error : {};
    const err = new Error(e.message || 'Something went wrong. Please try again.');
    err.status = res.status;
    err.code = e.code || 'REQUEST_FAILED';
    err.fields = e.fields || null;
    throw err;
  }
  return data;
}

// Some browsers leave file.type empty. Guess the type from the file name so the API can read the body.
function uploadMime(file) {
  if (file.type) return file.type;
  const name = String(file.name || '').toLowerCase();
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

// Upload one photo or PDF. Sends the file as the raw request body with its real file type.
async function uploadFile(file, kind) {
  let res;
  try {
    res = await fetch('/api/v1/uploads?kind=' + encodeURIComponent(kind), {
      method: 'POST',
      headers: { 'Content-Type': uploadMime(file), 'X-File-Name': encodeURIComponent(file.name) },
      body: file,
      credentials: 'same-origin',
    });
  } catch (e) {
    throw new Error('Could not reach the server to upload the file.');
  }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
  if (!res.ok) {
    const err = new Error((data && data.error && data.error.message) || 'Upload failed.');
    err.status = res.status;
    throw err;
  }
  return data;
}

async function currentUser() {
  try {
    const data = await api('/auth/me');
    return (data && data.user) || null;
  } catch (e) {
    return null;
  }
}

/* ------------------------------ View helpers ------------------------------ */

const NAV = [
  ['auctions.html', 'Auctions'],
  ['calendar.html', 'Calendar'],
  ['buying.html', 'Buying'],
  ['selling.html', 'Selling'],
  ['fees.html', 'Fees'],
  ['results.html', 'Results'],
];

const TYPE_LABEL = { HOUSE: 'House', FLAT: 'Flat', BUNGALOW: 'Bungalow', LAND: 'Land', COMMERCIAL: 'Commercial', OTHER: 'Other' };
const TENURE_LABEL = { FREEHOLD: 'Freehold', LEASEHOLD: 'Leasehold', NOT_APPLICABLE: 'Not applicable' };
const ROLE_LABEL = { BUYER: 'Buyer account — bid on live lots, save lots and pay your reservation fee.', SELLER: 'Seller account — submit properties for auction and track your lots.', AGENCY: 'Agency partner account — submit properties for your clients and track their lots.', ADMIN: 'Staff account — review listings, see private reserves and read the audit log.' };

function lotVM(d) {
  const a = d.auction || {};
  const photos = (d.imageUrls && d.imageUrls.length) ? d.imageUrls.slice() : [SAMPLE_IMAGE];
  return {
    id: d.id,
    lot: d.lotNumber,
    status: d.status,
    auctionId: a.id,
    name: d.title,
    town: d.town,
    place: d.town + ' · ' + d.postcode,
    address: [d.addressLine1, d.town, d.postcode].filter(Boolean).join(', '),
    price: d.guidePricePence,
    rent: d.estimatedRentPence == null ? null : d.estimatedRentPence,
    buyNow: d.buyNowPence == null ? null : d.buyNowPence,
    packDocs: Array.isArray(d.packDocuments) ? d.packDocuments : [],
    starting: d.startingBidPence,
    current: a.currentBidPence == null ? null : a.currentBidPence,
    minimum: a.minimumBidPence,
    step: a.bidStepPence,
    startAt: a.startAt,
    endAt: a.endAt,
    auctionStatus: a.status,
    bids: d.bids || [],
    fee: d.feePence,
    winning: d.winningBidPence,
    beds: d.bedrooms,
    type: TYPE_LABEL[d.propertyType] || d.propertyType,
    tenure: TENURE_LABEL[d.tenure] || d.tenure,
    epc: d.epcRating || '—',
    features: Array.isArray(d.keyFeatures) ? d.keyFeatures : [],
    councilBand: d.councilTaxBand || '',
    leaseYears: d.leaseYearsRemaining,
    groundRent: d.groundRentPence,
    serviceCharge: d.serviceChargePence,
    note: d.auctioneerNote || '',
    notice: d.importantNotice || '',
    addendumAt: d.addendumAt || null,
    addendumNote: d.addendumNote || '',
    packIssuedAt: d.packIssuedAt || null,
    contactName: d.contactName || '',
    contactRole: d.contactRole || '',
    photos,
    img: photos[0],
    description: d.description,
    raw: d,
  };
}

/* ---------------------------- Header and footer --------------------------- */

function layout() {
  const here = location.pathname.split('/').pop() || 'index.html';
  const links = NAV.map(([href, text]) => `<a href="${href}"${here === href ? ' aria-current="page"' : ''}>${text}</a>`).join('');
  document.body.insertAdjacentHTML('afterbegin', `
    <a class="skip-link" href="#main">Skip to content</a>
    <div class="notice-bar"><div class="wrap">
      <span>Demo auction house. Sample lots, no real sales or payments.</span>
      <div class="links"><a href="how-it-works.html">How it works</a><a href="fees.html">Fees &amp; stamp duty</a><a href="contact.html">Contact</a><a href="admin.html">Staff panel</a></div>
    </div></div>
    <header class="site-header"><div class="wrap">
      <a class="brand" href="index.html" aria-label="Gavel and Key home">
        <span class="brand-mark" aria-hidden="true"><span>G</span></span>
        <span class="brand-name">Gavel &amp; Key<small>Property Auction House</small></span>
      </a>
      <nav aria-label="Main">${links}</nav>
      <div class="header-cta" id="header-cta">
        <a class="login" href="account.html">Log in</a>
        <a class="btn btn-ink btn-sm" href="account.html#register">Register to bid</a>
      </div>
      <button class="menu-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mobile-nav">Menu</button>
    </div>
    <div class="mobile-nav" id="mobile-nav">
      ${links}
      <div class="mobile-auth" id="mobile-auth">
        <a href="account.html">Log in</a>
        <a class="btn btn-ink btn-sm" href="account.html#register">Register to bid</a>
      </div>
    </div></header>`);

  document.body.insertAdjacentHTML('beforeend', `
    <footer><div class="wrap">
      <div class="foot-grid">
        <div class="foot-brand">
          <a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true"><span>G</span></span><span class="brand-name">Gavel &amp; Key<small>Property Auction House</small></span></a>
          <p>Online property auctions for buyers and sellers in England. Clear guide prices, a fixed end time and a fee you can see before you bid.</p>
        </div>
        <div><h3>Buy at auction</h3><ul>
          <li><a href="auctions.html">Live auctions</a></li>
          <li><a href="calendar.html">Auction calendar</a></li>
          <li><a href="buying.html">Buyer guide</a></li>
          <li><a href="how-it-works.html">How bidding works</a></li>
          <li><a href="results.html">Past results</a></li>
          <li><a href="market.html">Market data</a></li>
        </ul></div>
        <div><h3>Sell with us</h3><ul>
          <li><a href="selling.html">Seller guide</a></li>
          <li><a href="valuation.html">Request a valuation</a></li>
          <li><a href="sell.html">Submit your property</a></li>
          <li><a href="partners.html">For estate agents</a></li>
          <li><a href="agency.html">Agency portal</a></li>
          <li><a href="fees.html">Fees &amp; stamp duty</a></li>
        </ul></div>
        <div><h3>Help and company</h3><ul>
          <li><a href="about.html">About us</a></li>
          <li><a href="contact.html">Contact</a></li>
          <li><a href="faq.html">FAQ</a></li>
          <li><a href="glossary.html">Glossary</a></li>
          <li><a href="insights.html">Insights</a></li>
          <li><a href="admin.html">Staff panel</a></li>
        </ul></div>
      </div>
      <div class="foot-legal">
        <a href="bidder-code.html">Bidder code of conduct</a><a href="terms.html">Terms of sale</a><a href="privacy.html">Privacy</a><a href="complaints.html">Complaints</a><a href="cookies.html">Cookies</a><a href="disclosures.html">Required disclosures</a><a href="acceptable-use.html">Acceptable use</a><a href="client-money.html">Client money protection</a><a href="contact.html#fraud">Fraud warning</a>
      </div>
      <div class="foot-bottom">
        <span>© 2026 Gavel &amp; Key Property Auction House (demo).</span>
        <span>Demo only — no real sales or payments. Photos are illustrative, and legal pack documents are samples.</span>
      </div>
    </div></footer>`);
}

function initMenu() {
  const btn = document.querySelector('.menu-toggle');
  const panel = document.getElementById('mobile-nav');
  const close = () => { panel.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', e => {
    e.stopPropagation();
    panel.classList.toggle('open');
    btn.setAttribute('aria-expanded', panel.classList.contains('open'));
  });
  document.addEventListener('click', e => { if (!panel.contains(e.target)) close(); });
}

/* --------------------------------- Auth ----------------------------------- */

function nextQuery() {
  if (typeof location === 'undefined') return '';
  const page = location.pathname.split('/').pop() || 'index.html';
  if (page === 'account.html' || page === 'agency.html' || page === 'admin.html') return '';
  return '?next=' + encodeURIComponent(page + location.search);
}

function drawAuth(user) {
  const name = user ? (user.fullName || user.email) : '';
  const nq = nextQuery();
  const roleLink = user && user.role === 'ADMIN'
    ? `<a class="login" href="admin.html">Staff panel</a>`
    : user && user.role === 'AGENCY'
      ? `<a class="login" href="agency.html">Agency portal</a>`
      : '';
  const cta = document.getElementById('header-cta');
  if (cta) cta.innerHTML = user
    ? `<span class="who">${esc(name)}</span>${roleLink}<a class="login" href="account.html">My account</a><button type="button" class="login" data-logout>Log out</button>`
    : `<a class="login" href="account.html${nq}">Log in</a><a class="btn btn-ink btn-sm" href="account.html${nq}#register">Register to bid</a>`;

  const mob = document.getElementById('mobile-auth');
  if (mob) mob.innerHTML = user
    ? `<span class="who">${esc(name)}</span>${roleLink}<a href="account.html">My account</a><button type="button" class="login" data-logout>Log out</button>`
    : `<a href="account.html${nq}">Log in</a><a href="account.html${nq}#register">Register to bid</a>`;

  document.querySelectorAll('[data-logout]').forEach(b => b.onclick = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
    location.href = 'index.html';
  });
}

/* ------------------------------- Countdowns -------------------------------- */

const timers = [];

function startTimers() {
  timers.length = 0;
  document.querySelectorAll('[data-countdown]').forEach(el => {
    const end = Date.parse(el.dataset.ends);
    if (!Number.isNaN(end)) timers.push({ el, end });
  });
  tick();
}

function pad(n) { return String(n).padStart(2, '0'); }

function tick() {
  const now = Date.now();
  timers.forEach(t => {
    const left = Math.max(0, t.end - now) / 1000;
    const d = Math.floor(left / 86400);
    const h = Math.floor((left % 86400) / 3600);
    const m = Math.floor((left % 3600) / 60);
    const s = Math.floor(left % 60);
    const closing = left > 0 && left <= 120;
    t.el.classList.toggle('is-closing', closing);
    t.el.textContent = left <= 0 ? 'Auction ended'
      : closing ? 'Closing soon · ' + m + 'm ' + pad(s) + 's'
      : d > 0 ? d + 'd ' + pad(h) + 'h ' + pad(m) + 'm'
      : pad(h) + 'h ' + pad(m) + 'm ' + pad(s) + 's';
  });
}

/* -------------------------------- Cards ----------------------------------- */

function cardHTML(lot) {
  const live = lot.status === 'LIVE';
  const sold = lot.status === 'ENDED_SOLD';
  const url = 'property.html?lot=' + encodeURIComponent(lot.id);
  const kind = live ? 'live' : lot.status === 'UPCOMING' ? 'soon' : sold ? 'sold' : 'unsold';
  const badge = live ? 'Live' : lot.status === 'UPCOMING' ? 'Coming soon' : sold ? 'Sold' : 'Unsold';
  const timer = live
    ? `<span class="card-timer"><span data-countdown data-ends="${lot.endAt}">--</span></span>`
    : lot.status === 'UPCOMING'
      ? `<span class="card-timer">Opens ${dateLabel(lot.startAt)}</span>`
      : '';
  const hasBid = lot.current != null;
  return `
    <article class="card">
      <a class="card-media" href="${url}" tabindex="-1" aria-hidden="true">
        <img src="${esc(lot.img)}" alt="" loading="lazy">
        <span class="lot-plate">Lot ${lot.lot}</span>
        <span class="status-pill ${kind}">${live ? '<i></i>' : ''}${badge}</span>
        ${timer}
      </a>
      <div class="card-body">
        <p class="card-loc">${esc(lot.town)}</p>
        <h3><a href="${url}">${esc(lot.name)}</a></h3>
        <p class="card-meta">${lot.beds} bed${lot.beds === 1 ? '' : 's'} <span>·</span> ${esc(lot.type)} <span>·</span> ${esc(lot.tenure)}</p>
        <div class="card-foot">
          <div><small>Guide price</small><b>${money(lot.price)}</b></div>
          <div class="card-bid"><small>${hasBid ? 'Current bid' : 'Starting bid'}</small><b>${money(hasBid ? lot.current : lot.starting)}</b></div>
        </div>
        <p class="card-fee">${live || lot.status === 'UPCOMING' ? 'Plus buyer reservation fee (example)' : 'Closed ' + dateLabel(lot.endAt)}</p>
      </div>
    </article>`;
}

/* --------------------------------- Home ----------------------------------- */

async function renderHome() {
  const cards = document.getElementById('cards');
  if (!cards) return;
  let data;
  try {
    // stats=1 returns totals for all live lots, so the count is not capped at the page size.
    data = await api('/listings?status=live&pageSize=24&sort=ending&stats=1');
  } catch (err) {
    cards.innerHTML = '<p class="body-text">Live lots could not load: ' + esc(err.message) + '</p>';
    return;
  }
  const items = data.items;
  const liveTotal = typeof data.total === 'number' ? data.total : items.length;
  const stats = data.stats || null;
  const lots = items.map(lotVM);

  const statLots = document.getElementById('stat-lots');
  const statTotal = document.getElementById('stat-total');
  const statTypes = document.getElementById('stat-types');
  if (statLots) statLots.textContent = liveTotal;
  if (statTotal) statTotal.textContent = shortMoney(stats ? stats.guideTotalPence : lots.reduce((sum, l) => sum + Number(l.price || 0), 0));
  if (statTypes) statTypes.textContent = stats ? stats.typeCount : new Set(lots.map(l => l.raw.propertyType)).size;

  // Browse by property type tiles, counted from all live lots.
  const tiles = document.getElementById('type-tiles');
  if (tiles) {
    const defs = [
      ['HOUSE', 'Houses', 'assets/img/family.jpg'],
      ['FLAT', 'Flats and apartments', 'assets/img/penthouse.jpg'],
      ['BUNGALOW', 'Bungalows', 'assets/img/cottage.jpg'],
    ];
    tiles.innerHTML = defs.map(([type, label, img]) => {
      const n = stats && stats.typeCounts && stats.typeCounts[type] != null
        ? stats.typeCounts[type]
        : lots.filter(l => l.raw.propertyType === type).length;
      return `<a class="type-tile" href="auctions.html?type=${type}">
        <img src="${img}" alt="" loading="lazy">
        <span class="type-tile-text"><strong>${label}</strong><span>${n} live lot${n === 1 ? '' : 's'} <b aria-hidden="true">→</b></span></span>
      </a>`;
    }).join('');
  }

  const count = document.getElementById('home-count');
  if (!lots.length) {
    if (count) count.textContent = 'No live lots right now.';
    cards.innerHTML = '<p class="body-text">No live auctions right now. Check back soon.</p>';
    return;
  }
  if (count) count.textContent = liveTotal + ' lots are live now. The six ending soonest are below.';
  cards.innerHTML = lots.slice(0, 6).map(cardHTML).join('');

  const lot = lots[0];
  const heroBg = document.getElementById('hero-bg');
  if (heroBg) heroBg.innerHTML = `<img src="${esc(lot.img)}" alt="">`;
  const featured = document.getElementById('featured');
  if (featured) featured.innerHTML = `
    <a class="hero-card" href="property.html?lot=${encodeURIComponent(lot.id)}">
      <span class="hero-card-top"><span class="lot-plate">Lot ${lot.lot}</span><span class="hero-live"><i></i>Live now</span></span>
      <strong class="hero-card-title">${esc(lot.name)}</strong>
      <span class="hero-card-address">${esc(lot.address)}</span>
      <span class="hero-card-row">
        <span><small>Guide price</small><b>${money(lot.price)}</b></span>
        <span><small>${lot.current == null ? 'Starting bid' : 'Current bid'}</small><b>${money(lot.current == null ? lot.starting : lot.current)}</b></span>
      </span>
      <span class="hero-card-timer"><small>Bidding closes in</small><b data-countdown data-ends="${lot.endAt}">--</b></span>
      <span class="hero-card-link">View lot <b aria-hidden="true">→</b></span>
    </a>`;
  startTimers();
}

/* ------------------------------- Catalogue -------------------------------- */

async function initCatalogue() {
  const cards = document.getElementById('cards');
  const count = document.getElementById('cat-count');
  if (!cards || !count) return;
  let allLots;
  try {
    allLots = (await api('/listings?status=all&pageSize=48&sort=ending')).items.map(lotVM);
  } catch (err) {
    cards.innerHTML = '<p class="body-text">Lots could not load: ' + esc(err.message) + '</p>';
    return;
  }
  const q = document.getElementById('f-q'), type = document.getElementById('f-type');
  const beds = document.getElementById('f-beds'), max = document.getElementById('f-max'), sort = document.getElementById('f-sort');
  const statusSel = document.getElementById('f-status');
  const clear = document.getElementById('f-clear');

  // Take the filters from the address bar, so the home search lands here.
  const params = new URLSearchParams(location.search);
  if (params.get('q')) q.value = params.get('q');
  if (params.get('type')) type.value = params.get('type');
  if (params.get('beds')) beds.value = params.get('beds');
  if (params.get('max')) max.value = params.get('max');
  if (params.get('sort')) sort.value = params.get('sort');
  if (statusSel && params.get('status') && ['live', 'upcoming', 'all'].includes(params.get('status'))) {
    statusSel.value = params.get('status');
  }
  const statusValue = () => (statusSel ? statusSel.value : 'live');

  function draw() {
    const text = q.value.trim().toLowerCase();
    const show = statusValue();
    const list = allLots.filter(
      (l) =>
        (show === 'all' || (show === 'upcoming' ? l.status === 'UPCOMING' : l.status === 'LIVE')) &&
        (!text || (l.name + ' ' + l.address + ' ' + l.town + ' ' + l.type + ' ' + (l.raw.postcode || '')).toLowerCase().includes(text)) &&
        (!type.value || l.raw.propertyType === type.value) &&
        (!beds.value || l.beds >= Number(beds.value)) &&
        (!max.value || l.price <= Number(max.value) * 100),
    );
    if (sort.value === 'low') list.sort((a, b) => a.price - b.price);
    else if (sort.value === 'high') list.sort((a, b) => b.price - a.price);
    else list.sort((a, b) => Date.parse(a.endAt) - Date.parse(b.endAt));

    if (show === 'all') {
      const liveN = list.filter((l) => l.status === 'LIVE').length;
      const soonN = list.filter((l) => l.status === 'UPCOMING').length;
      count.textContent = list.length + ' lot' + (list.length === 1 ? '' : 's') + ' (' + liveN + ' live, ' + soonN + ' coming soon)';
    } else if (show === 'upcoming') {
      count.textContent = list.length + ' coming soon lot' + (list.length === 1 ? '' : 's');
    } else {
      count.textContent = list.length + ' live lot' + (list.length === 1 ? '' : 's');
    }
    cards.innerHTML = list.length
      ? list.map(cardHTML).join('')
      : '<div class="empty-state"><h2>No lots match these filters</h2><p>Try a wider search, a different status, or clear the filters to see every lot.</p><button type="button" class="btn btn-ink" data-clear>Clear filters</button></div>';
    cards.querySelectorAll('[data-clear]').forEach((b) => b.addEventListener('click', reset));
    startTimers();

    // Keep the address bar in step with the filters.
    const next = new URLSearchParams();
    if (q.value.trim()) next.set('q', q.value.trim());
    if (type.value) next.set('type', type.value);
    if (beds.value) next.set('beds', beds.value);
    if (max.value) next.set('max', max.value);
    if (sort.value && sort.value !== 'ending') next.set('sort', sort.value);
    if (statusValue() !== 'live') next.set('status', statusValue());
    const qs = next.toString();
    history.replaceState(null, '', qs ? '?' + qs : location.pathname);
  }
  function reset() {
    q.value = ''; type.value = ''; beds.value = ''; max.value = ''; sort.value = 'ending';
    if (statusSel) statusSel.value = 'live';
    draw();
  }
  document.getElementById('filters').addEventListener('input', draw);
  document.getElementById('filters').addEventListener('submit', (e) => e.preventDefault());
  sort.addEventListener('change', draw);
  if (statusSel) statusSel.addEventListener('change', draw);
  if (clear) clear.addEventListener('click', reset);
  draw();
}

/* -------------------------------- Results --------------------------------- */

async function initResults() {
  const box = document.getElementById('results');
  if (!box) return;
  const tableBox = document.getElementById('results-table');
  const tools = document.getElementById('res-tools');
  const countEl = document.getElementById('res-count');
  let items;
  try {
    items = (await api('/listings?status=ended&pageSize=48&sort=ending')).items;
  } catch (err) {
    box.innerHTML = '<p class="body-text">Past results could not load: ' + esc(err.message) + '</p>';
    return;
  }
  const closed = items.map(lotVM);
  if (!closed.length) {
    box.innerHTML = '<p class="body-text">No past results yet. Results appear here after an auction closes.</p>';
    return;
  }

  const soldAll = closed.filter((l) => l.status === 'ENDED_SOLD');
  const totalAll = soldAll.reduce((sum, l) => sum + Number(l.winning != null ? l.winning : l.current != null ? l.current : 0), 0);
  const stats = document.getElementById('res-stats');
  if (stats) {
    stats.innerHTML = `
      <div><b>${closed.length}</b><span>auctions closed</span></div>
      <div><b>${soldAll.length}</b><span>lots sold</span></div>
      <div><b>${shortMoney(totalAll)}</b><span>total sold price</span></div>
      <div><b>${Math.round((soldAll.length / closed.length) * 100)}%</b><span>sell-through rate</span></div>`;
  }

  const typeSel = document.getElementById('rf-type');
  const resultSel = document.getElementById('rf-result');
  const yearSel = document.getElementById('rf-year');
  const sortSel = document.getElementById('rf-sort');
  const viewBtns = document.querySelectorAll('#res-view [data-view]');
  let view = 'cards';

  const years = [...new Set(closed.map((l) => String(new Date(l.endAt).getFullYear())))].sort().reverse();
  if (yearSel) {
    yearSel.innerHTML =
      '<option value="">All years</option>' + years.map((y) => `<option value="${y}">${y}</option>`).join('');
  }
  if (tools) tools.hidden = false;

  function priceOf(l) {
    return l.status === 'ENDED_SOLD' ? Number(l.winning != null ? l.winning : l.current != null ? l.current : l.starting) : 0;
  }

  function draw() {
    const type = typeSel ? typeSel.value : '';
    const result = resultSel ? resultSel.value : '';
    const year = yearSel ? yearSel.value : '';
    const sort = sortSel ? sortSel.value : 'newest';
    const list = closed.filter(
      (l) =>
        (!type || l.raw.propertyType === type) &&
        (!result || (result === 'sold' ? l.status === 'ENDED_SOLD' : l.status === 'ENDED_UNSOLD')) &&
        (!year || String(new Date(l.endAt).getFullYear()) === year),
    );
    if (sort === 'price_high') list.sort((a, b) => priceOf(b) - priceOf(a));
    else if (sort === 'price_low') list.sort((a, b) => priceOf(a) - priceOf(b));
    else if (sort === 'guide') list.sort((a, b) => b.price - a.price);
    else list.sort((a, b) => Date.parse(b.endAt) - Date.parse(a.endAt));

    if (countEl) {
      countEl.textContent =
        'Showing ' + list.length + ' of ' + closed.length + ' closed lot' + (closed.length === 1 ? '' : 's') + '.';
    }

    if (!list.length) {
      box.hidden = false;
      tableBox.hidden = true;
      box.innerHTML =
        '<div class="empty-state"><h2>No results match these filters</h2><p>Try another year, type or outcome.</p></div>';
      return;
    }

    if (view === 'table') {
      box.hidden = true;
      tableBox.hidden = false;
      tableBox.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr>
          <th>Lot</th><th>Property</th><th>Type</th><th>Guide price</th><th>Sold price</th><th>Outcome</th><th>Closed</th>
        </tr></thead><tbody>${list
          .map((l) => {
            const isSold = l.status === 'ENDED_SOLD';
            const url = 'property.html?lot=' + encodeURIComponent(l.id);
            return `<tr>
              <td>${l.lot}</td>
              <td><b><a class="link-gold" href="${url}">${esc(l.name)}</a></b><br><span class="note">${esc(l.town)}</span></td>
              <td>${esc(l.type)}</td>
              <td>${money(l.price)}</td>
              <td><b>${isSold ? money(priceOf(l)) : '—'}</b></td>
              <td><span class="pill ${isSold ? 'ok' : 'bad'}">${isSold ? 'Sold' : 'Unsold'}</span></td>
              <td>${dateLabel(l.endAt)}</td>
            </tr>`;
          })
          .join('')}</tbody></table></div>`;
      tableBox.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {}));
      return;
    }

    tableBox.hidden = true;
    box.hidden = false;
    box.innerHTML = list
      .map((l) => {
        const isSold = l.status === 'ENDED_SOLD';
        const url = 'property.html?lot=' + encodeURIComponent(l.id);
        const price = priceOf(l);
        return `<article class="card">
          <a class="card-media" href="${url}" tabindex="-1" aria-hidden="true">
            <img src="${esc(l.img)}" alt="" loading="lazy">
            <span class="lot-plate">Lot ${l.lot}</span>
            <span class="status-pill ${isSold ? 'sold' : 'unsold'}">${isSold ? 'Sold' : 'Unsold'}</span>
          </a>
          <div class="card-body">
            <p class="card-loc">${esc(l.town)} · closed ${dateLabel(l.endAt)}</p>
            <h3><a href="${url}">${esc(l.name)}</a></h3>
            <p class="card-meta">${l.beds} bed${l.beds === 1 ? '' : 's'} <span>·</span> ${esc(l.type)} <span>·</span> ${esc(l.tenure)}</p>
            <div class="card-foot">
              <div><small>Guide price</small><b>${money(l.price)}</b></div>
              <div class="card-bid"><small>${isSold ? 'Sold price' : 'Result'}</small><b>${isSold ? money(price) : 'Reserve not met'}</b></div>
            </div>
            <p class="card-fee">${isSold ? 'Sold at auction' : 'Closed ' + dateLabel(l.endAt)}</p>
          </div>
        </article>`;
      })
      .join('');
  }

  [typeSel, resultSel, yearSel, sortSel].forEach((el) => {
    if (el) el.addEventListener('change', draw);
  });
  viewBtns.forEach((b) =>
    b.addEventListener('click', () => {
      view = b.dataset.view;
      viewBtns.forEach((x) => x.classList.toggle('active', x === b));
      draw();
    }),
  );
  draw();
}

/* ------------------------------ Property page ------------------------------ */

const PACK_DOCS = [
  {
    title: 'Title Register',
    text: () =>
      'Sample only. In a live sale this is the official copy from HM Land Registry. It shows the registered owner, the title number, and any charges or rights that affect the property.',
  },
  {
    title: 'Energy Performance Certificate',
    text: (lot) =>
      'Sample only. In a live sale this is the EPC for the property, with its rating and recommendations.' +
      (lot.epc && lot.epc !== '—' ? ' The rating shown on this lot is ' + lot.epc + ' (sample data).' : ''),
  },
  {
    title: 'Property Information Form',
    text: () =>
      'Sample only. In a live sale the seller answers standard questions about boundaries, disputes, alterations, guarantees, parking and services.',
  },
  {
    title: 'Fixtures and Fittings List',
    text: () =>
      'Sample only. In a live sale this lists what stays with the property and what the seller will remove.',
  },
  {
    title: 'Local Authority Searches',
    text: () =>
      'Sample only. In a live sale these are the replies to standard searches, such as local land charges and water and drainage.',
  },
];

const ID_TYPE_LABEL = { PASSPORT: 'Passport', DRIVING_LICENCE: 'Driving licence', NATIONAL_ID: 'National ID card' };

function approvedRegHTML(reg) {
  return `<p class="reg-ok">Approved to bid · demo ID check</p>
    <p class="hint">${esc(ID_TYPE_LABEL[reg.idType] || reg.idType)} ending ${esc(reg.idLast4)}. This demo keeps only the last 4 characters. No real identity check was made.</p>`;
}

function registerBoxHTML() {
  return `<div class="reg-box" id="reg-box">
    <h3>Register to bid</h3>
    <p>Accept the auction terms and add a sample ID check. Bidding on this lot needs an approved registration.</p>
    <form id="reg-form" novalidate>
      <div class="field"><label for="reg-idtype">ID type</label>
        <select id="reg-idtype" name="idType"><option value="PASSPORT">Passport</option><option value="DRIVING_LICENCE">Driving licence</option><option value="NATIONAL_ID">National ID card</option></select>
      </div>
      <div class="field"><label for="reg-idnumber">ID number</label><input id="reg-idnumber" name="idNumber" type="text" inputmode="text" autocomplete="off" maxlength="20" placeholder="6 to 20 letters or numbers"><span class="note">Demo check: we keep only the last 4 characters.</span></div>
      <label class="check"><input type="checkbox" name="terms"> I accept the <a href="terms.html" target="_blank" rel="noopener">sample auction terms</a> and the <a href="privacy.html" target="_blank" rel="noopener">privacy notice</a></label>
      <button class="btn btn-gold btn-block" type="submit">Register to bid</button>
      <p class="msg" id="reg-msg" role="alert"></p>
    </form>
  </div>`;
}

async function renderLot() {
  const page = document.getElementById('lot');
  if (!page) return;
  const id = new URLSearchParams(location.search).get('lot') || '';
  let lot;
  try {
    lot = lotVM(await api('/listings/' + encodeURIComponent(id)));
  } catch (err) {
    page.innerHTML =
      '<div class="wrap empty"><p class="body-text">' +
      (err.status === 404 ? 'Lot not found.' : 'The lot could not load: ' + esc(err.message)) +
      '</p><a class="btn btn-gold" href="auctions.html">Back to live auctions</a></div>';
    return;
  }
  document.title = lot.name + ' · Gavel & Key';
  const me = await currentUser();
  const live = lot.status === 'LIVE';
  const upcoming = lot.status === 'UPCOMING';
  const ended = !live && !upcoming;
  const sold = lot.status === 'ENDED_SOLD';
  const photos = lot.photos;
  const here = 'property.html?lot=' + encodeURIComponent(id);
  const loginLink = 'account.html?next=' + encodeURIComponent(here);
  const registerLink = loginLink + '#register';
  const isBuyer = !!(me && me.role === 'BUYER');
  let approved = false;
  let myReg = null;
  let myAuto = null;
  let watching = false;
  // Staff see the internal record: private reserve, seller contact and full bid log.
  let staff = null;
  if (me && me.role === 'ADMIN') {
    try {
      staff = await api('/admin/listings/' + encodeURIComponent(id));
    } catch (e) {
      staff = null;
    }
  }
  if (me) {
    try {
      const ids = await api('/me/watchlist/ids');
      watching = Array.isArray(ids) && ids.includes(lot.id);
      if (isBuyer) {
        const regs = await api('/me/registrations');
        myReg = (regs || []).find((r) => r.listingId === lot.id && r.status === 'APPROVED') || null;
        approved = !!myReg;
        if (live) {
          const ab = await api('/auctions/' + encodeURIComponent(lot.auctionId) + '/auto-bid');
          myAuto = ab && ab.autoBid ? ab.autoBid : null;
        }
      }
    } catch (e) {
      /* keep the public view working */
    }
  }

  const statusWord = live ? 'Live auction' : upcoming ? 'Coming soon' : sold ? 'Sold' : 'Unsold';
  const statusClass = live ? 'live' : upcoming ? 'soon' : sold ? 'sold' : 'unsold';
  const issuedLabel = lot.packIssuedAt ? dateLong(lot.packIssuedAt) : null;
  const addendumHTML = lot.addendumAt
    ? `<div class="callout warn"><b>Addendum added ${dateLong(lot.addendumAt)}.</b> ${esc(lot.addendumNote || 'The auction pack has changed. Read it before you bid.')}</div>`
    : '';
  const noticeHTML = lot.notice ? `<div class="callout warn"><b>Important notice.</b> ${esc(lot.notice)}</div>` : '';
  const featuresHTML = lot.features.length
    ? `<div class="lot-section"><h2>Key features</h2><ul class="feature-list">${lot.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>`
    : '';
  const noteHTML = lot.note
    ? `<div class="lot-section"><h2>Auctioneer’s note</h2><p>${esc(lot.note)}</p></div>`
    : '';

  const factRows = [
    ['Property type', lot.type],
    ['Bedrooms', String(lot.beds)],
    ['Tenure', lot.tenure + (lot.leaseYears != null ? ' · ' + lot.leaseYears + ' years left' : '')],
    ['Council tax band', lot.councilBand ? 'Band ' + lot.councilBand : '—'],
    ['EPC rating', lot.epc],
    ['Postcode', lot.raw.postcode],
  ];
  if (lot.groundRent != null) factRows.push(['Ground rent', money(lot.groundRent) + ' a year']);
  if (lot.serviceCharge != null) factRows.push(['Service charge', money(lot.serviceCharge) + ' a year']);
  const factsHTML = `<div class="lot-section" id="facts">
      <h2>Property facts</h2>
      <div class="facts-table">${factRows.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
      <p class="map-link">${esc(lot.address)}. <a class="link-gold" href="https://www.openstreetmap.org/search?query=${encodeURIComponent(lot.address)}" target="_blank" rel="noopener">Open map on OpenStreetMap (new tab)</a></p>
    </div>`;

  const docsHTML = lot.packDocs.length
    ? lot.packDocs
        .map(
          (doc) =>
            `<li><span><b>${esc(doc.name)}</b><br><span class="doc-updated">Uploaded by the seller · demo document</span></span><a class="btn btn-ghost btn-sm" href="${esc(doc.url)}" target="_blank" rel="noopener">Open PDF</a></li>`,
        )
        .join('')
    : PACK_DOCS.map(
        (doc, i) =>
          `<li><span><b>${esc(doc.title)}</b>${issuedLabel ? `<br><span class="doc-updated">Sample · updated ${esc(issuedLabel)}</span>` : ''}</span><button type="button" class="btn btn-ghost btn-sm" data-doc="${i}">Preview</button></li>`,
      ).join('');
  const packNote = lot.packDocs.length
    ? 'The documents below were uploaded by the seller for this demo. They are sample files, not real legal documents.'
    : 'The documents below are samples for this demo. They are not real legal documents and cannot be relied on.';

  const contactHTML =
    lot.contactName || lot.contactRole
      ? `<div class="lot-contact"><span class="avatar" aria-hidden="true">${esc(initials(lot.contactName || 'GK'))}</span><div><small>${esc(lot.contactRole || 'Auction contact')}</small><b>${esc(lot.contactName || 'Auction team')}</b><p class="note">Questions about this lot? <a class="link-gold" href="contact.html">Contact the auction team</a>.</p></div></div>`
      : '';

  let regBoxHTML = '';
  let verifyHTML = '';
  if (live || upcoming) {
    if (!me) {
      verifyHTML = `Log in or register as a buyer to bid. <a href="${registerLink}">Register to bid</a> or <a href="${loginLink}">log in</a>.`;
    } else if (!isBuyer) {
      verifyHTML = 'Only buyer accounts can bid. Log in with a buyer account to bid.';
    } else if (approved) {
      regBoxHTML = `<div class="reg-box" id="reg-box">${approvedRegHTML(myReg)}</div>`;
    } else {
      regBoxHTML = registerBoxHTML();
    }
  }

  const autoBoxHTML =
    live && isBuyer
      ? `<div class="auto-box" id="auto-box">
          <h3>Auto-bid (maximum)</h3>
          <p class="hint" id="auto-state"></p>
          <form id="auto-form" novalidate>
            <div class="field"><label for="auto-max">Your maximum bid (£)</label><input id="auto-max" type="number" min="0" step="1" inputmode="numeric"></div>
            <button class="btn btn-ghost-light btn-sm btn-block" type="submit">Set auto-bid</button>
            <button class="btn btn-ghost-light btn-sm btn-block" type="button" id="auto-cancel" hidden>Cancel auto-bid</button>
            <p class="msg" id="auto-msg" role="alert"></p>
          </form>
        </div>`
      : '';

  const bidControlsHTML =
    live && isBuyer
      ? `<div id="bid-controls"${approved ? '' : ' hidden'}>
          <form id="bid-form" novalidate>
            <div class="field">
              <label for="amount">Your bid (£)</label>
              <input id="amount" type="number" min="0" step="1" inputmode="numeric" placeholder="At least ${money(lot.minimum)}">
              <span class="note">Bid step ${money(lot.step)}. Starting bid ${money(lot.starting)}.</span>
            </div>
            <div class="fee-note" id="bid-preview">Enter a bid to see your example total cost.</div>
            <button class="btn btn-gold btn-block" type="submit">Place bid</button>
            <p class="msg" id="bid-msg" role="alert"></p>
          </form>
          ${live && lot.buyNow != null && lot.current == null ? `<button type="button" class="btn btn-ink btn-block buy-now-btn" id="buy-now-btn">Buy it now for ${money(lot.buyNow)}</button><p class="hint">Buy It Now takes the lot at this fixed price. It closes when the first bid is placed.</p>` : ''}
          <p class="hint" id="min-note"></p>
          <div class="fee-note" id="buyer-fees" hidden></div>
          ${autoBoxHTML}
        </div>`
      : '';

  const upcomingNote =
    upcoming && approved
      ? `<p class="hint">You are approved to bid. Bidding opens on ${dateTimeLabel(lot.startAt)}.</p>`
      : '';

  const closingNote = live
    ? `<div class="bid-timer-wrap"><small>Bidding closes in</small><div class="bid-timer" id="lot-timer" data-countdown data-ends="${lot.endAt}">--</div></div>`
    : `<p class="bid-closed">${upcoming ? 'Bidding opens ' + dateTimeLabel(lot.startAt) + '.<br>Closes ' + dateTimeLabel(lot.endAt) + '.' : 'Auction ended ' + dateTimeLabel(lot.endAt)}</p>`;

  const viewingHTML = !ended
    ? `<div class="lot-section" id="viewing">
        <h2>Book a viewing</h2>
        <p>Ask the auction team for an appointment at ${esc(lot.name)}. Requests are saved and shown in the staff panel in this demo.</p>
        <form class="panel form-panel narrow enquiry-form" data-type="VIEWING" data-listing-id="${esc(lot.id)}" novalidate>
          <div class="row2">
            <div class="field"><label for="v-name">Your name</label><input id="v-name" name="name" type="text" autocomplete="name" value="${esc((me && me.fullName) || '')}"></div>
            <div class="field"><label for="v-email">Email</label><input id="v-email" name="email" type="email" autocomplete="email" value="${esc((me && me.email) || '')}"></div>
          </div>
          <div class="row2">
            <div class="field"><label for="v-phone">Phone (optional)</label><input id="v-phone" name="phone" type="tel" autocomplete="tel"></div>
            <div class="field"><label for="v-date">Preferred date (optional)</label><input id="v-date" name="preferredDate" type="date"></div>
          </div>
          <div class="field"><label for="v-message">Notes for the auctioneer</label><textarea id="v-message" name="message" placeholder="Tell us when suits you, or anything we should know."></textarea><span class="note">At least 5 characters.</span></div>
          <button class="btn btn-ink" type="submit">Request a viewing</button>
          <p class="msg" role="alert"></p>
        </form>
      </div>`
    : '';

  const staffHTML = staff
    ? `<div class="staff-panel" id="staff-panel">
        <div class="staff-head"><span class="pill">Staff only</span><h2>Staff view — internal record</h2></div>
        <div class="facts-table">
          <div><small>Private reserve</small><b>${money(staff.reservePricePence)}</b></div>
          <div><small>Reserve met</small><b>${staff.auction && staff.auction.reserveMet ? 'Yes' : 'No'}</b></div>
          <div><small>Starting bid</small><b>${money(staff.startingBidPence)}</b></div>
          <div><small>Bid step</small><b>${money(staff.bidStepPence)}</b></div>
          <div><small>Listing status</small><b>${esc(staff.status)}</b></div>
          <div><small>Seller</small><b>${esc(staff.sellerName)}</b><br><span class="note">${esc(staff.sellerEmail)}</span></div>
        </div>
        <p class="note">Only staff accounts see this panel. Buyers and visitors never get the reserve price or bidder emails from the API.</p>
        <h3>All bids</h3>
        ${staff.bids && staff.bids.length
          ? `<ul class="bid-history">${staff.bids.map((b) => `<li><b>${esc(b.bidderName)}</b> <span class="note">${esc(b.bidderEmail)}</span> · ${money(b.amountPence)} · ${esc(b.status)} · <span class="note">${timeAgo(b.createdAt)}</span></li>`).join('')}</ul>`
          : '<p class="note">No bids yet.</p>'}
      </div>`
    : '';

  const sdltDefault = lot.current != null ? Math.max(lot.current, lot.minimum) : lot.starting;
  const costsHTML = `<div class="lot-section" id="costs">
      <h2>Total cost if you win</h2>
      <p>See the winning bid, the example buyer reservation fee and the estimated stamp duty for this lot in one place.</p>
      ${sdltFormHTML('lot-sdlt', sdltDefault)}
    </div>`;

  const annualRent = lot.rent ? lot.rent * 12 : null;
  const grossYield = annualRent ? grossYieldPct(annualRent, lot.price) : null;
  const netRent = annualRent != null ? Math.max(0, annualRent - (lot.serviceCharge || 0) - (lot.groundRent || 0)) : null;
  const mortgageLoan = Math.round((lot.price * (100 - MORTGAGE_DEPOSIT_PCT)) / 100);
  const monthlyMortgage = monthlyMortgagePence(mortgageLoan, MORTGAGE_RATE_PCT, MORTGAGE_TERM_YEARS);
  const runningHTML = `<div class="lot-section" id="running-costs">
      <h2>Rent and running costs</h2>
      <p>Sample figures for this lot, for guidance only. Check the lease, the service charge accounts and a lender quote before you bid.</p>
      <div class="facts-table">
        <div><small>Estimated rent</small><b>${lot.rent ? money(lot.rent) + ' a month' : 'No rental estimate (land)'}</b></div>
        <div><small>Gross yield at guide price</small><b>${grossYield == null ? '—' : grossYield.toFixed(1) + '%'}</b></div>
        <div><small>Service charge</small><b>${lot.serviceCharge != null ? money(lot.serviceCharge) + ' a year' : '—'}</b></div>
        <div><small>Ground rent</small><b>${lot.groundRent != null ? money(lot.groundRent) + ' a year' : '—'}</b></div>
        <div><small>Rent after service charge and ground rent</small><b>${netRent == null ? '—' : money(netRent) + ' a year'}</b></div>
        <div><small>Mortgage at ${MORTGAGE_RATE_PCT.toFixed(1)}% (${MORTGAGE_DEPOSIT_PCT}% deposit, ${MORTGAGE_TERM_YEARS} years)</small><b>${money(monthlyMortgage)} a month</b></div>
      </div>
      <p class="note">Market rates are planning estimates based on published UK averages (late 2025). <a class="link-gold" href="market.html">See market data and the mortgage calculator</a>.</p>
    </div>`;

  page.innerHTML = `
  <div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a><span>/</span><a href="auctions.html">Auctions</a><span>/</span><span>Lot ${lot.lot}</span></nav></div>
  <section class="lot-head"><div class="wrap">
    <div class="lot-tags"><span class="lot-plate">Lot ${lot.lot}</span><span class="status-pill ${statusClass}">${live ? '<i></i>' : ''}${statusWord}</span></div>
    <h1>${esc(lot.name)}</h1>
    <p class="lot-address">${esc(lot.address)}</p>
    <div class="lot-facts">
      <div><small>Bedrooms</small><b>${lot.beds}</b></div>
      <div><small>Property type</small><b>${esc(lot.type)}</b></div>
      <div><small>Tenure</small><b>${esc(lot.tenure)}</b></div>
      <div><small>EPC rating</small><b>${esc(lot.epc)}</b></div>
      <div><small>Postcode</small><b>${esc(lot.raw.postcode)}</b></div>
    </div>
  </div></section>

  <section class="lot-body"><div class="wrap lot-grid">
    <div class="lot-main">
      ${staffHTML}
      <figure class="detail-photo"><img id="main-photo" src="${esc(photos[0])}" alt="${esc(lot.name)}, ${esc(lot.town)}"></figure>
      ${photos.length > 1 ? `<div class="thumbs">${photos.map((src, i) => `<button type="button" class="thumb${i === 0 ? ' active' : ''}" data-src="${esc(src)}"><img src="${esc(src)}" alt="${esc(lot.name)} photo ${i + 1}"></button>`).join('')}</div>` : ''}

      <div class="lot-section">
        <h2>Description</h2>
        <p>${esc(lot.description)}</p>
      </div>
      ${featuresHTML}
      ${factsHTML}

      <div class="lot-section" id="pack">
        <h2>Buyer Information Pack</h2>
        <p class="note">Read this before you bid. ${issuedLabel ? 'Sample pack issued ' + esc(issuedLabel) + '. ' : ''}${esc(packNote)}</p>
        ${addendumHTML}
        ${noticeHTML}
        <ul class="docs">${docsHTML}</ul>
      </div>
      ${noteHTML}
      ${costsHTML}
      ${runningHTML}
      ${viewingHTML}

      <div class="lot-section">
        <h2>Bid history</h2>
        <ul class="bid-history" id="bid-history"><li>Loading bids…</li></ul>
      </div>

      <div class="lot-section">
        <h2>Before you bid</h2>
        <div class="rule-grid">
          <div><h3>Private reserve</h3><p>The seller sets a minimum price. It stays private. If the highest bid at the end does not reach it, the lot is marked unsold.</p></div>
          <div><h3>Soft close</h3><p>A bid in the last 2 minutes moves the end time to 2 minutes later, so everyone gets a fair chance to answer.</p></div>
          <div><h3>Auto-bid</h3><p>Set your maximum and we bid the smallest step for you when someone bids against you. Your maximum stays private.</p></div>
          <div><h3>Reservation fee</h3><p>If you win, you pay a 4.8% buyer reservation fee including VAT (minimum £6,000, example only) within 24 hours, then the sale moves to contract.</p></div>
        </div>
      </div>
      ${contactHTML}
    </div>

    <aside class="bid-box" id="bid-panel" aria-label="Bidding panel">
      <div class="bid-head">
        <span class="lot-plate">Lot ${lot.lot}</span>
        <span class="status-pill ${statusClass}">${live ? '<i></i>' : ''}${statusWord}</span>
      </div>
      ${closingNote}
      <dl class="bid-prices">
        <div><dt>Guide price</dt><dd>${money(lot.price)}</dd></div>
        ${lot.buyNow != null && (live || upcoming) ? `<div><dt>Buy It Now</dt><dd>${money(lot.buyNow)}</dd></div>` : ''}
        <div class="bid-current"><dt>Current bid</dt><dd id="current-bid">${lot.current == null ? 'No bids yet' : money(lot.current)}</dd></div>
      </dl>
      <p class="bid-meta"><span id="bid-count">${lot.bids.length}</span> bid${lot.bids.length === 1 ? '' : 's'} so far</p>
      ${verifyHTML ? `<p class="hint" id="verify-note">${verifyHTML}</p>` : ''}
      ${regBoxHTML}
      ${bidControlsHTML}
      ${upcomingNote}
      ${ended ? `<p class="hint">${sold ? 'This lot sold at auction. The winning bidder can pay the reservation fee from their <a href="account.html">account page</a>.' : 'This auction ended and the reserve was not met.'}</p>` : ''}
      <button type="button" class="like-btn" id="like-btn">Save this lot</button>
      <p class="hint" id="like-msg" role="alert"></p>
      ${live || upcoming ? `<button type="button" class="btn btn-ghost-light btn-sm btn-block ics-btn" id="ics-btn">Add to calendar (.ics)</button>` : ''}
      <p class="fee-note"><b>Buyer reservation fee (example):</b> 4.8% of the winning bid including VAT, minimum £6,000. You pay it within 24 hours of winning.</p>
    </aside>
  </div></section>

  <dialog class="modal" id="pack-dialog" aria-labelledby="pack-dialog-title">
    <div class="modal-head"><h3 id="pack-dialog-title"></h3><button type="button" class="modal-close" data-close-dialog aria-label="Close preview">Close</button></div>
    <div class="modal-body" id="pack-dialog-body"></div>
    <div class="modal-foot"><button type="button" class="btn btn-ink btn-sm" data-close-dialog>Close preview</button></div>
  </dialog>

  <dialog class="modal" id="bid-dialog" aria-labelledby="bid-dialog-title">
    <div class="modal-head"><h3 id="bid-dialog-title">Confirm your bid</h3><button type="button" class="modal-close" data-close-dialog aria-label="Close">Close</button></div>
    <div class="modal-body">
      <ul class="rows" id="bid-dialog-rows"></ul>
      <p class="note">By placing this bid you accept the <a class="link-gold" href="terms.html">sample auction terms</a>. If you win, you pay the example reservation fee within 24 hours. Stamp duty is an estimate for England and Northern Ireland at the standard rate.</p>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost btn-sm" data-close-dialog>Cancel</button>
      <button type="button" class="btn btn-gold btn-sm" id="bid-confirm">Confirm bid</button>
    </div>
  </dialog>`;

  // Gallery
  const mainPhoto = document.getElementById('main-photo');
  document.querySelectorAll('.thumb').forEach((btn) =>
    btn.addEventListener('click', () => {
      mainPhoto.src = btn.dataset.src;
      document.querySelectorAll('.thumb').forEach((b) => b.classList.toggle('active', b === btn));
    }),
  );

  // Dialogs: close buttons, backdrop click, pack preview
  page.querySelectorAll('dialog').forEach((d) => {
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close();
    });
  });
  page.querySelectorAll('dialog [data-close-dialog]').forEach((b) =>
    b.addEventListener('click', () => b.closest('dialog').close()),
  );
  const packDialog = document.getElementById('pack-dialog');
  const packTitle = document.getElementById('pack-dialog-title');
  const packBody = document.getElementById('pack-dialog-body');
  page.querySelectorAll('[data-doc]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const doc = PACK_DOCS[Number(btn.dataset.doc)];
      if (!doc || !packDialog) return;
      packTitle.textContent = doc.title;
      packBody.innerHTML =
        `<p class="note">${issuedLabel ? 'Sample · pack dated ' + esc(issuedLabel) + '. ' : 'Sample. '}Not a real legal document.</p>` +
        `<p>${esc(doc.text(lot))}</p>` +
        (lot.addendumAt
          ? `<div class="callout warn"><b>Addendum ${dateLong(lot.addendumAt)}:</b> ${esc(lot.addendumNote || '')}</div>`
          : '');
      packDialog.showModal();
    }),
  );

  const currentEl = document.getElementById('current-bid');
  const countEl = document.getElementById('bid-count');
  const minEl = document.getElementById('min-note');
  const timerEl = document.getElementById('lot-timer');
  const historyEl = document.getElementById('bid-history');
  const msg = document.getElementById('bid-msg');
  const feeNote = document.getElementById('buyer-fees');
  const input = document.getElementById('amount');
  const preview = document.getElementById('bid-preview');
  const autoState = document.getElementById('auto-state');
  const autoInput = document.getElementById('auto-max');
  const autoCancel = document.getElementById('auto-cancel');
  const autoMsg = document.getElementById('auto-msg');

  function drawHistory() {
    if (!historyEl) return;
    if (!lot.bids.length) {
      historyEl.innerHTML = '<li>No bids yet. Be the first to bid.</li>';
      return;
    }
    historyEl.innerHTML = lot.bids
      .slice(0, 10)
      .map(
        (b) =>
          `<li><b>${esc(b.bidderName)}</b> · ${money(b.amountPence)}${b.status === 'OUTBID' ? ' <span class="tag">outbid</span>' : ''} · <span class="note">${timeAgo(b.createdAt)}</span></li>`,
      )
      .join('');
  }

  function drawAuto() {
    if (!autoState) return;
    if (myAuto) {
      autoState.innerHTML = `Your auto-bid is active up to <b>${money(myAuto.maxAmountPence)}</b>. We bid the next step for you when someone bids against you.`;
      if (autoCancel) autoCancel.hidden = false;
    } else {
      autoState.textContent = 'Set your maximum and we bid the smallest step for you when someone bids against you. Your maximum stays private.';
      if (autoCancel) autoCancel.hidden = true;
    }
    if (autoInput) autoInput.placeholder = 'At least ' + money(lot.minimum);
  }

  function drawState() {
    if (currentEl) currentEl.textContent = lot.current == null ? 'No bids yet' : money(lot.current);
    if (countEl) countEl.textContent = lot.bids.length;
    const bn = document.getElementById('buy-now-btn');
    if (bn && lot.current != null) bn.hidden = true;
    if (minEl) minEl.textContent = 'Next bid must be at least ' + money(lot.minimum) + '. Bid step ' + money(lot.step) + '.';
    if (input) input.placeholder = 'At least ' + money(lot.minimum);
    if (timerEl) {
      timerEl.dataset.ends = lot.endAt;
      startTimers();
    }
    drawHistory();
    drawAuto();
  }

  async function refresh() {
    try {
      const nextLot = lotVM(await api('/listings/' + encodeURIComponent(id)));
      if (nextLot.status !== 'LIVE' && lot.status === 'LIVE') {
        location.reload();
        return;
      }
      lot = nextLot;
      drawState();
    } catch (e) {
      /* keep the last good view */
    }
  }

  // Save this lot (account watchlist)
  const likeBtn = document.getElementById('like-btn');
  const likeMsg = document.getElementById('like-msg');
  function drawSave() {
    likeBtn.classList.toggle('on', watching);
    likeBtn.setAttribute('aria-pressed', watching ? 'true' : 'false');
    likeBtn.textContent = watching ? 'Saved — remove from watchlist' : 'Save this lot';
  }
  drawSave();
  likeBtn.addEventListener('click', async () => {
    likeMsg.textContent = '';
    if (!me) {
      likeMsg.innerHTML = `Log in to save this lot. <a href="${loginLink}">Log in or register</a>`;
      return;
    }
    likeBtn.disabled = true;
    try {
      if (watching) {
        await api('/listings/' + encodeURIComponent(lot.id) + '/watch', { method: 'DELETE' });
        watching = false;
      } else {
        await api('/listings/' + encodeURIComponent(lot.id) + '/watch', { method: 'POST' });
        watching = true;
      }
      drawSave();
    } catch (err) {
      show(likeMsg, false, err.message);
    }
    likeBtn.disabled = false;
  });

  const icsBtn = document.getElementById('ics-btn');
  if (icsBtn) icsBtn.addEventListener('click', () => downloadIcs(lot));

  drawState();

  // Buy It Now: fixed price take-it option, open until the first bid.
  const buyNowBtn = document.getElementById('buy-now-btn');
  if (buyNowBtn) {
    buyNowBtn.addEventListener('click', async () => {
      const fee = reservationFee(lot.buyNow);
      const ok = window.confirm(
        'Buy it now for ' + money(lot.buyNow) + '?\n\nThis ends the auction straight away with you as the winning bidder.\n\nBuyer reservation fee (example): ' + money(fee) + '\nTotal if you win: ' + money(lot.buyNow + fee),
      );
      if (!ok) return;
      buyNowBtn.disabled = true;
      try {
        await api('/auctions/' + encodeURIComponent(lot.auctionId) + '/buy-now', { method: 'POST' });
        window.alert('You bought it now. Pay the reservation fee from your account.');
        location.href = 'account.html';
      } catch (err) {
        window.alert(err.message);
        buyNowBtn.disabled = false;
        await refresh();
      }
    });
  }

  if (!(live && isBuyer)) {
    if (live) setInterval(refresh, 15000);
    return;
  }

  // Bidder registration (demo ID check)
  const regForm = document.getElementById('reg-form');
  if (regForm) {
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(regForm));
      const regMsg = document.getElementById('reg-msg');
      const idNumber = String(d.idNumber || '').replace(/\s+/g, '');
      if (!/^[A-Za-z0-9]{6,20}$/.test(idNumber)) {
        show(regMsg, false, 'Enter 6 to 20 letters or numbers (no spaces).');
        return;
      }
      if (!d.terms) {
        show(regMsg, false, 'Tick the box to accept the auction terms.');
        return;
      }
      const btn = regForm.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const res = await api('/listings/' + encodeURIComponent(lot.id) + '/bid-registration', {
          method: 'POST',
          body: { idType: d.idType, idNumber, acceptTerms: true },
        });
        myReg = res;
        approved = true;
        const box = document.getElementById('reg-box');
        if (box) box.innerHTML = approvedRegHTML(res);
        const controls = document.getElementById('bid-controls');
        if (controls) controls.hidden = false;
        if (input) input.focus();
      } catch (err) {
        show(regMsg, false, err.message);
        if (btn) btn.disabled = false;
      }
    });
  }

  // Bid total preview
  function drawPreview() {
    if (!preview) return;
    const p = toPence(input.value);
    if (!Number.isFinite(p)) {
      preview.textContent = 'Enter a bid to see your example total cost.';
      return;
    }
    const fee = reservationFee(p);
    const duty = stampDuty(p, 'STANDARD');
    preview.innerHTML = `If you win at ${money(p)}: buyer reservation fee (example) <b>${money(fee)}</b> · total to pay us <b>${money(p + fee)}</b> · stamp duty estimate <b>${money(duty)}</b>`;
  }
  input.addEventListener('input', drawPreview);

  // Bid form with confirm dialog
  const form = document.getElementById('bid-form');
  const bidDialog = document.getElementById('bid-dialog');
  const dialogRows = document.getElementById('bid-dialog-rows');
  const confirmBtn = document.getElementById('bid-confirm');
  let pendingAmount = NaN;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (feeNote) feeNote.hidden = true;
    if (!approved) {
      show(msg, false, 'Register to bid for this lot first, using the box above.');
      return;
    }
    const amountPence = toPence(input.value);
    if (!Number.isFinite(amountPence)) {
      show(msg, false, 'Enter a bid in pounds.');
      return;
    }
    pendingAmount = amountPence;
    const fee = reservationFee(amountPence);
    const duty = stampDuty(amountPence, 'STANDARD');
    dialogRows.innerHTML = `
      <li><span>Your bid</span><b>${money(amountPence)}</b></li>
      <li><span>Buyer reservation fee (4.8% inc VAT, minimum £6,000) — example</span><b>${money(fee)}</b></li>
      <li><span>Total to pay us if you win</span><b>${money(amountPence + fee)}</b></li>
      <li><span>Stamp duty (estimate, standard rate)</span><b>${money(duty)}</b></li>
      <li class="total"><span>Total cost (estimate)</span><b>${money(amountPence + fee + duty)}</b></li>`;
    bidDialog.showModal();
  });

  confirmBtn.addEventListener('click', async () => {
    if (!Number.isFinite(pendingAmount)) {
      bidDialog.close();
      return;
    }
    confirmBtn.disabled = true;
    try {
      const res = await api('/auctions/' + encodeURIComponent(lot.auctionId) + '/bids', {
        method: 'POST',
        body: { amountPence: pendingAmount },
      });
      bidDialog.close();
      if (res.leading) {
        show(msg, true, 'Bid accepted. You are the highest bidder.' + (res.extended ? ' The end time moved 2 minutes later (soft close).' : ''));
        if (feeNote) {
          const fee = reservationFee(pendingAmount);
          feeNote.hidden = false;
          feeNote.innerHTML = `If you win at ${money(pendingAmount)}, the buyer reservation fee (example) is <b>${money(fee)}</b>. Total to pay us: <b>${money(pendingAmount + fee)}</b>.`;
        }
        input.value = '';
        drawPreview();
      } else {
        msg.className = 'msg error';
        msg.textContent =
          'Another bidder’s auto-bid answered straight away. The current bid is now ' +
          money(res.auction.currentBidPence) +
          '. Raise your bid or set your own auto-bid.';
      }
      await refresh();
    } catch (err) {
      bidDialog.close();
      if (err.status === 401) {
        msg.className = 'msg error';
        msg.innerHTML = `Log in to place a bid. <a href="${loginLink}">Log in or register</a>`;
      } else if (err.code === 'BIDDER_NOT_REGISTERED') {
        msg.className = 'msg error';
        msg.textContent = err.message + ' Reload the page to register.';
      } else {
        show(msg, false, err.message);
        await refresh();
      }
    }
    confirmBtn.disabled = false;
  });

  // Auto-bid (maximum bidding)
  const autoForm = document.getElementById('auto-form');
  autoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!approved) {
      show(autoMsg, false, 'Register to bid first, using the box above.');
      return;
    }
    const maxPence = toPence(autoInput.value);
    if (!Number.isFinite(maxPence)) {
      show(autoMsg, false, 'Enter your maximum bid in pounds.');
      return;
    }
    try {
      const res = await api('/auctions/' + encodeURIComponent(lot.auctionId) + '/auto-bid', {
        method: 'PUT',
        body: { maxAmountPence: maxPence },
      });
      myAuto = res.autoBid;
      autoInput.value = '';
      if (res.leading && res.placedBid) {
        autoMsg.className = 'msg ok';
        autoMsg.textContent =
          'Auto-bid set at ' +
          money(maxPence) +
          '. The current bid is now ' +
          money(res.auction.currentBidPence) +
          ' and you are the highest bidder.' +
          (res.extended ? ' The end time moved 2 minutes later (soft close).' : '');
      } else if (res.leading) {
        autoMsg.className = 'msg ok';
        autoMsg.textContent = 'Auto-bid updated to ' + money(maxPence) + '. You are already the highest bidder.';
      } else {
        autoMsg.className = 'msg error';
        autoMsg.textContent =
          'Auto-bid set at ' +
          money(maxPence) +
          '. Another bidder is still ahead at ' +
          money(res.auction.currentBidPence) +
          '. Raise your maximum to take the lead.';
      }
      await refresh();
    } catch (err) {
      show(autoMsg, false, err.message);
    }
  });

  autoCancel.addEventListener('click', async () => {
    try {
      await api('/auctions/' + encodeURIComponent(lot.auctionId) + '/auto-bid', { method: 'DELETE' });
      myAuto = null;
      drawAuto();
      show(autoMsg, true, 'Auto-bid cancelled.');
    } catch (err) {
      show(autoMsg, false, err.message);
    }
  });

  // Show new bids from other people without a page reload.
  setInterval(refresh, 15000);
}

/* ------------------------------ Fee calculator ----------------------------- */

function initFees() {
  const input = document.getElementById('price');
  const out = document.getElementById('fee-result');
  const buttons = document.querySelectorAll('[data-role]');
  if (!input || !out) return;
  let role = 'buyer';
  buttons.forEach(b => b.classList.toggle('active', b.dataset.role === role));

  function draw() {
    const price = toPence(input.value);
    if (!Number.isFinite(price)) {
      out.innerHTML = '<p class="msg error">Enter a price in pounds above £0.</p>';
      return;
    }
    if (role === 'buyer') {
      const fee = reservationFee(price);
      const total = price + fee;
      out.innerHTML = `
        <h3>If you win at ${money(price)}</h3>
        <ul class="rows">
          <li><span>Winning bid</span><b>${money(price)}</b></li>
          <li><span>Buyer reservation fee (4.8% inc VAT, minimum £6,000) — example</span><b>${money(fee)}</b></li>
          <li class="total"><span>Total if you win</span><b>${money(total)}</b></li>
        </ul>
        <p class="note">The reservation fee is paid within 24 hours of winning. The balance and completion follow the contract. Fees are examples only, not final business fees.</p>`;
    } else {
      out.innerHTML = `
        <h3>If you sell for ${money(price)}</h3>
        <ul class="rows">
          <li><span>Guide or sale price</span><b>${money(price)}</b></li>
          <li><span>Seller commission</span><b>Agreed at instruction</b></li>
          <li class="total"><span>You receive (before any agreed fee)</span><b>${money(price)}</b></li>
        </ul>
        <p class="note">Seller fees are agreed when the property is instructed. This demo charges no seller fee. The only example fee is the buyer reservation fee (4.8% including VAT, minimum £6,000).</p>`;
    }
  }
  buttons.forEach(b => b.addEventListener('click', () => {
    role = b.dataset.role;
    buttons.forEach(x => x.classList.toggle('active', x === b));
    draw();
  }));
  input.addEventListener('input', draw);
  draw();
}

/* --------------------------------- Account -------------------------------- */

const BID_STATUS = {
  LEADING: ['Leading', 'ok'],
  OUTBID: ['Outbid', 'bad'],
  WON: ['Won — fee due', ''],
  LOST: ['Lost', ''],
  DEPOSIT_PAID: ['Deposit paid', 'ok'],
};

let dashUser = null;

async function loadBids() {
  const box = document.getElementById('my-bids');
  const wonBox = document.getElementById('won-lots');
  if (!box) return;
  let items;
  try {
    items = await api('/me/bids');
  } catch (err) {
    box.innerHTML = '<p class="body-text">Your bids could not load: ' + esc(err.message) + '</p>';
    return;
  }

  if (!items.length) {
    box.innerHTML = '<p class="body-text">You have not placed a bid yet. <a class="link-gold" href="auctions.html">See live auctions</a>.</p>';
  } else {
    box.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr>
      <th>Lot</th><th>My highest bid</th><th>Current bid</th><th>Status</th><th></th>
    </tr></thead><tbody>${items.map(it => {
      const st = BID_STATUS[it.status] || [it.status, ''];
      let action = `<a class="link-gold" href="property.html?lot=${encodeURIComponent(it.listingId)}">${it.status === 'OUTBID' ? 'Bid again' : 'View lot'}</a>`;
      if (it.status === 'WON' && it.payment && it.payment.status === 'PENDING') {
        action = `<button type="button" class="btn btn-gold btn-sm" data-pay="${esc(it.auctionId)}">Pay fee ${money(it.payment.amountPence)}</button>`;
      } else if (it.status === 'WON' && it.payment && it.payment.status === 'EXPIRED') {
        action = '<span class="pill bad">Payment expired</span>';
      }
      return `<tr>
        <td><b>${esc(it.listingTitle)}</b></td>
        <td>${money(it.yourBidPence)}</td>
        <td>${it.currentBidPence == null ? '—' : money(it.currentBidPence)}</td>
        <td><span class="pill ${st[1]}">${st[0]}</span>${it.autoBidPence ? '<br><span class="note">Auto-bid up to ' + money(it.autoBidPence) + '</span>' : ''}</td>
        <td>${action}</td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
  }

  if (!wonBox) return;
  const won = items.filter(it => it.status === 'WON' || it.status === 'DEPOSIT_PAID');
  if (!won.length) {
    wonBox.innerHTML = '<p class="note">No won lots yet.</p>';
  } else {
    wonBox.innerHTML = won.map(it => {
      const p = it.payment;
      const paid = it.status === 'DEPOSIT_PAID';
      const fee = p ? p.amountPence : reservationFee(it.currentBidPence || it.yourBidPence);
      return `<div class="won-item">
        <h3 class="sub">${esc(it.listingTitle)}</h3>
        <ul class="rows">
          <li><span>Winning bid</span><b>${money(it.currentBidPence == null ? it.yourBidPence : it.currentBidPence)}</b></li>
          <li><span>Buyer reservation fee (example)</span><b>${money(fee)}</b></li>
          <li class="total"><span>${paid ? 'Reservation fee paid' : 'Reservation fee due'}</span><b>${money(fee)}</b></li>
        </ul>
        ${paid
          ? `<p class="note"><span class="pill ok">Deposit paid</span>${p && p.paidAt ? ' Paid on ' + dateTimeLabel(p.paidAt) : ''}</p>`
          : p && p.status === 'EXPIRED'
            ? '<p class="note"><span class="pill bad">Payment window closed</span> The 24-hour payment window has ended.</p>'
            : `<p class="note">Pay within 24 hours of the auction closing.${p ? ' Deadline: ' + dateTimeLabel(p.checkoutExpiresAt) : ''}</p>
               <button type="button" class="btn btn-gold btn-sm" data-pay="${esc(it.auctionId)}">Pay reservation fee ${money(fee)}</button>`}
      </div>`;
    }).join('<hr>');
    wonBox.querySelectorAll('[data-pay]').forEach(b => b.addEventListener('click', () => payFlow(b.dataset.pay)));
  }

  box.querySelectorAll('[data-pay]').forEach(b => b.addEventListener('click', () => payFlow(b.dataset.pay)));
}

async function payFlow(auctionId) {
  try {
    const p = await api('/payments/checkout/' + encodeURIComponent(auctionId), { method: 'POST' });
    if (!p.demoCheckout && p.checkoutUrl) { location.href = p.checkoutUrl; return; }
    const ok = window.confirm('Demo test checkout\n\nReservation fee (example): ' + money(p.amountPence) + '\n\nOK = pay with the test success card\nCancel = test a declined card');
    const outcome = ok ? 'success' : 'decline';
    await api('/payments/' + encodeURIComponent(p.id) + '/mock-confirm', { method: 'POST', body: { outcome } });
    window.alert('Payment complete. Your reservation fee is paid.');
  } catch (err) {
    window.alert(err.message);
  }
  await loadBids();
}

async function loadWatchlist() {
  const box = document.getElementById('watchlist');
  if (!box) return;
  let items;
  try {
    items = (await api('/me/watchlist')).items || [];
  } catch (err) {
    box.innerHTML = '<p class="note">Saved lots could not load: ' + esc(err.message) + '</p>';
    return;
  }
  const lots = items.map(lotVM);
  if (!lots.length) {
    box.innerHTML = '<p class="body-text">No saved lots yet. Press “Save this lot” on any property page.</p>';
    return;
  }
  box.innerHTML = lots.map(l => `<article class="dash-card">
      <img src="${esc(l.img)}" alt="${esc(l.name)}">
      <div class="dash-body">
        <span class="dash-status${l.status === 'LIVE' ? ' on' : ''}">${l.status === 'LIVE' ? 'Live' : l.status === 'UPCOMING' ? 'Coming soon' : l.status === 'ENDED_SOLD' ? 'Sold' : 'Unsold'}</span>
        <h3>${esc(l.name)}</h3>
        <p class="note">Lot ${l.lot} · ${esc(l.place)} · Guide price ${money(l.price)}</p>
        <p class="note">${l.status === 'LIVE' ? 'Bidding closes in <b><span data-countdown data-ends="' + l.endAt + '">--</span></b>' : l.status === 'UPCOMING' ? 'Bidding opens ' + dateTimeLabel(l.startAt) : 'Closed ' + dateLabel(l.endAt)}</p>
        <a class="view" href="property.html?lot=${encodeURIComponent(l.id)}">View lot <span>→</span></a>
      </div>
    </article>`).join('');
  startTimers();
}

async function loadRegistrations(user) {
  const box = document.getElementById('registrations');
  if (!box) return;
  if (user.role !== 'BUYER') {
    box.innerHTML = '<p class="body-text">Bidder checks apply to buyer accounts. Seller and staff accounts cannot bid.</p>';
    return;
  }
  let items;
  try {
    items = (await api('/me/registrations')) || [];
  } catch (err) {
    box.innerHTML = '<p class="note">Bidder checks could not load: ' + esc(err.message) + '</p>';
    return;
  }
  if (!items.length) {
    box.innerHTML = '<p class="body-text">No bidder checks yet. Open any live or upcoming lot and press “Register to bid” to add a sample ID check.</p>';
    return;
  }
  box.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Lot</th><th>ID check (demo)</th><th>Status</th><th>Approved</th><th></th></tr></thead><tbody>${items.map(r => `<tr>
      <td><b>${esc(r.listingTitle)}</b>${r.lotNumber ? '<br><span class="note">Lot ' + r.lotNumber + '</span>' : ''}</td>
      <td>${esc(ID_TYPE_LABEL[r.idType] || r.idType)} ending ${esc(r.idLast4)}</td>
      <td><span class="pill ${r.status === 'APPROVED' ? 'ok' : 'bad'}">${r.status === 'APPROVED' ? 'Approved' : r.status === 'PENDING' ? 'Pending' : 'Rejected'}</span></td>
      <td>${r.approvedAt ? dateTimeLabel(r.approvedAt) : '—'}</td>
      <td><a class="link-gold" href="property.html?lot=${encodeURIComponent(r.listingId)}">View lot</a></td>
    </tr>`).join('')}</tbody></table></div>`;
}

/* ------------------------------ Seller listings ---------------------------- */

function auctionStateLabel(l) {
  if (l.status === 'DRAFT') return 'Draft';
  if (l.status === 'PENDING_REVIEW') return 'Waiting for staff review';
  if (l.status === 'REJECTED') return 'Rejected';
  if (l.status === 'WITHDRAWN') return 'Withdrawn';
  if (l.auction) {
    const s = l.auction.status;
    if (s === 'LIVE') return 'Live now';
    if (s === 'SCHEDULED') return 'Scheduled (not started)';
    if (s === 'ENDED_SOLD') return 'Sold';
    if (s === 'ENDED_UNSOLD') return 'Unsold (reserve not met)';
  }
  return l.status === 'PUBLISHED' ? 'Published' : l.status;
}

async function loadSellerListings(user, boxId) {
  const box = document.getElementById(boxId || 'my-listings');
  if (!box) return;
  if (user.role !== 'SELLER' && user.role !== 'AGENCY') {
    box.innerHTML = `<div class="panel"><p>You have a ${esc(String(user.role).toLowerCase())} account, so you cannot list a property here. To sell, <a class="link-gold" href="account.html#register">register a seller account</a> with another email.</p></div>`;
    return;
  }
  let items;
  try {
    items = await api('/seller/listings');
  } catch (err) {
    box.innerHTML = '<p class="body-text">Your listings could not load: ' + esc(err.message) + '</p>';
    return;
  }
  if (!items.length) {
    box.innerHTML = '<p class="body-text">You have no listings yet.</p><p style="margin-top:14px"><a class="btn btn-gold" href="sell.html">Submit your property</a></p>';
    return;
  }
  box.innerHTML = items.map(l => {
    const photo = (l.imageUrls && l.imageUrls[0]) || SAMPLE_IMAGE;
    const editable = l.status === 'DRAFT' || l.status === 'REJECTED';
    const live = l.auction && l.auction.status === 'LIVE';
    const current = l.auction ? l.auction.currentBidPence : null;
    return `<article class="dash-card">
      <img src="${esc(photo)}" alt="${esc(l.title)}">
      <div class="dash-body">
        <span class="dash-status${live ? ' on' : ''}">${esc(auctionStateLabel(l))}</span>
        <h3>${esc(l.title)}</h3>
        <p class="note">${l.lotNumber ? 'Lot ' + l.lotNumber + ' · ' : ''}${esc(l.addressLine1)}, ${esc(l.town)}, ${esc(l.postcode)}</p>
        <div class="dash-stats">
          <div><b>${money(l.guidePricePence)}</b><span>Guide price</span></div>
          <div><b>${money(l.reservePricePence)}</b><span>Private reserve</span></div>
          <div><b>${l.auction && current != null ? money(current) : '—'}</b><span>Highest bid</span></div>
          <div><b>${money(l.bidStepPence)}</b><span>Bid step</span></div>
        </div>
        <p class="note">Auction window: ${dateTimeLabel(l.auctionStartAt)} → ${dateTimeLabel(l.auctionEndAt)}</p>
        ${l.rejectionReason ? `<p class="msg error">Rejected: ${esc(l.rejectionReason)}</p>` : ''}
        ${l.status === 'PENDING_REVIEW' ? '<p class="note">Staff will check this listing. When approved, it gets a lot number and a scheduled auction.</p>' : ''}
        <p class="note" style="margin-top:10px">
          ${editable ? `<a class="btn btn-ghost btn-sm" href="sell.html?edit=${encodeURIComponent(l.id)}">Edit</a>
          <button type="button" class="btn btn-ink btn-sm" data-submit="${esc(l.id)}">Submit for review</button>` : ''}
          ${l.status === 'PUBLISHED' && l.lotNumber ? `<a class="link-gold" href="property.html?lot=${encodeURIComponent(l.id)}">View public lot page →</a>` : ''}
        </p>
        <p class="msg" data-list-msg role="alert"></p>
      </div>
    </article>`;
  }).join('');

  box.querySelectorAll('[data-submit]').forEach(btn => btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      await api('/seller/listings/' + encodeURIComponent(btn.dataset.submit) + '/submit', { method: 'POST' });
      await loadSellerListings(user, boxId);
    } catch (err) {
      btn.disabled = false;
      const msgEl = btn.closest('.dash-body').querySelector('[data-list-msg]');
      if (msgEl) show(msgEl, false, err.message);
    }
  }));
}

async function loadAccount(user) {
  const section = document.getElementById('dashboard');
  if (!section) return;
  if (!user) { section.hidden = true; return; }
  dashUser = user;
  section.hidden = false;
  // Each role sees only its own dashboard panels.
  section.querySelectorAll('[data-role-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.rolePanel !== user.role;
  });
  const nameEl = document.getElementById('dash-name');
  if (nameEl) nameEl.textContent = ', ' + (user.fullName || user.email);
  const info = document.getElementById('acct-info');
  if (info) info.innerHTML = `<b>${esc(user.fullName)}</b>${user.agencyName ? ' · <b>' + esc(user.agencyName) + '</b>' : ''}<br><span class="note">${esc(user.email)}</span><p style="margin-top:10px">${esc(ROLE_LABEL[user.role] || '')}</p>`;
  if (user.role === 'BUYER') {
    await Promise.all([loadBids(), loadRegistrations(user), loadWatchlist()]);
  } else if (user.role === 'SELLER') {
    await loadSellerListings(user, 'my-listings');
  } else if (user.role === 'AGENCY') {
    await loadSellerListings(user, 'agency-listings');
  }
  startTimers();
}

function initAccount(user) {
  if (user) loadAccount(user);

  const login = document.getElementById('login-form');
  const loginMsg = document.getElementById('login-msg');
  // Stripe Checkout returns to this page with ?payment=success or ?payment=cancelled.
  const payParam = new URLSearchParams(location.search).get('payment');
  if (payParam === 'success') show(loginMsg, true, 'Payment received. Your reservation fee is paid. It shows in your account below.');
  else if (payParam === 'cancelled') show(loginMsg, false, 'Payment cancelled. You can pay the reservation fee from your account before the 24-hour window closes.');
  login.addEventListener('submit', async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(login));
    if (!isEmail(d.email) || !d.password) {
      show(loginMsg, false, 'Enter a valid email and your password.');
      return;
    }
    try {
      const res = await api('/auth/login', { method: 'POST', body: { email: d.email.trim(), password: d.password } });
      drawAuth(res.user);
      login.reset();
      const next = safeNext();
      if (next) { location.href = next; return; }
      show(loginMsg, true, 'Logged in. You can now bid, sell or pay from this page.');
      await loadAccount(res.user);
    } catch (err) {
      show(loginMsg, false, err.message);
    }
  });

  const register = document.getElementById('register-form');
  const registerMsg = document.getElementById('register-msg');
  wirePasswordRules(document.getElementById('reg-password'), document.getElementById('reg-pw-rules'));
  register.addEventListener('submit', async e => {
    e.preventDefault();
    // Block a second submit while the first request is still running.
    if (register.dataset.busy === '1') return;
    register.dataset.busy = '1';
    const regBtn = register.querySelector('button[type="submit"]');
    if (regBtn) regBtn.disabled = true;
    try {
    const d = Object.fromEntries(new FormData(register));
    const errors = [];
    if (String(d.name || '').trim().length < 2) errors.push('Enter your full name.');
    if (!isEmail(d.email)) errors.push('Enter a valid email address.');
    const pwProblems = passwordProblems(d.password);
    if (pwProblems.length) errors.push('Password must have: ' + pwProblems.join(', ').toLowerCase() + '.');
    if (d.password !== d.confirm) errors.push('The two passwords do not match.');
    if (!d.terms) errors.push('Tick the box to accept the terms.');
    if (errors.length) { show(registerMsg, false, errors.join(' ')); return; }
    try {
      const res = await api('/auth/register', {
        method: 'POST',
        body: { fullName: d.name.trim(), email: d.email.trim(), password: d.password, role: d.role === 'SELLER' ? 'SELLER' : 'BUYER' },
      });
      drawAuth(res.user);
      register.reset();
      const next = safeNext();
      if (next) { location.href = next; return; }
      show(registerMsg, true, 'Account created. You are logged in.');
      await loadAccount(res.user);
    } catch (err) {
      show(registerMsg, false, err.message);
    }
    } finally {
      register.dataset.busy = '';
      if (regBtn) regBtn.disabled = false;
    }
  });

  // Password reset: request a link by email, then set a new password from the link.
  const pwPanel = document.getElementById('pw-panel');
  const forgotBtn = document.getElementById('forgot-btn');
  const forgotForm = document.getElementById('forgot-form');
  const resetForm = document.getElementById('reset-form');
  const resetToken = new URLSearchParams(location.search).get('reset') || '';
  function openPanel(showReset) {
    if (!pwPanel) return;
    pwPanel.hidden = false;
    if (forgotForm) forgotForm.hidden = showReset;
    if (resetForm) resetForm.hidden = !showReset;
  }
  if (forgotBtn) {
    forgotBtn.addEventListener('click', () => {
      openPanel(false);
      const f = document.getElementById('forgot-email');
      const loginEmail = document.getElementById('login-email');
      if (f && !f.value && loginEmail) f.value = loginEmail.value || '';
      pwPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
  if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fmsg = document.getElementById('forgot-msg');
      const email = String(new FormData(forgotForm).get('email') || '').trim();
      if (!isEmail(email)) {
        show(fmsg, false, 'Enter a valid email address.');
        return;
      }
      try {
        const res = await api('/auth/forgot-password', { method: 'POST', body: { email } });
        let html = esc('If an account exists for that email, a reset link has been sent. It expires in 1 hour.');
        if (res && res.demoResetUrl) {
          const u = new URL(res.demoResetUrl);
          html +=
            '<br><b>Demo email mode:</b> no real email was sent. <a class="link-gold" href="' +
            esc(u.pathname + u.search + u.hash) +
            '">Open your reset link</a>. In a live site this would arrive by email.';
        }
        fmsg.className = 'msg ok';
        fmsg.innerHTML = html;
      } catch (err) {
        show(fmsg, false, err.message);
      }
    });
  }
  if (resetForm) {
    wirePasswordRules(document.getElementById('reset-password'), document.getElementById('reset-pw-rules'));
    resetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rmsg = document.getElementById('reset-msg');
      const d = Object.fromEntries(new FormData(resetForm));
      const pwProblems = passwordProblems(d.password);
      if (pwProblems.length) {
        show(rmsg, false, 'Password must have: ' + pwProblems.join(', ').toLowerCase() + '.');
        return;
      }
      if (d.password !== d.confirm) {
        show(rmsg, false, 'The two passwords do not match.');
        return;
      }
      try {
        await api('/auth/reset-password', { method: 'POST', body: { token: resetToken, password: d.password } });
        resetForm.reset();
        show(rmsg, true, 'Password updated. Log in with your new password.');
        history.replaceState(null, '', location.pathname);
      } catch (err) {
        show(rmsg, false, err.message);
      }
    });
  }
  if (resetToken) openPanel(true);
}

/* -------------------------------- Sell page -------------------------------- */

function toLocalInput(iso) {
  const d = new Date(iso);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

async function initSell(user) {
  const form = document.getElementById('sell-form');
  const msg = document.getElementById('sell-msg');
  const done = document.getElementById('sell-done');
  if (!form) return;
  const editId = new URLSearchParams(location.search).get('edit') || '';

  // Files uploaded in this form. Photos and PDFs are stored by the API and listed by URL.
  let uploadedPhotos = [];
  let uploadedDocs = [];
  const photoList = document.getElementById('photo-list');
  const docList = document.getElementById('doc-list');
  function drawUploads() {
    if (photoList) {
      photoList.innerHTML = uploadedPhotos
        .map((p, i) => `<li><span>${esc(p.name)}</span> <button type="button" class="link-btn" data-remove-photo="${i}">Remove</button></li>`)
        .join('');
      photoList.querySelectorAll('[data-remove-photo]').forEach((b) =>
        b.addEventListener('click', () => {
          uploadedPhotos.splice(Number(b.dataset.removePhoto), 1);
          drawUploads();
        }),
      );
    }
    if (docList) {
      docList.innerHTML = uploadedDocs
        .map((d, i) => `<li><span>${esc(d.name)}</span> <button type="button" class="link-btn" data-remove-doc="${i}">Remove</button></li>`)
        .join('');
      docList.querySelectorAll('[data-remove-doc]').forEach((b) =>
        b.addEventListener('click', () => {
          uploadedDocs.splice(Number(b.dataset.removeDoc), 1);
          drawUploads();
        }),
      );
    }
  }
  async function handleUploads(input, kind) {
    if (!input || !input.files || !input.files.length) return;
    const files = Array.from(input.files);
    input.disabled = true;
    try {
      if (!user) throw new Error('Log in as a seller to upload files.');
      for (const file of files) {
        const res = await uploadFile(file, kind);
        if (kind === 'document') uploadedDocs.push({ name: res.name, url: res.url });
        else uploadedPhotos.push({ name: res.name, url: res.url });
        drawUploads();
      }
      msg.className = 'msg ok';
      msg.textContent = files.length + (kind === 'document' ? ' document' : ' photo') + (files.length === 1 ? '' : 's') + ' uploaded.';
    } catch (err) {
      show(msg, false, err.message);
    }
    input.value = '';
    input.disabled = false;
  }
  const photoInput = document.getElementById('photo-upload');
  const docInput = document.getElementById('doc-upload');
  if (photoInput) photoInput.addEventListener('change', () => handleUploads(photoInput, 'image'));
  if (docInput) docInput.addEventListener('change', () => handleUploads(docInput, 'document'));
  drawUploads();

  const startEl = document.getElementById('auction-start');
  const endEl = document.getElementById('auction-end');
  if (!editId && startEl && endEl) {
    const s = new Date(); s.setDate(s.getDate() + 1); s.setHours(9, 0, 0, 0);
    const e = new Date(s); e.setDate(e.getDate() + 7); e.setHours(12, 0, 0, 0);
    startEl.value = toLocalInput(s.toISOString());
    endEl.value = toLocalInput(e.toISOString());
  }

  if (editId) {
    if (!user) {
      show(msg, false, 'Log in as the seller to edit this listing.');
      form.hidden = true;
      return;
    }
    try {
      const l = await api('/seller/listings/' + encodeURIComponent(editId));
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set('title', l.title);
      set('address', l.addressLine1);
      set('town', l.town);
      set('postcode', l.postcode);
      set('ptype', l.propertyType);
      set('beds', l.bedrooms);
      set('tenure', l.tenure);
      set('epc', l.epcRating || 'C');
      set('council-tax', l.councilTaxBand || '');
      set('features', (l.keyFeatures || []).join('\n'));
      set('lease-years', l.leaseYearsRemaining == null ? '' : l.leaseYearsRemaining);
      set('ground-rent', l.groundRentPence == null ? '' : l.groundRentPence / 100);
      set('service-charge', l.serviceChargePence == null ? '' : l.serviceChargePence / 100);
      set('price', l.guidePricePence / 100);
      set('rent', l.estimatedRentPence == null ? '' : l.estimatedRentPence / 100);
      set('starting', l.startingBidPence / 100);
      set('reserve', l.reservePricePence / 100);
      set('buy-now', l.buyNowPence == null ? '' : l.buyNowPence / 100);
      set('step', l.bidStepPence / 100);
      set('description', l.description);
      const allImages = (l.imageUrls || []).filter(u => u !== SAMPLE_IMAGE);
      uploadedPhotos = allImages.filter(u => u.startsWith('/api/v1/files/')).map((u, i) => ({ name: 'Uploaded photo ' + (i + 1), url: u }));
      uploadedDocs = (l.packDocuments || []).slice();
      drawUploads();
      set('image-urls', allImages.filter(u => !u.startsWith('/api/v1/files/')).join('\n'));
      set('auction-start', toLocalInput(l.auctionStartAt));
      set('auction-end', toLocalInput(l.auctionEndAt));
      const h = document.querySelector('#sell-form h3');
      if (h) h.textContent = 'Edit your listing';
    } catch (err) {
      show(msg, false, err.message);
      form.hidden = true;
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (done) done.hidden = true;
    const d = Object.fromEntries(new FormData(form));
    const errors = [];
    if (!user) errors.push('Log in as a seller to submit your property.');
    if (String(d.title || '').trim().length < 5) errors.push('Enter a listing title of at least 5 characters.');
    if (String(d.address || '').trim().length < 2) errors.push('Enter the property address.');
    if (String(d.town || '').trim().length < 2) errors.push('Enter the town.');
    if (!/^[A-Za-z]{1,2}\d[A-Za-z\d]?\s?\d[A-Za-z]{2}$/.test(String(d.postcode || '').trim())) errors.push('Enter a valid UK postcode.');
    if (String(d.description || '').trim().length < 20) errors.push('Write at least 20 characters about the property.');
    const guide = toPence(d.price);
    if (!Number.isFinite(guide)) errors.push('Enter a guide price in pounds.');
    const rentRaw = String(d.rent || '').trim();
    const estimatedRentPence = rentRaw === '' ? null : toPence(rentRaw);
    if (rentRaw !== '' && !Number.isFinite(estimatedRentPence)) errors.push('Enter the estimated monthly rent in pounds, or leave it empty.');
    const starting = String(d.starting || '').trim() === '' ? guide : toPence(d.starting);
    const reserve = String(d.reserve || '').trim() === '' ? guide : toPence(d.reserve);
    const step = String(d.step || '').trim() === '' ? 100000 : toPence(d.step);
    if (!Number.isFinite(starting)) errors.push('Enter a valid starting bid.');
    if (!Number.isFinite(reserve)) errors.push('Enter a valid reserve price.');
    if (!Number.isFinite(step)) errors.push('Enter a valid bid step.');
    const buyNowRaw = String(d['buy-now'] || '').trim();
    const buyNowPence = buyNowRaw === '' ? null : toPence(buyNowRaw);
    if (buyNowRaw !== '' && !Number.isFinite(buyNowPence)) errors.push('Enter the Buy It Now price in pounds, or leave it empty.');
    else if (buyNowPence != null && Number.isFinite(reserve) && buyNowPence < reserve) errors.push('Buy It Now price must be at or above the reserve price.');
    if (!d['auction-start'] || !d['auction-end']) errors.push('Choose the auction start and end date and time.');
    const keyFeatures = String(d.features || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 12);
    const councilTaxBand = String(d['council-tax'] || '').trim().toUpperCase();
    const leaseYearsRaw = String(d['lease-years'] || '').trim();
    const leaseYearsRemaining = leaseYearsRaw === '' ? null : Number(leaseYearsRaw);
    if (leaseYearsRemaining != null && (!Number.isInteger(leaseYearsRemaining) || leaseYearsRemaining < 0 || leaseYearsRemaining > 999)) errors.push('Enter the years left on the lease as a whole number (0 to 999), or leave it empty.');
    const groundRentRaw = String(d['ground-rent'] || '').trim();
    const serviceChargeRaw = String(d['service-charge'] || '').trim();
    const groundRentPence = groundRentRaw === '' ? null : toPence(groundRentRaw);
    const serviceChargePence = serviceChargeRaw === '' ? null : toPence(serviceChargeRaw);
    if (groundRentRaw !== '' && !Number.isFinite(groundRentPence)) errors.push('Enter the ground rent in pounds, or leave it empty.');
    if (serviceChargeRaw !== '' && !Number.isFinite(serviceChargePence)) errors.push('Enter the service charge in pounds, or leave it empty.');
    if (errors.length) { show(msg, false, errors.join(' ')); return; }

    const linkedImages = String(d['image-urls'] || '').split(/\s+/).map(s => s.trim()).filter(Boolean);
    const imageUrls = uploadedPhotos.map(p => p.url).concat(linkedImages).slice(0, 10);
    const packDocuments = uploadedDocs.slice(0, 10).map(doc => ({ name: doc.name, url: doc.url }));
    const payload = {
      title: String(d.title).trim(),
      description: String(d.description).trim(),
      addressLine1: String(d.address).trim(),
      addressLine2: '',
      town: String(d.town).trim(),
      postcode: String(d.postcode).trim().toUpperCase(),
      propertyType: d.ptype,
      bedrooms: Number(d.beds) || 0,
      tenure: d.tenure,
      epcRating: d.epc || '',
      keyFeatures,
      councilTaxBand,
      leaseYearsRemaining,
      groundRentPence,
      serviceChargePence,
      guidePricePence: guide,
      estimatedRentPence,
      buyNowPence,
      startingBidPence: starting,
      reservePricePence: reserve,
      bidStepPence: step,
      auctionStartAt: new Date(d['auction-start']).toISOString(),
      auctionEndAt: new Date(d['auction-end']).toISOString(),
      imageUrls,
      packDocuments,
      useSampleImage: imageUrls.length === 0,
    };

    // Block a second submit while the first request is still running.
    if (form.dataset.busy === '1') return;
    form.dataset.busy = '1';
    const sellBtn = form.querySelector('button[type="submit"]');
    if (sellBtn) sellBtn.disabled = true;
    try {
      const saved = editId
        ? await api('/seller/listings/' + encodeURIComponent(editId), { method: 'PUT', body: payload })
        : await api('/seller/listings', { method: 'POST', body: payload });
      try {
        await api('/seller/listings/' + encodeURIComponent(saved.id) + '/submit', { method: 'POST' });
        show(msg, true, 'Listing submitted for review. Staff will check it and approve it for auction.');
        if (done) {
          done.hidden = false;
          document.getElementById('done-title').textContent = saved.title;
          document.getElementById('done-text').textContent = 'Guide price ' + money(saved.guidePricePence) + ' · auction starts ' + dateTimeLabel(saved.auctionStartAt) + '. Track it in your account.';
        }
        if (!editId) {
          form.reset();
          uploadedPhotos = [];
          uploadedDocs = [];
          drawUploads();
        }
      } catch (subErr) {
        show(msg, false, 'Saved as a draft, but not submitted: ' + subErr.message + ' Open your account page to submit it after you fix the details.');
      }
    } catch (err) {
      if (err.status === 401) show(msg, false, 'Log in as a seller to submit your property.');
      else if (err.status === 403) show(msg, false, 'You need a seller or agency account to list a property. Register one on the account or agency page.');
      else show(msg, false, err.message);
    } finally {
      form.dataset.busy = '';
      if (sellBtn) sellBtn.disabled = false;
    }
  });
}

/* ------------------------------- Staff panel ------------------------------- */

const ADMIN_TABS = [
  ['PENDING_REVIEW', 'Pending review'],
  ['PUBLISHED', 'Published'],
  ['REJECTED', 'Rejected'],
  ['DRAFT', 'Drafts'],
];

async function initAdmin(user) {
  const box = document.getElementById('admin');
  if (!box) return;
  if (!user) {
    box.innerHTML = '<p class="body-text">Log in with a staff account first. <a class="link-gold" href="account.html">Go to log in</a>.</p>';
    return;
  }
  if (user.role !== 'ADMIN') {
    box.innerHTML = '<p class="body-text">This page is for staff only. You are logged in as ' + esc(user.email) + ' (role: ' + esc(String(user.role).toLowerCase()) + ').</p>';
    return;
  }

  let tab = 'PENDING_REVIEW';
  box.innerHTML = `
    <div class="fee-switch" id="admin-tabs">${ADMIN_TABS.map(([k, label]) => `<button type="button" data-tab="${k}">${label}</button>`).join('')}</div>
    <p class="msg" id="admin-msg" role="alert"></p>
    <div id="admin-lots"><p class="note">Loading listings…</p></div>
    <div class="panel admin-gap"><h3>Viewings, valuations and messages</h3><div id="admin-enquiries"><p class="note">Loading…</p></div></div>
    <div class="panel admin-gap"><h3>Email outbox (demo)</h3><p class="note">Password resets, outbid alerts, wins and receipts. No real email is sent unless an email provider key is set; without a key, the message is saved here.</p><div id="admin-emails"><p class="note">Loading…</p></div></div>
    <div class="panel admin-gap"><h3>Recent audit log</h3><div id="admin-audit"><p class="note">Loading…</p></div></div>`;

  const msg = document.getElementById('admin-msg');
  const lotsBox = document.getElementById('admin-lots');
  const enquiriesBox = document.getElementById('admin-enquiries');
  const auditBox = document.getElementById('admin-audit');
  const emailsBox = document.getElementById('admin-emails');
  const ENQ_LABEL = { VIEWING: 'Viewing', VALUATION: 'Valuation', CONTACT: 'Message' };

  function drawTabs() {
    box.querySelectorAll('#admin-tabs [data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  }

  async function drawLots() {
    drawTabs();
    lotsBox.innerHTML = '<p class="note">Loading listings…</p>';
    let items;
    try {
      items = await api('/admin/listings?status=' + encodeURIComponent(tab));
    } catch (err) {
      lotsBox.innerHTML = '<p class="msg error">' + esc(err.message) + '</p>';
      return;
    }
    if (!items.length) {
      lotsBox.innerHTML = '<p class="body-text">No ' + esc(tab.toLowerCase().replace('_', ' ')) + ' listings.</p>';
      return;
    }
    lotsBox.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr>
      <th>Lot</th><th>Seller</th><th>Guide / Private reserve</th><th>Auction window</th><th>Status</th><th>Action</th>
    </tr></thead><tbody>${items.map(l => {
      const actions = [];
      if (l.status === 'PENDING_REVIEW') {
        actions.push(`<button type="button" class="btn btn-ink btn-sm" data-approve="${esc(l.id)}">Approve</button>`);
        actions.push(`<button type="button" class="btn btn-ghost btn-sm" data-reject="${esc(l.id)}">Reject</button>`);
      }
      const a = l.auction;
      const aState = a ? (a.status === 'LIVE' ? 'Live · ends ' + dateTimeLabel(a.endAt) : a.status === 'SCHEDULED' ? 'Scheduled · starts ' + dateTimeLabel(a.startAt) : a.status === 'ENDED_SOLD' ? 'Ended sold' : 'Ended unsold') : '—';
      const bidCount = l.bids ? l.bids.length : 0;
      const high = a && a.currentBidPence != null
        ? '<br><span class="note">Highest bid ' + money(a.currentBidPence) + ' · ' + bidCount + ' bid' + (bidCount === 1 ? '' : 's') + ' · ' + (a.reserveMet ? 'reserve met' : 'reserve not met') + '</span>'
        : '';
      return `<tr>
        <td><b>${l.lotNumber ? `<a class="link-gold" href="property.html?lot=${encodeURIComponent(l.id)}">${esc(l.title)}</a>` : esc(l.title)}</b><br><span class="note">${esc(l.addressLine1)}, ${esc(l.town)}, ${esc(l.postcode)}${l.lotNumber ? ' · Lot ' + l.lotNumber : ''}</span></td>
        <td>${esc(l.sellerName)}<br><span class="note">${esc(l.sellerEmail)}</span></td>
        <td>${money(l.guidePricePence)} / ${money(l.reservePricePence)}<br><span class="note">Start ${money(l.startingBidPence)} · step ${money(l.bidStepPence)}</span></td>
        <td>${dateTimeLabel(l.auctionStartAt)}<br><span class="note">to ${dateTimeLabel(l.auctionEndAt)}</span></td>
        <td><span class="pill ${a && a.status === 'LIVE' ? 'ok' : l.status === 'REJECTED' ? 'bad' : ''}">${esc(l.status)}</span><br><span class="note">${esc(aState)}</span>${high}
          ${l.rejectionReason ? '<br><span class="note">Reason: ' + esc(l.rejectionReason) + '</span>' : ''}</td>
        <td>${actions.join(' ') || '—'}</td>
      </tr>`;
    }).join('')}</tbody></table></div>`;

    lotsBox.querySelectorAll('[data-approve]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        const res = await api('/admin/listings/' + encodeURIComponent(b.dataset.approve) + '/approve', { method: 'POST' });
        show(msg, true, 'Approved: ' + res.title + (res.lotNumber ? ' (Lot ' + res.lotNumber + ')' : '') + '.');
      } catch (err) {
        show(msg, false, err.message);
      }
      await drawLots();
    }));

    lotsBox.querySelectorAll('[data-reject]').forEach(b => b.addEventListener('click', async () => {
      const reason = window.prompt('Reason for rejection (the seller sees this):', 'Please add a clearer description.');
      if (reason === null) return;
      b.disabled = true;
      try {
        await api('/admin/listings/' + encodeURIComponent(b.dataset.reject) + '/reject', { method: 'POST', body: { reason } });
        show(msg, true, 'Listing rejected. The seller can see the reason and send it again.');
      } catch (err) {
        show(msg, false, err.message);
      }
      await drawLots();
    }));
  }

  async function drawAudit() {
    let data;
    try {
      data = await api('/admin/audit');
    } catch (err) {
      auditBox.innerHTML = '<p class="msg error">' + esc(err.message) + '</p>';
      return;
    }
    const rows = (data.items || []).slice(0, 25);
    if (!rows.length) { auditBox.innerHTML = '<p class="note">No audit entries yet.</p>'; return; }
    auditBox.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th></tr></thead><tbody>${rows.map(r => `<tr>
      <td>${dateTimeLabel(r.createdAt)}</td>
      <td>${esc(r.actorEmail || 'system')}</td>
      <td><b>${esc(r.action)}</b></td>
      <td>${esc(r.entityType)} <span class="note">${esc(String(r.entityId).slice(0, 12))}…</span></td>
    </tr>`).join('')}</tbody></table></div>`;
  }

  async function drawEnquiries() {
    let items;
    try {
      items = await api('/admin/enquiries');
    } catch (err) {
      enquiriesBox.innerHTML = '<p class="msg error">' + esc(err.message) + '</p>';
      return;
    }
    if (!items.length) { enquiriesBox.innerHTML = '<p class="note">No enquiries yet.</p>'; return; }
    enquiriesBox.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Type</th><th>From</th><th>Lot</th><th>Message</th><th>Status</th><th></th></tr></thead><tbody>${items.map(e => `<tr>
        <td><span class="pill">${esc(ENQ_LABEL[e.type] || e.type)}</span></td>
        <td><b>${esc(e.name)}</b><br><span class="note">${esc(e.email)}${e.phone ? ' · ' + esc(e.phone) : ''}</span></td>
        <td>${e.listingTitle ? esc(e.listingTitle) + (e.listingId ? '<br><a class="link-gold" href="property.html?lot=' + encodeURIComponent(e.listingId) + '">View lot</a>' : '') : '—'}</td>
        <td>${e.preferredDate ? '<span class="note">Preferred date: ' + dateLong(e.preferredDate) + '</span><br>' : ''}${esc(e.message)}<br><span class="note">${dateTimeLabel(e.createdAt)}</span></td>
        <td><span class="pill ${e.status === 'HANDLED' ? 'ok' : ''}">${e.status === 'HANDLED' ? 'Handled' : 'New'}</span></td>
        <td><button type="button" class="btn btn-ghost btn-sm" data-enq="${esc(e.id)}" data-handled="${e.status === 'HANDLED' ? '1' : '0'}">${e.status === 'HANDLED' ? 'Reopen' : 'Mark handled'}</button></td>
      </tr>`).join('')}</tbody></table></div>`;
    enquiriesBox.querySelectorAll('[data-enq]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        await api('/admin/enquiries/' + encodeURIComponent(b.dataset.enq) + '/handle', { method: 'POST', body: { handled: b.dataset.handled !== '1' } });
        show(msg, true, b.dataset.handled === '1' ? 'Enquiry reopened.' : 'Enquiry marked as handled.');
      } catch (err) { show(msg, false, err.message); }
      await drawEnquiries();
    }));
  }

  async function drawEmails() {
    let items;
    try {
      items = await api('/admin/emails');
    } catch (err) {
      emailsBox.innerHTML = '<p class="msg error">' + esc(err.message) + '</p>';
      return;
    }
    if (!items.length) { emailsBox.innerHTML = '<p class="note">No emails yet.</p>'; return; }
    emailsBox.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Time</th><th>To</th><th>Subject and message</th></tr></thead><tbody>${items.slice(0, 20).map(em => `<tr>
      <td>${dateTimeLabel(em.createdAt)}</td>
      <td>${esc(em.toEmail)}</td>
      <td><b>${esc(em.subject)}</b><br><span class="note">${esc(em.kind)}</span><details><summary class="link-gold">Read message</summary><pre class="email-body">${esc(em.body)}</pre></details></td>
    </tr>`).join('')}</tbody></table></div>`;
  }

  box.querySelectorAll('#admin-tabs [data-tab]').forEach(b => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    drawTabs();
    drawLots();
  }));

  await Promise.all([drawLots(), drawEnquiries(), drawEmails(), drawAudit()]);
}

/* ------------------------- Shared extras (full-site pass) ------------------ */

function dateLong(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

function timeOnly(iso) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function initials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

// Only allow a same-site page (with query or hash) as the post-login return address.
function safeNext() {
  const raw = new URLSearchParams(location.search).get('next') || '';
  if (!raw || raw.includes('//') || raw.includes(':') || raw.startsWith('/')) return '';
  return /^[a-z0-9-]+\.html(\?[^#]*)?(#.*)?$/i.test(raw) ? raw : '';
}

// Stamp duty land tax (England and Northern Ireland, rates from 1 April 2025). Same rule as the API.
function stampDuty(pricePence, buyer) {
  const price = Math.round(Number(pricePence) || 0);
  if (price <= 0) return 0;
  const bands = [[12500000, 0], [25000000, 0.02], [92500000, 0.05], [150000000, 0.1], [Infinity, 0.12]];
  function bandTax(surcharge) {
    let tax = 0;
    let lower = 0;
    for (const [upper, rate] of bands) {
      const slice = Math.min(price, upper) - lower;
      if (slice > 0) tax += slice * (rate + surcharge);
      lower = upper;
      if (price <= upper) break;
    }
    return Math.round(tax);
  }
  if (buyer === 'SECOND_HOME') return price < 4000000 ? bandTax(0) : bandTax(0.05);
  if (buyer === 'FIRST_TIME') {
    if (price > 50000000) return bandTax(0);
    if (price <= 30000000) return 0;
    return Math.round((price - 30000000) * 0.05);
  }
  return bandTax(0);
}

function icsFor(lot) {
  const dt = (iso) =>
    new Date(iso)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');
  const url = location.origin + '/property.html?lot=' + encodeURIComponent(lot.id);
  const summary = ('Gavel & Key auction: Lot ' + lot.lot + ' — ' + lot.name).replace(/([,;\\])/g, '\\$1');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gavel and Key//Demo Auction//EN',
    'BEGIN:VEVENT',
    'UID:lot-' + lot.id + '@gavel-key.example',
    'DTSTAMP:' + dt(new Date().toISOString()),
    'DTSTART:' + dt(lot.startAt),
    'DTEND:' + dt(lot.endAt),
    'SUMMARY:' + summary,
    'DESCRIPTION:Demo auction lot. Guide price ' + money(lot.price) + '. ' + url,
    'URL:' + url,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

function downloadIcs(lot) {
  const blob = new Blob([icsFor(lot)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'gavel-key-lot-' + lot.lot + '.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function sdltFormHTML(id, pricePence) {
  const pounds = Math.max(0, Math.round((Number(pricePence) || 0) / 100));
  return `<form class="calc" id="${id}" data-sdlt-form data-with-fee="true" novalidate>
    <div class="calc-grid">
      <div class="field"><label for="${id}-price">Winning bid (£)</label><input id="${id}-price" name="sdlt-price" type="number" min="1" step="1000" inputmode="numeric" value="${pounds}"></div>
      <div class="field"><label for="${id}-buyer">Buyer type</label><select id="${id}-buyer" name="sdlt-buyer">
        <option value="STANDARD">Moving home or only home</option>
        <option value="FIRST_TIME">First-time buyer</option>
        <option value="SECOND_HOME">Additional home (+5%)</option>
      </select></div>
    </div>
    <div data-sdlt-out aria-live="polite"></div>
    <p class="note">Estimate only. England and Northern Ireland rates from 1 April 2025. Not for Scotland or Wales. It excludes the 2% non-UK resident surcharge. The reservation fee is an example, not a final business fee. Your solicitor confirms the final bill.</p>
  </form>`;
}

function wireSdlt(form) {
  if (!form || form.dataset.wired) return;
  const priceEl = form.querySelector('[name="sdlt-price"]');
  const buyerEl = form.querySelector('[name="sdlt-buyer"]');
  const out = form.querySelector('[data-sdlt-out]');
  if (!priceEl || !buyerEl || !out) return;
  form.dataset.wired = '1';
  const withFee = form.hasAttribute('data-with-fee');
  function draw() {
    const p = toPence(priceEl.value);
    if (!Number.isFinite(p)) {
      out.innerHTML = '<p class="msg error">Enter a price in pounds above £0.</p>';
      return;
    }
    const buyer = buyerEl.value;
    const duty = stampDuty(p, buyer);
    const fee = withFee ? reservationFee(p) : 0;
    const buyerLabel =
      buyer === 'FIRST_TIME' ? 'first-time buyer rate' : buyer === 'SECOND_HOME' ? 'additional home rate, +5%' : 'standard rate';
    const rows = [`<li><span>Winning bid</span><b>${money(p)}</b></li>`];
    if (withFee) rows.push(`<li><span>Buyer reservation fee (4.8% inc VAT, minimum £6,000) — example</span><b>${money(fee)}</b></li>`);
    rows.push(`<li><span>Stamp duty (${buyerLabel})</span><b>${money(duty)}</b></li>`);
    rows.push(`<li class="total"><span>Total if you win</span><b>${money(p + fee + duty)}</b></li>`);
    out.innerHTML = `<h3>If you win at ${money(p)}</h3><ul class="rows">${rows.join('')}</ul>`;
  }
  priceEl.addEventListener('input', draw);
  buyerEl.addEventListener('change', draw);
  form.addEventListener('submit', (e) => e.preventDefault());
  draw();
}

function wireEnquiryForm(form, user) {
  if (!form || form.dataset.wired) return;
  form.dataset.wired = '1';
  const type = form.dataset.type || 'CONTACT';
  const listingId = form.dataset.listingId || '';
  const msg = form.querySelector('.msg');
  const nameEl = form.querySelector('[name="name"]');
  const emailEl = form.querySelector('[name="email"]');
  if (user) {
    if (nameEl && !nameEl.value) nameEl.value = user.fullName || '';
    if (emailEl && !emailEl.value) emailEl.value = user.email || '';
  }
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (String(d.name || '').trim().length < 2) {
      show(msg, false, 'Enter your name.');
      return;
    }
    if (!isEmail(d.email)) {
      show(msg, false, 'Enter a valid email address.');
      return;
    }
    if (String(d.message || '').trim().length < 5) {
      show(msg, false, 'Add a short message (at least 5 characters).');
      return;
    }
    const body = {
      type,
      name: String(d.name).trim(),
      email: String(d.email).trim(),
      phone: String(d.phone || '').trim(),
      message: String(d.message).trim(),
    };
    if (listingId) body.listingId = listingId;
    if (d.preferredDate) body.preferredDate = d.preferredDate;
    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      await api('/enquiries', { method: 'POST', body });
      const text =
        type === 'VALUATION'
          ? 'Thank you. Your valuation request is saved. This demo does not send emails; staff see it in the staff panel.'
          : type === 'VIEWING'
            ? 'Thank you. Your viewing request is saved. This demo does not send emails; staff see it in the staff panel.'
            : 'Thank you. Your message is saved. This demo does not send emails; staff see it in the staff panel.';
      show(msg, true, text);
      form.reset();
      if (user) {
        if (nameEl) nameEl.value = user.fullName || '';
        if (emailEl) emailEl.value = user.email || '';
      }
    } catch (err) {
      show(msg, false, err.message);
    }
    if (btn) btn.disabled = false;
  });
}

async function initCalendar() {
  const liveBox = document.getElementById('cal-live');
  const upBox = document.getElementById('cal-upcoming');
  if (!liveBox || !upBox) return;
  let liveData, upData;
  try {
    [liveData, upData] = await Promise.all([
      api('/listings?status=live&pageSize=48&sort=ending'),
      api('/listings?status=upcoming&pageSize=48&sort=ending'),
    ]);
  } catch (err) {
    liveBox.innerHTML = '<p class="body-text">Lots could not load: ' + esc(err.message) + '</p>';
    upBox.innerHTML = '';
    return;
  }
  const allById = new Map();
  function group(data, mode) {
    const lots = (data.items || []).map(lotVM);
    lots.forEach((l) => allById.set(l.id, l));
    if (!lots.length) {
      return '<p class="body-text">' + (mode === 'live' ? 'No live lots right now.' : 'No upcoming lots right now.') + '</p>';
    }
    const groups = new Map();
    for (const l of lots) {
      const iso = mode === 'live' ? l.endAt : l.startAt;
      const key = new Date(iso).toDateString();
      if (!groups.has(key)) groups.set(key, { iso, lots: [] });
      groups.get(key).lots.push(l);
    }
    return [...groups.values()]
      .sort((a, b) => Date.parse(a.iso) - Date.parse(b.iso))
      .map((g) => {
        const rows = g.lots
          .sort((a, b) => Date.parse(mode === 'live' ? a.endAt : a.startAt) - Date.parse(mode === 'live' ? b.endAt : b.startAt))
          .map((l) => {
            const url = 'property.html?lot=' + encodeURIComponent(l.id);
            const priceLabel = mode === 'live' ? (l.current == null ? 'Starting bid' : 'Current bid') : 'Guide price';
            const priceValue = mode === 'live' ? (l.current == null ? l.starting : l.current) : l.price;
            return `<div class="cal-row">
                <span class="cal-time">${timeOnly(mode === 'live' ? l.endAt : l.startAt)}</span>
                <span class="cal-title"><b><a href="${url}">${esc(l.name)}</a></b><span>Lot ${l.lot} · ${esc(l.place)} · ${esc(l.type)} · ${l.beds} bed${l.beds === 1 ? '' : 's'}</span></span>
                <span class="cal-bid"><small>${priceLabel}</small><b>${money(priceValue)}</b></span>
                <span class="cal-actions"><a class="btn btn-ghost btn-sm" href="${url}">View lot</a><button type="button" class="btn btn-ink btn-sm" data-ics="${esc(l.id)}">Add to calendar</button></span>
              </div>`;
          })
          .join('');
        return `<div class="cal-day">
            <div class="cal-day-head"><h3>${mode === 'live' ? 'Closing ' : 'Opening '}${dateLong(g.iso)}</h3><span class="note">${g.lots.length} lot${g.lots.length === 1 ? '' : 's'}</span></div>
            ${rows}
          </div>`;
      })
      .join('');
  }
  liveBox.innerHTML = group(liveData, 'live');
  upBox.innerHTML = group(upData, 'upcoming');
  document.querySelectorAll('#calendar [data-ics]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const l = allById.get(btn.dataset.ics);
      if (l) downloadIcs(l);
    }),
  );
}

/* ------------------------------- Market page ------------------------------- */

function initMortgageCalc() {
  const form = document.getElementById('mortgage-form');
  if (!form) return;
  const priceEl = form.querySelector('#mc-price');
  const depEl = form.querySelector('#mc-deposit');
  const rateEl = form.querySelector('#mc-rate');
  const termEl = form.querySelector('#mc-term');
  const out = document.getElementById('mc-result');
  if (!priceEl || !depEl || !rateEl || !termEl || !out) return;
  function draw() {
    const price = toPence(priceEl.value);
    const dep = Number(depEl.value);
    const rate = Number(rateEl.value);
    const term = Number(termEl.value);
    if (
      !Number.isFinite(price) || !Number.isFinite(dep) || dep < 0 || dep > 95 ||
      !Number.isFinite(rate) || rate <= 0 || rate > 25 || !Number.isFinite(term) || term < 1 || term > 40
    ) {
      out.innerHTML = '<p class="msg error">Enter a price, a deposit of 0–95%, a rate of 0–25% and a term of 1–40 years.</p>';
      return;
    }
    const loan = Math.round((price * (100 - dep)) / 100);
    const monthly = monthlyMortgagePence(loan, rate, term);
    out.innerHTML = `<h3>Estimated monthly payment</h3>
      <ul class="rows">
        <li><span>Property price</span><b>${money(price)}</b></li>
        <li><span>Deposit (${dep}%)</span><b>${money(price - loan)}</b></li>
        <li><span>Loan</span><b>${money(loan)}</b></li>
        <li><span>Interest rate</span><b>${rate}% a year</b></li>
        <li><span>Term</span><b>${term} years</b></li>
        <li class="total"><span>Monthly repayment</span><b>${money(monthly)}</b></li>
        <li><span>Total paid over the term</span><b>${money(monthly * Math.round(term * 12))}</b></li>
      </ul>
      <p class="note">Illustration only. It shows interest and capital on a repayment mortgage. It excludes fees, insurance, service charge, ground rent and any repair costs. Your lender confirms the real figure.</p>`;
  }
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', draw);
  draw();
}

/* -------------------------------- Agency page ------------------------------ */

function initAgency(user) {
  const note = document.getElementById('agency-note');
  if (note) {
    if (user) {
      note.hidden = false;
      note.innerHTML = user.role === 'AGENCY'
        ? `You are logged in as an agency account${user.agencyName ? ' (' + esc(user.agencyName) + ')' : ''}. <a class="link-gold" href="account.html#dashboard">Open your agency dashboard →</a>`
        : `You are logged in as a ${esc(String(user.role).toLowerCase())} account. Log out first to use an agency account.`;
    } else {
      note.hidden = true;
    }
  }

  const login = document.getElementById('agency-login-form');
  const loginMsg = document.getElementById('agency-login-msg');
  if (login) {
    login.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(login));
      if (!isEmail(d.email) || !d.password) {
        show(loginMsg, false, 'Enter a valid email and your password.');
        return;
      }
      try {
        const res = await api('/auth/login', { method: 'POST', body: { email: d.email.trim(), password: d.password } });
        drawAuth(res.user);
        login.reset();
        location.href = 'account.html#dashboard';
      } catch (err) {
        show(loginMsg, false, err.message);
      }
    });
  }

  const register = document.getElementById('agency-register-form');
  const registerMsg = document.getElementById('agency-register-msg');
  wirePasswordRules(document.getElementById('agency-password'), document.getElementById('agency-pw-rules'));
  if (register) {
    register.addEventListener('submit', async (e) => {
      e.preventDefault();
      // Block a second submit while the first request is still running.
      if (register.dataset.busy === '1') return;
      register.dataset.busy = '1';
      const agBtn = register.querySelector('button[type="submit"]');
      if (agBtn) agBtn.disabled = true;
      try {
      const d = Object.fromEntries(new FormData(register));
      const errors = [];
      if (String(d.agencyName || '').trim().length < 2) errors.push('Enter your agency name.');
      if (String(d.name || '').trim().length < 2) errors.push('Enter the contact name.');
      if (!isEmail(d.email)) errors.push('Enter a valid work email address.');
      const pwProblems = passwordProblems(d.password);
      if (pwProblems.length) errors.push('Password must have: ' + pwProblems.join(', ').toLowerCase() + '.');
      if (d.password !== d.confirm) errors.push('The two passwords do not match.');
      if (!d.terms) errors.push('Tick the box to accept the terms.');
      if (errors.length) { show(registerMsg, false, errors.join(' ')); return; }
      try {
        const res = await api('/auth/register', {
          method: 'POST',
          body: {
            fullName: String(d.name).trim(),
            email: String(d.email).trim(),
            password: d.password,
            role: 'AGENCY',
            agencyName: String(d.agencyName).trim(),
          },
        });
        drawAuth(res.user);
        register.reset();
        location.href = 'account.html#dashboard';
      } catch (err) {
        show(registerMsg, false, err.message);
      }
      } finally {
        register.dataset.busy = '';
        if (agBtn) agBtn.disabled = false;
      }
    });
  }
}

/* ---------------------------------- Init ---------------------------------- */

async function init() {
  layout();
  initMenu();
  const user = await currentUser();
  drawAuth(user);

  if (document.getElementById('filters')) await initCatalogue();
  else if (document.getElementById('cards')) await renderHome();
  if (document.getElementById('results')) await initResults();
  if (document.getElementById('lot')) await renderLot();
  if (document.getElementById('calendar')) await initCalendar();
  if (document.getElementById('fee-result')) initFees();
  if (document.getElementById('sell-form')) await initSell(user);
  if (document.getElementById('login-form')) initAccount(user);
  if (document.getElementById('agency-login-form')) initAgency(user);
  if (document.getElementById('mortgage-form')) initMortgageCalc();
  if (document.getElementById('admin')) await initAdmin(user);

  document.querySelectorAll('[data-sdlt-form]').forEach(wireSdlt);
  document.querySelectorAll('form.enquiry-form').forEach(form => wireEnquiryForm(form, user));

  startTimers();
  setInterval(tick, 1000);
}

if (typeof document !== 'undefined') init();
if (typeof module !== 'undefined') module.exports = { reservationFee, money, toPence, shortMoney, timeAgo, isEmail, passwordProblems, monthlyMortgagePence, grossYieldPct, FEE_RATE, FEE_MIN_PENCE, stampDuty };
