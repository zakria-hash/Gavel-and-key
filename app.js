// Shared fee model and bid rule. check.js also loads these in Node.
const FEES = { sellerRate: 0.03, buyerRate: 0.02, admin: 500, step: 2500 };

function money(n) {
  return '£' + Math.round(n).toLocaleString('en-GB');
}

// Short money label for the hero stats: £3.4m, £450k.
function shortMoney(n) {
  if (n >= 1000000) return '£' + (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'm';
  return '£' + Math.round(n / 1000) + 'k';
}

// Short age label for the bid history: "just now", "12m ago", "3h ago", "2d ago".
function timeAgo(iso) {
  const secs = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (secs < 60) return 'just now';
  if (secs < 3600) return Math.floor(secs / 60) + 'm ago';
  if (secs < 86400) return Math.floor(secs / 3600) + 'h ago';
  return Math.floor(secs / 86400) + 'd ago';
}

function rate(x) {
  return +(x * 100).toFixed(2) + '%';
}

function sellerFees(price) {
  const commission = Math.round(price * FEES.sellerRate);
  return { commission, admin: FEES.admin, receive: price - commission - FEES.admin };
}

function buyerFees(price) {
  const premium = Math.round(price * FEES.buyerRate);
  return { premium, total: price + premium };
}

function minBid(lot) {
  return lot.bid + FEES.step;
}

// Returns '' when the bid is fine, or the reason to show the bidder.
function bidError(lot, amount, ended) {
  if (ended) return 'This auction has ended. Bids are closed.';
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter a bid in pounds.';
  if (amount < minBid(lot)) return 'Bid too low. The next bid must be at least ' + money(minBid(lot)) + '.';
  return '';
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function show(el, ok, text) {
  el.className = 'msg ' + (ok ? 'ok' : 'error');
  el.textContent = text;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const NAV = [
  ['index.html', 'Home'],
  ['auctions.html', 'Auctions'],
  ['results.html', 'Results'],
  ['sell.html', 'Sell your property'],
  ['fees.html', 'Fee calculator'],
];

const DOCS = [
  'Title Register',
  'Energy Performance Certificate',
  'Property Information Form',
  'Fixtures and Fittings List',
  'Local Authority Searches',
];

/* Supabase client. Null when the config file still has the placeholder values. */
const sb = (typeof window !== 'undefined' && window.supabase && window.SUPABASE_URL
  && !window.SUPABASE_URL.startsWith('YOUR_'))
  ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY)
  : null;

/* Header and footer: typed once here, inserted into every page. */
function layout() {
  document.body.insertAdjacentHTML('afterbegin', `
    <div class="topbar"><div class="wrap">
      <span>Live online property auctions &nbsp;·&nbsp; Transparent fees, trusted legal packs</span>
      <div class="links">
        <a href="fees.html">Fee calculator</a>
        <a href="sell.html">Sell with us</a>
        <a href="how-it-works.html">How it works</a>
      </div>
    </div></div>
    <header><div class="wrap">
      <a class="brand" href="index.html">
        <span class="brand-mark"><span>G</span></span>
        <span class="brand-name">Gavel &amp; Key<small>Property Auction House</small></span>
      </a>
      <nav>${NAV.map(([href, text]) => `<a href="${href}">${text}</a>`).join('')}</nav>
      <div class="header-cta" id="header-cta">
        <a class="login" href="account.html">Log in</a>
        <a class="btn btn-ink btn-sm" href="account.html#register">Register to bid</a>
      </div>
      <button class="menu-toggle" type="button" aria-label="Menu" aria-expanded="false">☰</button>
    </div>
    <div class="mobile-nav" id="mobile-nav">
      ${NAV.map(([href, text]) => `<a href="${href}">${text}</a>`).join('')}
      <div class="mobile-auth" id="mobile-auth">
        <a href="account.html">Log in</a>
        <a href="account.html#register">Register to bid</a>
      </div>
    </div></header>`);

  document.body.insertAdjacentHTML('beforeend', `
    <footer><div class="wrap">
      <div class="foot-grid">
        <div>
          <span class="brand-name" style="font-family:var(--serif);font-size:24px;font-weight:700">Gavel &amp; Key</span>
          <p>A modern property auction house. Browse lots, bid online and sell with confidence.</p>
        </div>
        <div><h5>Auctions</h5><ul>
          <li><a href="auctions.html">Live auctions</a></li>
          <li><a href="results.html">Past results</a></li>
          <li><a href="how-it-works.html">How it works</a></li>
        </ul></div>
        <div><h5>Sellers</h5><ul>
          <li><a href="sell.html">Sell your property</a></li>
          <li><a href="fees.html">Fee calculator</a></li>
        </ul></div>
        <div><h5>Account</h5><ul>
          <li><a href="account.html">Log in</a></li>
          <li><a href="account.html#register">Register</a></li>
          <li><a href="admin.html">Staff panel</a></li>
        </ul></div>
      </div>
      <div class="foot-bottom">
        <span>© 2026 Gavel &amp; Key Property Auction House.</span>
        <span>Version 2 · real accounts, verification, live bidding, legal packs and staff panel</span>
      </div>
    </div></footer>`);
}

/* Mobile menu: opens on the button, closes on a second tap or an outside click. */
function initMenu() {
  const btn = document.querySelector('.menu-toggle');
  const panel = document.getElementById('mobile-nav');
  const close = () => { panel.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };

  btn.addEventListener('click', e => {
    e.stopPropagation();
    panel.classList.toggle('open');
    btn.setAttribute('aria-expanded', panel.classList.contains('open'));
  });
  document.addEventListener('click', e => {
    if (!panel.contains(e.target)) close();
  });
}

/* Database access: read live properties and their bids, count highest bid in the browser. */
function fallbackLot(l) {
  return { status: 'live', ...l, ends_at: new Date(Date.now() + l.hours * 3600000).toISOString() };
}

async function fetchLots() {
  if (!sb) return LOTS.map(fallbackLot);
  const [{ data: props, error: e1 }, { data: bidRows, error: e2 }] = await Promise.all([
    sb.from('properties').select('*').order('ends_at'),
    sb.from('bids').select('property_id, amount'),
  ]);
  if (e1 || e2) throw e1 || e2;

  return props.map(p => {
    const mine = bidRows.filter(b => b.property_id === p.id);
    const high = Math.max(p.starting_bid, ...mine.map(b => b.amount));
    // Sample lots may have no photo list in the database yet. Use the local sample photos for them.
    // Seller-uploaded lots have their own photos from Storage, so this only fills an empty list.
    const sample = LOTS.find(l => l.name === p.name);
    const photos = (p.photos && p.photos.length) ? p.photos : (sample ? sample.photos : (p.img ? [p.img] : []));
    return { ...p, bid: high, bids: mine.length, photos, nearby: p.nearby || [], ends: dateLabel(p.ends_at) };
  });
}

function dateLabel(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/* Countdown timers: count down to each property's real ends_at timestamp. */
const timers = [];

function startTimers() {
  timers.length = 0;
  document.querySelectorAll('[data-countdown]').forEach(el => {
    const end = el.dataset.ends ? Date.parse(el.dataset.ends)
      : Date.now() + parseFloat(el.dataset.hours) * 3600000;
    timers.push({ el, end });
  });
  tick();
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function tick() {
  const now = Date.now();
  timers.forEach(t => {
    const left = Math.max(0, t.end - now) / 1000;
    const d = Math.floor(left / 86400);
    const h = Math.floor((left % 86400) / 3600);
    const m = Math.floor((left % 3600) / 60);
    const s = Math.floor(left % 60);
    t.el.textContent = left <= 0 ? 'Auction ended'
      : d > 0 ? d + 'd ' + pad(h) + 'h ' + pad(m) + 'm'
      : pad(h) + 'h ' + pad(m) + 'm ' + pad(s) + 's';
  });
}

function hasEnded(el) {
  const t = timers.find(x => x.el === el);
  return !t || t.end <= Date.now();
}

/* Home page: featured lot image and the 6 cards, both built from live properties. */
function cardHTML(lot, first) {
  return `
    <article class="card">
      <div class="card-media">
        <span class="badge${first ? ' gold' : ''}">Live auction</span>
        <span class="chip"><i></i><span data-countdown data-ends="${lot.ends_at}">--</span></span>
        <img src="${lot.img}" alt="${esc(lot.name)}, ${esc(lot.place)}">
      </div>
      <div class="card-body">
        <p class="card-loc">${esc(lot.area)}</p>
        <h3>${esc(lot.name)}</h3>
        <div class="card-meta"><span>${lot.beds} beds</span><span>${lot.baths} baths</span><span>${lot.sqft.toLocaleString('en-GB')} sq ft</span></div>
        <div class="card-foot">
          <div><small>Guide price</small><b>${money(lot.price)}</b></div>
          <div class="ends">Lot ${lot.id} · ${lot.ends}</div>
        </div>
        <a class="view" href="property.html?lot=${lot.id}">View lot &amp; legal pack <span>→</span></a>
      </div>
    </article>`;
}

function renderHome(all) {
  const cards = document.getElementById('cards');
  if (!cards) return;

  // The home page shows live auctions only.
  const lots = all.filter(l => l.status === 'live');

  // Hero stats come from the same live lots as the cards under them.
  const statLots = document.getElementById('stat-lots');
  const statTotal = document.getElementById('stat-total');
  if (statLots) statLots.textContent = lots.length;
  if (statTotal) statTotal.textContent = shortMoney(lots.reduce((sum, l) => sum + Number(l.price || 0), 0));

  if (!lots.length) {
    cards.innerHTML = '<p class="body-text">No live auctions right now. Check back soon.</p>';
    return;
  }

  cards.innerHTML = lots.map((lot, i) => cardHTML(lot, i === 0)).join('');

  const lot = lots[0];
  // The featured photo is a link to the flagship lot page. The timer sits below the link.
  document.getElementById('featured').innerHTML = `
    <a class="photo" href="property.html?lot=${lot.id}" aria-label="View ${esc(lot.name)}">
      <span class="lot-tag"><span class="live-dot"></span>Lot ${lot.id} · Live now</span>
      <img src="${lot.img}" alt="${esc(lot.name)}, ${esc(lot.place)}">
      <div class="hero-caption">
        <div><p>${esc(lot.place)}</p><h3>${esc(lot.name)}</h3></div>
        <div class="price"><small>Guide price</small><b>${money(lot.price)}</b></div>
      </div>
    </a>
    <div class="hero-timer"><div>
      <small>Bidding closes in</small>
      <div class="time" data-countdown data-ends="${lot.ends_at}">00d 00h 00m</div>
    </div></div>`;
}

/* Property page: lot details and bids. Bids are saved in the Supabase `bids` table. */
async function renderLot(lots) {
  const page = document.getElementById('lot');
  const id = Number(new URLSearchParams(location.search).get('lot'));
  const lot = lots.find(l => Number(l.id) === id);

  if (!lot) {
    page.innerHTML = '<div class="wrap empty"><p class="body-text">Lot not found.</p><a class="btn btn-gold" href="index.html#auctions">Back to live auctions</a></div>';
    return;
  }
  document.title = lot.name + ' — Gavel & Key';
  const nearby = lot.nearby || [];
  const live = lot.status === 'live';
  // Gallery: the first photo is the big image; the rest become clickable thumbnails.
  const photos = (lot.photos && lot.photos.length) ? lot.photos : [lot.img];

  // Legal pack PDFs uploaded by the seller. Readable only by logged-in users.
  let legalDocs = [];
  if (sb) {
    const { data, error } = await sb.from('legal_docs').select('id, name, path').eq('property_id', lot.id).order('id');
    if (error) console.warn('Legal documents not loaded:', error.message);
    legalDocs = data || [];
  }
  const docsHTML = legalDocs.length
    ? legalDocs.map(d => `<li><button type="button" class="doc-open" data-path="${esc(d.path)}">${esc(d.name)}</button><span class="tag">PDF</span></li>`).join('')
    : DOCS.map(d => `<li><a href="#" onclick="return false">${d}</a><span class="tag">Sample</span></li>`).join('');
  const docsNote = legalDocs.length
    ? 'Uploaded by the seller. Log in to download the PDF files.'
    : 'Sample list only. The seller has not uploaded the legal pack yet.';

  page.innerHTML = `
  <section class="page-head"><div class="wrap">
    <a class="back" href="index.html#auctions">← All live auctions</a>
    <div><span class="eyebrow">Lot ${lot.id} · ${live ? 'Live auction' : 'Not open for bids yet'}</span></div>
    <h1>${esc(lot.name)}</h1>
    <p>${esc(lot.place)}</p>
  </div></section>

  <section><div class="wrap">
    <div class="detail">
      <div>
        <div class="detail-photo"><img id="main-photo" src="${photos[0]}" alt="${esc(lot.name)}, ${esc(lot.place)}"></div>
        ${photos.length > 1 ? `<div class="thumbs">${photos.map((src, i) => `<button type="button" class="thumb${i === 0 ? ' active' : ''}" data-src="${src}"><img src="${src}" alt="${esc(lot.name)} photo ${i + 1}"></button>`).join('')}</div>` : ''}
        <div class="facts">
          <span><b>${lot.beds}</b> beds</span><span><b>${lot.baths}</b> baths</span>${lot.sqft ? `<span><b>${lot.sqft.toLocaleString('en-GB')}</b> sq ft</span>` : ''}
          <span><b>${esc(lot.property_type || 'House')}</b></span><span><b>${esc(lot.tenure || 'Freehold')}</b></span><span><b>EPC ${esc(lot.epc || 'C')}</b></span>
        </div>
        <h2 class="sub">Description</h2>
        <p class="body-text">${esc(lot.description)}</p>
        <h2 class="sub">Legal documents</h2>
        <ul class="docs">
          ${docsHTML}
        </ul>
        <p class="note">${docsNote}</p>
        <h2 class="sub">Bid history</h2>
        <ul class="docs bid-history" id="bid-history"><li>Loading bids…</li></ul>
        <h2 class="sub">Nearby facilities</h2>
        <ul class="docs">
          ${nearby.length ? nearby.map(n => `<li>${esc(n)}</li>`).join('') : '<li>No nearby facilities listed.</li>'}
        </ul>
      </div>

      <aside class="bid-box">
        <span class="eyebrow">Guide price ${money(lot.price)}</span>
        <div class="bid-now">
          <small>Current bid</small>
          <div class="price-big" id="current-bid">${money(lot.bid)}</div>
          <p class="bid-meta"><span id="bid-count">${lot.bids}</span> bids · bidding closes in</p>
          <div class="time" id="lot-timer" data-countdown data-ends="${lot.ends_at}">--</div>
        </div>
        ${live ? `<form id="bid-form" novalidate>
          <div class="field">
            <label for="amount">Your bid (£)</label>
            <input id="amount" type="number" min="0" step="1" inputmode="numeric" placeholder="At least ${money(minBid(lot))}">
          </div>
          <div class="field">
            <label for="max-amount">Max bid (£, optional)</label>
            <input id="max-amount" type="number" min="0" step="1" inputmode="numeric" placeholder="Leave empty to bid once only">
            <span class="note">We bid for you up to this amount, one step at a time.</span>
          </div>
          <button class="btn btn-gold btn-block" type="submit">Place bid</button>
          <p class="msg" id="bid-msg" role="alert"></p>
        </form>
        <p class="hint" id="verify-note"></p>
        <p class="hint" id="max-note"></p>
        <p class="hint" id="min-note">Next bid must be at least ${money(minBid(lot))}.</p>
        <div class="fee-note" id="buyer-fees" hidden></div>` : '<p class="hint">This listing is not open for bids.</p>'}
        <div class="lot-stats">
          <span><b id="view-count">${lot.views || 0}</b> views</span>
          <button type="button" class="like-btn" id="like-btn">♥ Save this lot · <span id="like-count">–</span></button>
        </div>
        <p class="hint" id="like-msg" role="alert"></p>
      </aside>
    </div>
  </div></section>`;

  // Click a thumbnail to show that photo in the big frame.
  const mainPhoto = document.getElementById('main-photo');
  document.querySelectorAll('.thumb').forEach(btn => btn.addEventListener('click', () => {
    mainPhoto.src = btn.dataset.src;
    document.querySelectorAll('.thumb').forEach(b => b.classList.toggle('active', b === btn));
  }));

  // Legal pack buttons: make a short-lived private link for logged-in users only.
  document.querySelectorAll('.doc-open').forEach(btn => btn.addEventListener('click', async () => {
    const user = await currentUser();
    if (!sb || !user) { alert('Log in to download the legal pack.'); return; }
    const { data, error } = await sb.storage.from('legal-packs').createSignedUrl(btn.dataset.path, 600);
    if (error) { alert('Could not open the document: ' + error.message); return; }
    window.open(data.signedUrl, '_blank');
  }));

  // Bid history: newest bids first, with bidder names hidden as Bidder 1, Bidder 2...
  async function loadHistory() {
    const box = document.getElementById('bid-history');
    if (!box || !sb) return;
    const { data: rows, error } = await sb.from('bids').select('bidder_id, amount, created_at')
      .eq('property_id', lot.id).order('id', { ascending: false });
    if (error) { box.innerHTML = '<li>Bid history could not load: ' + esc(error.message) + '</li>'; return; }
    if (!rows.length) { box.innerHTML = '<li>No bids yet. Be the first to bid.</li>'; return; }
    // Number the bidders by the order of their first bid, so the names stay hidden.
    const firstSeen = [...new Set(rows.slice().reverse().map(r => r.bidder_id))];
    box.innerHTML = rows.slice(0, 8).map(b => `<li><b>Bidder ${firstSeen.indexOf(b.bidder_id) + 1}</b> · ${money(b.amount)} · <span class="note">${timeAgo(b.created_at)}</span></li>`).join('');
  }
  await loadHistory();

  // Views and likes work on every lot page, live or not.
  initLotStats(lot);
  if (!live) return;

  // Show the bidder-check status next to the bid form, so the user knows why a bid may fail.
  currentUser().then(async user => {
    const note = document.getElementById('verify-note');
    if (!user || !note) return;
    const v = await getVerification(user);
    if (!v) note.innerHTML = 'Identity check not started. <a href="account.html">Verify on your account page</a> before you bid.';
    else if (v.status === 'pending') note.textContent = 'Identity check pending. You can bid after staff approve it.';
    else if (v.status === 'rejected') note.textContent = 'Identity check rejected: ' + (v.note || 'send it again from your account page.');
    else note.textContent = 'Identity check approved. You can bid.';

    // Show the user's saved max bid for this lot, if they set one.
    const { data: auto } = await sb.from('auto_bids').select('max_amount')
      .eq('property_id', lot.id).eq('bidder_id', user.id).maybeSingle();
    const maxNote = document.getElementById('max-note');
    if (auto && maxNote) maxNote.textContent = 'Your max bid is ' + money(auto.max_amount) + '. We bid for you up to that amount.';
  });

  const state = { bid: lot.bid, bids: lot.bids };
  const form = document.getElementById('bid-form');
  const input = document.getElementById('amount');
  const msg = document.getElementById('bid-msg');
  const feeNote = document.getElementById('buyer-fees');

  function drawBid() {
    document.getElementById('current-bid').textContent = money(state.bid);
    document.getElementById('bid-count').textContent = state.bids;
    document.getElementById('min-note').textContent = 'Next bid must be at least ' + money(minBid(state)) + '.';
    input.placeholder = 'At least ' + money(minBid(state));
  }

  // Live updates: listen for new bids on this lot from other people.
  if (sb && sb.channel) {
    sb.channel('lot-' + lot.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bids', filter: 'property_id=eq.' + lot.id }, async () => {
        const { data: rows } = await sb.from('bids').select('bidder_id, amount').eq('property_id', lot.id);
        if (!rows) return;
        const before = state.bid;
        state.bid = Math.max(lot.starting_bid || 0, ...rows.map(r => r.amount));
        state.bids = rows.length;
        drawBid();
        await loadHistory();
        // Tell the bidder when someone else passes their bid.
        const me = await currentUser();
        const top = rows.slice().sort((a, b) => b.amount - a.amount)[0];
        if (state.bid > before && top && (!me || top.bidder_id !== me.id)) {
          show(msg, false, 'A new bid arrived. You are outbid.');
          feeNote.hidden = true;
        }
      })
      .subscribe();
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const amount = Number(input.value);
    const err = bidError(state, amount, hasEnded(document.getElementById('lot-timer')));
    if (err) {
      show(msg, false, err);
      feeNote.hidden = true;
      return;
    }

    // accepted is false when a max bid from another bidder tops this bid at once.
    let accepted = true;
    if (sb) {
      const user = await currentUser();
      if (!user) {
        show(msg, false, 'Log in to place a bid.');
        feeNote.hidden = true;
        return;
      }
      // Check the bidder verification first, so the user gets a clear reason and link.
      const v = await getVerification(user);
      if (!v || v.status !== 'approved') {
        show(msg, false, !v ? 'Complete your identity check on your account page before you bid.'
          : v.status === 'pending' ? 'Your identity check is pending. You can bid after staff approve it.'
          : 'Your identity check was rejected: ' + (v.note || 'send it again from your account page.'));
        feeNote.hidden = true;
        return;
      }
      // Max bid (proxy): save it first, so the database defends it right after this bid lands.
      const maxInput = document.getElementById('max-amount');
      const maxAmount = Number(maxInput.value) || 0;
      if (maxAmount > 0 && maxAmount < amount) {
        show(msg, false, 'Your max bid must be at least your bid amount.');
        feeNote.hidden = true;
        return;
      }
      let savedMax = 0;
      if (maxAmount > 0) {
        const { error: maxErr } = await sb.from('auto_bids').upsert({
          property_id: lot.id, bidder_id: user.id, max_amount: maxAmount, updated_at: new Date().toISOString(),
        });
        if (maxErr) {
          show(msg, false, 'Max bid not saved: ' + maxErr.message + ' Run supabase/v3.sql first.');
          feeNote.hidden = true;
          return;
        }
        savedMax = maxAmount;
      }

      const { error } = await sb.from('bids').insert({ property_id: lot.id, bidder_id: user.id, amount });
      if (error) {
        show(msg, false, error.message);
        feeNote.hidden = true;
        return;
      }
      // Re-read every bid and the end time from the database, so the page shows what is really stored.
      const [{ data: rows, error: e2 }, { data: fresh }] = await Promise.all([
        sb.from('bids').select('bidder_id, amount').eq('property_id', lot.id),
        sb.from('properties').select('ends_at').eq('id', lot.id).maybeSingle(),
      ]);
      if (e2) {
        show(msg, false, e2.message);
        return;
      }
      state.bid = Math.max(lot.starting_bid || 0, ...rows.map(r => r.amount));
      state.bids = rows.length;
      drawBid();
      await loadHistory();

      // Soft close: the database moves ends_at later when a bid lands in the last 10 minutes.
      let extra = '';
      const timer = document.getElementById('lot-timer');
      if (fresh && Date.parse(fresh.ends_at) > Date.parse(lot.ends_at)) {
        lot.ends_at = fresh.ends_at;
        timer.dataset.ends = fresh.ends_at;
        startTimers();
        extra = ' The end time moved 10 minutes later (soft close).';
      }

      // A max bid from another bidder may top this bid at once. The top bid decides the message.
      const top = rows.slice().sort((a, b) => b.amount - a.amount)[0];
      accepted = !!top && top.bidder_id === user.id;
      if (savedMax) {
        document.getElementById('max-note').textContent = 'Your max bid is ' + money(savedMax) + '. We bid for you up to that amount.';
        maxInput.value = '';
      }
      if (accepted) {
        show(msg, true, 'Bid accepted. You are the highest bidder.' + extra);
      } else {
        show(msg, false, 'Bid placed, but another bidder is now highest at ' + money(state.bid)
          + (savedMax ? '. Your max bid of ' + money(savedMax) + ' was not enough.' : '. Raise your bid or set a max bid to stay in.'));
        feeNote.hidden = true;
      }
    } else {
      state.bid = amount;
      state.bids += 1;
      drawBid();
      show(msg, true, 'Bid accepted. You are the highest bidder (sample).');
    }

    // Buyer costs show only here, after a bid is accepted and still the highest.
    const f = buyerFees(amount);
    feeNote.hidden = !accepted;
    feeNote.innerHTML = `If you win at ${money(amount)}, the buyer\'s premium is ${rate(FEES.buyerRate)} (${money(f.premium)}). Total you pay: <b>${money(f.total)}</b>.`;
    input.value = '';
  });
}

/* Fee calculator page: one side shown at a time. */
function initFees() {
  const input = document.getElementById('price');
  const out = document.getElementById('fee-result');
  const buttons = document.querySelectorAll('[data-role]');
  let role = 'seller';

  function draw() {
    const price = Number(input.value);
    if (!Number.isFinite(price) || price <= 0) {
      out.innerHTML = '<p class="msg error">Enter a price in pounds above £0.</p>';
      return;
    }

    if (role === 'seller') {
      const f = sellerFees(price);
      out.innerHTML = `
        <h4>If you sell for ${money(price)}</h4>
        <ul class="rows">
          <li><span>Seller commission (${rate(FEES.sellerRate)})</span><b>${money(f.commission)}</b></li>
          <li><span>Admin fee</span><b>${money(f.admin)}</b></li>
          <li class="total"><span>You receive</span><b>${money(f.receive)}</b></li>
        </ul>
        <p class="note">Fees are charged only when the sale completes.</p>`;
    } else {
      const f = buyerFees(price);
      out.innerHTML = `
        <h4>If you win at ${money(price)}</h4>
        <ul class="rows">
          <li><span>Winning bid</span><b>${money(price)}</b></li>
          <li><span>Buyer\'s premium (${rate(FEES.buyerRate)})</span><b>${money(f.premium)}</b></li>
          <li class="total"><span>You pay in total</span><b>${money(f.total)}</b></li>
        </ul>`;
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

/* Seller page: checks the details, saves the listing and photos to Supabase, then shows seller fees only. */
function initSell() {
  const form = document.getElementById('sell-form');
  const msg = document.getElementById('sell-msg');
  const panel = document.getElementById('seller-fees');
  const photos = document.getElementById('photos');
  const photoNote = document.getElementById('photo-note');

  const legalInput = document.getElementById('legal-docs');
  const legalNote = document.getElementById('legal-note');

  photos.addEventListener('change', () => {
    const names = Array.from(photos.files).map(f => f.name);
    photoNote.textContent = names.length ? names.length + ' photo(s): ' + names.join(', ') : 'No photos selected.';
  });

  legalInput.addEventListener('change', () => {
    const names = Array.from(legalInput.files).map(f => f.name);
    legalNote.textContent = names.length ? names.length + ' legal file(s): ' + names.join(', ') : 'No legal pack files selected.';
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const errors = [];
    const price = Number(data.price);
    // Reserve is private. If the seller leaves it empty, use the guide price.
    const reserve = data.reserve ? Number(data.reserve) : price;

    if (data.name.trim().length < 2) errors.push('Enter your full name.');
    if (!isEmail(data.email)) errors.push('Enter a valid email address.');
    if (!data.phone.trim()) errors.push('Enter a phone number.');
    if (data.address.trim().length < 5) errors.push('Enter the property address.');
    if (!(Number(data.price) > 0)) errors.push('Enter a guide price in pounds.');
    if (data.description.trim().length < 20) errors.push('Write at least 20 characters about the property.');
    if (!photos.files.length) errors.push('Add at least one photo.');
    if (!(reserve > 0)) errors.push('Enter a reserve price in pounds, or leave it empty to use the guide price.');

    if (errors.length) {
      show(msg, false, errors.join(' '));
      panel.hidden = true;
      return;
    }
    if (!sb) {
      show(msg, false, 'Supabase is not configured. Add your project URL and anon key to supabase-config.js.');
      panel.hidden = true;
      return;
    }
    const user = await currentUser();
    if (!user) {
      show(msg, false, 'Log in to submit your property.');
      panel.hidden = true;
      return;
    }

    const urls = [];
    for (const file of photos.files) {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = user.id + '/' + Date.now() + '-' + safe;
      const { error } = await sb.storage.from('property-photos').upload(path, file);
      if (error) {
        show(msg, false, 'Photo upload failed: ' + error.message);
        panel.hidden = true;
        return;
      }
      urls.push(sb.storage.from('property-photos').getPublicUrl(path).data.publicUrl);
    }

    // New listings wait for staff approval. Staff publish them from the staff panel.
    // .select('id').single() returns the new row so we can save its private reserve and legal pack.
    const { data: created, error } = await sb.from('properties').insert({
      seller_id: user.id,
      name: data.address.trim(),
      area: 'New listing',
      place: data.address.trim(),
      price: price,
      starting_bid: price,
      img: urls[0],
      photos: urls,
      beds: Number(data.beds) || 0,
      baths: Number(data.baths) || 0,
      sqft: 0,
      description: data.description.trim(),
      nearby: [],
      property_type: data.ptype || 'House',
      tenure: data.tenure || 'Freehold',
      epc: data.epc || 'C',
      ends_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      status: 'pending',
    }).select('id').single();
    if (error) {
      show(msg, false, error.message);
      panel.hidden = true;
      return;
    }

    // The reserve lives in a separate table so buyers can never read it.
    const { error: reserveError } = await sb.from('listing_private').insert({ property_id: created.id, reserve: reserve });
    if (reserveError) {
      show(msg, false, 'Listing saved, but the private reserve was not: ' + reserveError.message);
      panel.hidden = true;
      return;
    }

    // Optional legal pack: PDF only, up to 10 MB per file, stored in the private legal-packs bucket.
    let docsProblem = '';
    const legalFiles = legalInput.files ? Array.from(legalInput.files) : [];
    for (const file of legalFiles) {
      if (file.type !== 'application/pdf') { docsProblem = 'Only PDF files can go in the legal pack.'; break; }
      if (file.size > 10 * 1024 * 1024) { docsProblem = 'Each legal pack file must be 10 MB or smaller.'; break; }
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = user.id + '/' + created.id + '-' + Date.now() + '-' + safe;
      const { error: upErr } = await sb.storage.from('legal-packs').upload(path, file);
      if (upErr) { docsProblem = 'Legal pack upload failed (' + file.name + '): ' + upErr.message; break; }
      const { error: docErr } = await sb.from('legal_docs').insert({ property_id: created.id, name: file.name, path: path });
      if (docErr) { docsProblem = 'Legal pack not saved: ' + docErr.message; break; }
    }

    show(msg, true, 'Property submitted. Staff will check it and publish it. You can follow it in your account.'
      + (docsProblem ? ' Legal pack problem: ' + docsProblem : ''));

    const f = sellerFees(price);
    document.getElementById('fee-title').textContent = 'If your property sells for ' + money(price);
    document.getElementById('fee-commission').textContent = money(f.commission);
    document.getElementById('fee-admin').textContent = money(f.admin);
    document.getElementById('fee-receive').textContent = money(f.receive);
    panel.hidden = false;
  });
}

/* Auth: Supabase email + password. Supabase keeps the session itself. */
async function currentUser() {
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  return data.user || null;
}

function drawAuth(user) {
  const name = user ? (user.user_metadata.full_name || user.email) : '';
  const cta = document.getElementById('header-cta');
  if (cta) cta.innerHTML = user
    ? `<span class="who">${esc(name)}</span><button type="button" class="login" data-logout>Log out</button>`
    : `<a class="login" href="account.html">Log in</a><a class="btn btn-ink btn-sm" href="account.html#register">Register to bid</a>`;

  const mob = document.getElementById('mobile-auth');
  if (mob) mob.innerHTML = user
    ? `<span class="who">${esc(name)}</span><button type="button" data-logout>Log out</button>`
    : `<a href="account.html">Log in</a><a href="account.html#register">Register to bid</a>`;

  document.querySelectorAll('[data-logout]').forEach(b => b.onclick = async () => {
    await sb.auth.signOut();
    location.href = 'index.html';
  });
}

async function initAuth() {
  drawAuth(null);
  if (!sb) return;
  drawAuth(await currentUser());
  sb.auth.onAuthStateChange((_event, session) => drawAuth(session ? session.user : null));
}

/* Lot page: count one view per browser, and let logged-in users like (save) the lot. */
async function initLotStats(lot) {
  if (!sb) return;
  const viewEl = document.getElementById('view-count');
  const likeBtn = document.getElementById('like-btn');
  const likeCount = document.getElementById('like-count');
  const likeMsg = document.getElementById('like-msg');

  // One view per browser per lot. The database adds 1; a page refresh does not.
  const seenKey = 'gk-viewed-' + lot.id;
  if (!localStorage.getItem(seenKey)) {
    const { data, error } = await sb.rpc('record_view', { p_id: lot.id });
    if (error) console.warn('View not counted:', error.message);
    else { viewEl.textContent = data; localStorage.setItem(seenKey, '1'); }
  }

  // Likes: load all rows for this lot, then work out if the current user liked it.
  const { data: rows, error } = await sb.from('likes').select('user_id').eq('property_id', lot.id);
  if (error) { console.warn('Likes not loaded:', error.message); likeCount.textContent = '–'; return; }
  const user = await currentUser();
  let liked = !!user && rows.some(r => r.user_id === user.id);

  function drawLike() {
    likeCount.textContent = rows.length;
    likeBtn.classList.toggle('on', liked);
    likeBtn.firstChild.textContent = liked ? '♥ Saved · ' : '♥ Save this lot · ';
  }
  drawLike();

  likeBtn.addEventListener('click', async () => {
    likeMsg.textContent = '';
    const me = await currentUser();
    if (!me) { likeMsg.textContent = 'Log in to save this lot.'; return; }
    if (liked) {
      const { error: e } = await sb.from('likes').delete().eq('property_id', lot.id).eq('user_id', me.id);
      if (e) { likeMsg.textContent = e.message; return; }
      liked = false;
      rows.pop();
    } else {
      const { error: e } = await sb.from('likes').insert({ property_id: lot.id, user_id: me.id });
      if (e) { likeMsg.textContent = e.message; return; }
      liked = true;
      rows.push({ user_id: me.id });
    }
    drawLike();
  });
}

/* Returns the logged-in user's verification row, or null if none exists yet. */
async function getVerification(user) {
  const { data, error } = await sb.from('verifications').select('*')
    .eq('user_id', user.id).maybeSingle();
  if (error) { console.warn('Verification not loaded:', error.message); return null; }
  return data;
}

/* Account page: bidder check panel (status, or the form to send details and an ID photo). */
async function loadVerification(user) {
  const box = document.getElementById('verify-panel');
  if (!box) return;
  const v = await getVerification(user);

  if (v && v.status === 'approved') {
    box.innerHTML = '<h4>Bidder check</h4><p><span class="pill ok">Approved</span> Your identity is checked. You can bid on any live lot.</p>';
    return;
  }
  if (v && v.status === 'pending') {
    box.innerHTML = '<h4>Bidder check</h4><p><span class="pill">Pending</span> Staff are checking your details. You can bid as soon as it is approved.</p>';
    return;
  }

  const rejected = v && v.status === 'rejected'
    ? `<p class="msg error">Your last check was rejected: ${esc(v.note || 'please send correct details')}. Send the form again.</p>` : '';
  box.innerHTML = `<h4>Bidder check</h4>
    <p>Property law needs an identity check before you bid. Send your details and a photo of your ID. Staff review it before your bid is accepted.</p>
    ${rejected}
    <form id="verify-form" novalidate>
      <div class="field"><label for="v-name">Full name</label><input id="v-name" name="name" type="text" value="${esc(user.user_metadata.full_name || '')}"></div>
      <div class="row2">
        <div class="field"><label for="v-phone">Phone</label><input id="v-phone" name="phone" type="tel"></div>
        <div class="field"><label for="v-address">Home address</label><input id="v-address" name="address" type="text"></div>
      </div>
      <div class="field"><label for="v-id">Photo of ID (passport or driving licence)</label><input id="v-id" type="file" accept="image/*"></div>
      <button class="btn btn-ink btn-block" type="submit">Send for approval</button>
      <p class="msg" id="verify-msg" role="alert"></p>
    </form>`;

  const form = document.getElementById('verify-form');
  const msg = document.getElementById('verify-msg');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const name = document.getElementById('v-name').value.trim();
    const phone = document.getElementById('v-phone').value.trim();
    const address = document.getElementById('v-address').value.trim();
    const file = document.getElementById('v-id').files[0];
    if (name.length < 2 || phone.length < 6 || address.length < 6) {
      show(msg, false, 'Enter your full name, phone number and home address.');
      return;
    }
    if (!file) { show(msg, false, 'Add a photo of your ID.'); return; }

    // Rows with status "rejected" can be deleted by their owner, so the user can send a new one.
    if (v && v.status === 'rejected') await sb.from('verifications').delete().eq('user_id', user.id);

    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = user.id + '/id-' + Date.now() + '-' + safe;
    const { error: upErr } = await sb.storage.from('id-documents').upload(path, file);
    if (upErr) { show(msg, false, 'ID upload failed: ' + upErr.message); return; }

    const { error } = await sb.from('verifications').insert({
      user_id: user.id, full_name: name, phone: phone, address: address, id_path: path,
    });
    if (error) { show(msg, false, error.message); return; }
    await loadVerification(user);
  });
}

/* Account page: every lot the user bid on, with their status (winning, outbid, won, lost). */
async function loadMyBids(user, props, bids) {
  const box = document.getElementById('my-bids');
  if (!box) return;
  const mine = bids.filter(b => b.bidder_id === user.id);
  if (!mine.length) {
    box.innerHTML = '<p class="body-text">You have not placed a bid yet. <a class="link-gold" href="auctions.html">See live auctions</a>.</p>';
    return;
  }

  // One table row per lot the user bid on.
  const ids = [...new Set(mine.map(b => b.property_id))];
  const rows = ids.map(id => {
    const lot = props.find(p => p.id === id);
    if (!lot) return null;
    const lotBids = bids.filter(b => b.property_id === id);
    const current = Math.max(lot.starting_bid || 0, ...lotBids.map(b => b.amount));
    const myHigh = Math.max(...mine.filter(b => b.property_id === id).map(b => b.amount));
    const top = lotBids.slice().sort((a, b) => b.amount - a.amount)[0];
    const ended = Date.parse(lot.ends_at) <= Date.now();
    let status = 'Winning', cls = 'ok';
    if (lot.status === 'sold') {
      const won = top && top.bidder_id === user.id;
      status = won ? 'Won' : 'Lost';
      cls = won ? 'ok' : '';
    } else if (lot.status === 'unsold') { status = 'Unsold'; cls = ''; }
    else if (ended) { status = 'Ended'; cls = ''; }
    else if (myHigh < current) { status = 'Outbid'; cls = 'bad'; }
    return { lot, myHigh, current, status, cls, ended };
  }).filter(Boolean);

  box.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr>
      <th>Lot</th><th>My highest bid</th><th>Current bid</th><th>Status</th><th>Time left</th><th></th>
    </tr></thead><tbody>${rows.map(r => `<tr>
      <td><b>${esc(r.lot.name)}</b><br><span class="note">${esc(r.lot.place)}</span></td>
      <td>${money(r.myHigh)}</td><td>${money(r.current)}</td>
      <td><span class="pill ${r.cls}">${r.status}</span></td>
      <td>${r.ended ? 'Ended' : `<span data-countdown data-ends="${r.lot.ends_at}">--</span>`}</td>
      <td><a class="link-gold" href="property.html?lot=${r.lot.id}">${r.status === 'Outbid' ? 'Bid again' : 'View lot'}</a></td>
    </tr>`).join('')}</tbody></table></div>`;
}

/* Account page: the buyer watchlist (lots the user saved with the like button). */
async function loadWatchlist(user, props, likes) {
  const box = document.getElementById('watchlist');
  if (!box) return;
  const ids = likes.filter(l => l.user_id === user.id).map(l => l.property_id);
  const lots = props.filter(p => ids.includes(p.id) && (p.status === 'live' || p.status === 'pending'));
  if (!lots.length) {
    box.innerHTML = '<p class="body-text">No saved lots yet. Press “Save this lot” on any property page.</p>';
    return;
  }
  box.innerHTML = lots.map(p => `<article class="dash-card">
      <img src="${esc((p.photos && p.photos[0]) || p.img || '')}" alt="${esc(p.name)}">
      <div class="dash-body">
        <h3>${esc(p.name)}</h3>
        <p class="note">Lot ${p.id} · ${esc(p.place)} · Guide price ${money(p.price)}</p>
        <p class="note">Bidding closes in <b><span data-countdown data-ends="${p.ends_at}">--</span></b></p>
        <a class="view" href="property.html?lot=${p.id}">View lot <span>→</span></a>
      </div>
    </article>`).join('');
}

/* Account page: lots the user won, with the amounts due and the completion target. */
async function loadWonLots(user, props, bids) {
  const box = document.getElementById('won-lots');
  if (!box) return;
  const won = props.filter(p => p.status === 'sold').filter(p => {
    const top = bids.filter(b => b.property_id === p.id).sort((a, b) => b.amount - a.amount)[0];
    return top && top.bidder_id === user.id;
  });
  if (!won.length) { box.innerHTML = '<p class="note">No won lots yet.</p>'; return; }

  box.innerHTML = won.map(p => {
    const price = bids.filter(b => b.property_id === p.id).reduce((m, b) => Math.max(m, b.amount), 0);
    const f = buyerFees(price);
    const deposit = Math.round(price * 0.10);
    const completion = new Date(Date.parse(p.ends_at) + 28 * 86400000)
      .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return `<div class="won-item">
        <h4 class="sub">${esc(p.name)}</h4>
        <ul class="rows">
          <li><span>Winning bid</span><b>${money(price)}</b></li>
          <li><span>Buyer's premium (${rate(FEES.buyerRate)})</span><b>${money(f.premium)}</b></li>
          <li><span>Total payable</span><b>${money(f.total)}</b></li>
          <li class="total"><span>Deposit due (10%)</span><b>${money(deposit)}</b></li>
        </ul>
        <p class="note">Completion target: ${completion} (about 28 days after the auction). Staff will contact you about payment.</p>
      </div>`;
  }).join('<hr>');
}

/* Account page: the seller's own listings with views, likes, bids, reserve and payout. */
async function loadSellerListings(user, props, bids, likes) {
  const box = document.getElementById('my-listings');
  if (!box) return;
  const mine = props.filter(p => p.seller_id === user.id)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (!mine.length) {
    box.innerHTML = '<p class="body-text">You have no listings yet.</p><a class="btn btn-gold" href="sell.html">Submit your property</a>';
    return;
  }

  // Reserve prices are private; sellers can read only their own rows.
  const ids = mine.map(p => p.id);
  const { data: privateRows } = await sb.from('listing_private').select('property_id, reserve').in('property_id', ids);
  const reserves = privateRows || [];

  box.innerHTML = mine.map(p => {
    const lotBids = bids.filter(b => b.property_id === p.id);
    const high = Math.max(p.starting_bid || 0, ...lotBids.map(b => b.amount));
    const likeCount = likes.filter(l => l.property_id === p.id).length;
    const priv = reserves.find(r => r.property_id === p.id);
    const reserve = priv ? priv.reserve : 0;
    const photo = (p.photos && p.photos[0]) || p.img || 'assets/img/georgian.jpg';
    const ended = Date.parse(p.ends_at) <= Date.now();
    const open = p.status === 'live' && !ended;
    const label = p.status === 'pending' ? 'Pending' : p.status === 'rejected' ? 'Rejected'
      : p.status === 'sold' ? 'Sold' : p.status === 'unsold' ? 'Unsold' : ended ? 'Awaiting close' : 'Live';

    // A sold lot shows the seller what they receive after fees. No fee numbers show before a sale.
    let result = '';
    if (p.status === 'sold') {
      const f = sellerFees(high);
      result = `<ul class="rows">
          <li><span>Final price</span><b>${money(high)}</b></li>
          <li><span>Seller commission (${rate(FEES.sellerRate)})</span><b>${money(f.commission)}</b></li>
          <li><span>Admin fee</span><b>${money(f.admin)}</b></li>
          <li class="total"><span>You receive</span><b>${money(f.receive)}</b></li>
        </ul><p class="note">Payout: staff will contact you after the buyer's deposit is received.</p>`;
    }
    let todo = '';
    if (p.status === 'pending') todo = '<p class="note">Waiting for staff approval. It goes live when staff approve it.</p>';
    if (p.status === 'rejected') todo = '<p class="msg error">Staff rejected this listing. Contact the office for details.</p>';
    if (p.status === 'live' && ended) todo = '<p class="note">Auction ended. Staff will close the lot and record the result.</p>';

    return `<article class="dash-card">
        <img src="${esc(photo)}" alt="${esc(p.name)}">
        <div class="dash-body">
          <span class="dash-status${open ? ' on' : ''}">${label}</span>
          <h3>${esc(p.name)}</h3>
          <p class="note">Lot ${p.id} · Guide price ${money(p.price)}${priv ? ` · Private reserve ${money(reserve)} (${high >= reserve && lotBids.length ? 'met' : 'not met'})` : ''}</p>
          <div class="dash-stats">
            <div><b>${p.views || 0}</b><span>Views</span></div>
            <div><b>${likeCount}</b><span>Likes</span></div>
            <div><b>${lotBids.length}</b><span>Bids</span></div>
            <div><b>${money(high)}</b><span>Highest bid</span></div>
          </div>
          ${todo}${result}
          <p class="note">${ended ? 'Auction ended' : 'Closes ' + dateLabel(p.ends_at)} · ${open ? 'Accepting bids' : 'Not accepting bids'}</p>
          <a class="view" href="property.html?lot=${p.id}">View lot page <span>→</span></a>
        </div>
      </article>`;
  }).join('');
}

/* Account dashboard: loads every block for the logged-in user. */
async function loadAccountData(user) {
  const [{ data: props }, { data: bids }, { data: likes }] = await Promise.all([
    sb.from('properties').select('*').order('ends_at'),
    sb.from('bids').select('property_id, bidder_id, amount'),
    sb.from('likes').select('property_id, user_id'),
  ]);
  const allProps = props || [], allBids = bids || [];
  await loadMyBids(user, allProps, allBids);
  await loadWatchlist(user, allProps, likes || []);
  await loadWonLots(user, allProps, allBids);
  await loadSellerListings(user, allProps, allBids, likes || []);
  // Timers inside the new tables and cards start here.
  startTimers();
}

async function loadDashboard(user) {
  const section = document.getElementById('dashboard');
  if (!section) return;
  if (!user || !sb) { section.hidden = true; return; }
  section.hidden = false;
  await Promise.all([loadVerification(user), loadAccountData(user)]);
}

/* Account page: real log in and register through Supabase Auth. */
function initAccount() {
  // Show the seller dashboard when a user is logged in, and hide it after logout.
  if (sb) {
    currentUser().then(loadDashboard);
    sb.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => loadDashboard(session ? session.user : null), 0);
    });
  }
  const login = document.getElementById('login-form');
  const loginMsg = document.getElementById('login-msg');
  login.addEventListener('submit', async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(login));
    if (!isEmail(d.email) || d.password.length < 8) {
      show(loginMsg, false, 'Enter a valid email and a password of 8 or more characters.');
      return;
    }
    if (!sb) {
      show(loginMsg, false, 'Supabase is not configured. Add your project URL and anon key to supabase-config.js.');
      return;
    }
    const { error } = await sb.auth.signInWithPassword({ email: d.email.trim(), password: d.password });
    if (error) {
      show(loginMsg, false, error.message);
      return;
    }
    show(loginMsg, true, 'Logged in. You can now bid and submit properties.');
  });

  const register = document.getElementById('register-form');
  const registerMsg = document.getElementById('register-msg');
  register.addEventListener('submit', async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(register));
    const errors = [];

    if (d.name.trim().length < 2) errors.push('Enter your full name.');
    if (!isEmail(d.email)) errors.push('Enter a valid email address.');
    if (d.password.length < 8) errors.push('Use a password of 8 or more characters.');
    if (d.password !== d.confirm) errors.push('The two passwords do not match.');
    if (!d.terms) errors.push('Tick the box to accept the terms.');

    if (errors.length) {
      show(registerMsg, false, errors.join(' '));
      return;
    }
    if (!sb) {
      show(registerMsg, false, 'Supabase is not configured. Add your project URL and anon key to supabase-config.js.');
      return;
    }
    const { data, error } = await sb.auth.signUp({
      email: d.email.trim(),
      password: d.password,
      options: { data: { full_name: d.name.trim() } },
    });
    if (error) {
      show(registerMsg, false, error.message);
      return;
    }
    show(registerMsg, true, data.session
      ? 'Account created. You are logged in.'
      : 'Account created. Check your email to confirm it, then log in.');
  });
}

/* Catalogue page: search, filter and sort the live lots in the browser. */
function initCatalogue(lots) {
  const cards = document.getElementById('cards');
  const count = document.getElementById('cat-count');
  if (!cards || !count) return;

  const live = lots.filter(l => l.status === 'live').map(l => ({ ...l, property_type: l.property_type || 'House' }));
  const q = document.getElementById('f-q'), type = document.getElementById('f-type');
  const beds = document.getElementById('f-beds'), max = document.getElementById('f-max'), sort = document.getElementById('f-sort');

  function draw() {
    const text = q.value.trim().toLowerCase();
    const list = live.filter(l =>
      (!text || (l.name + ' ' + l.place + ' ' + l.area).toLowerCase().includes(text)) &&
      (!type.value || l.property_type === type.value) &&
      (!beds.value || l.beds >= Number(beds.value)) &&
      (!max.value || l.price <= Number(max.value)));

    if (sort.value === 'low') list.sort((a, b) => a.price - b.price);
    else if (sort.value === 'high') list.sort((a, b) => b.price - a.price);
    else list.sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at));

    count.textContent = list.length + ' live lot' + (list.length === 1 ? '' : 's') + ' found';
    cards.innerHTML = list.length ? list.map((lot, i) => cardHTML(lot, i === 0)).join('')
      : '<p class="body-text">No lots match your filters. Try a wider search.</p>';
    startTimers();
  }

  document.getElementById('filters').addEventListener('input', draw);
  document.getElementById('filters').addEventListener('submit', e => e.preventDefault());
  draw();
}

/* Results page: sold and unsold lots from closed auctions. */
function initResults(lots) {
  const box = document.getElementById('results');
  if (!box) return;
  const closed = lots.filter(l => l.status === 'sold' || l.status === 'unsold');
  if (!closed.length) {
    box.innerHTML = '<p class="body-text">No past results yet. Results appear here after an auction closes and staff record the outcome.</p>';
    return;
  }
  box.innerHTML = closed.map(l => `<article class="card">
      <div class="card-media">
        <span class="badge${l.status === 'sold' ? ' gold' : ''}">${l.status === 'sold' ? 'Sold' : 'Unsold'}</span>
        <img src="${l.img}" alt="${esc(l.name)}, ${esc(l.place)}">
      </div>
      <div class="card-body">
        <p class="card-loc">${esc(l.area)}</p>
        <h3>${esc(l.name)}</h3>
        <div class="card-foot">
          <div><small>${l.status === 'sold' ? 'Sold price' : 'Result'}</small><b>${l.status === 'sold' ? money(l.bid) : 'Reserve not met'}</b></div>
          <div class="ends">Lot ${l.id} · Closed ${dateLabel(l.ends_at)}</div>
        </div>
        <a class="view" href="property.html?lot=${l.id}">View lot <span>→</span></a>
      </div>
    </article>`).join('');
}

/* Staff panel: bidder checks, lot management, close ended lots, and recent bids. */
function initAdmin() {
  const box = document.getElementById('admin');
  if (!box) return;
  (async () => {
    if (!sb) { box.innerHTML = '<p class="body-text">Supabase is not configured.</p>'; return; }
    const user = await currentUser();
    if (!user) {
      box.innerHTML = '<p class="body-text">Log in with a staff account first. <a class="link-gold" href="account.html">Go to log in</a>.</p>';
      return;
    }
    const { data: me, error } = await sb.from('staff').select('role').eq('user_id', user.id).maybeSingle();
    if (error) {
      box.innerHTML = '<p class="msg error">Staff table not ready: ' + esc(error.message) + '. Run supabase/v2.sql in Supabase first.</p>';
      return;
    }
    if (!me) {
      box.innerHTML = '<p class="body-text">This page is for staff only. Add your email to the staff table in Supabase (see the end of supabase/v2.sql).</p>';
      return;
    }
    drawAdmin(box);
  })();
}

async function drawAdmin(box) {
  const [{ data: props }, { data: vers }, { data: allBids }, { data: priv }] = await Promise.all([
    sb.from('properties').select('*').order('ends_at'),
    sb.from('verifications').select('*').order('created_at', { ascending: false }),
    sb.from('bids').select('property_id, bidder_id, amount, created_at').order('created_at', { ascending: false }),
    sb.from('listing_private').select('property_id, reserve'),
  ]);
  const P = props || [], V = vers || [], B = allBids || [], R = priv || [];
  const now = Date.now();
  const waiting = V.filter(v => v.status === 'pending');

  // Bidder checks table. Waiting rows get Approve and Reject buttons.
  const verifyHTML = V.length ? V.map(v => `<tr>
      <td><b>${esc(v.full_name)}</b><br><span class="note">Since ${dateLabel(v.created_at)}</span></td>
      <td>${esc(v.phone)}<br><span class="note">${esc(v.address)}</span></td>
      <td><button type="button" class="btn btn-ghost btn-sm" data-id-doc="${esc(v.id_path)}">Open ID photo</button></td>
      <td><span class="pill ${v.status === 'approved' ? 'ok' : v.status === 'rejected' ? 'bad' : ''}">${v.status}</span>${v.note ? `<br><span class="note">${esc(v.note)}</span>` : ''}</td>
      <td>${v.status === 'pending'
        ? `<button type="button" class="btn btn-ink btn-sm" data-verify="approved" data-user="${v.user_id}">Approve</button>
           <button type="button" class="btn btn-ghost btn-sm" data-verify="rejected" data-user="${v.user_id}">Reject</button>` : ''}</td>
    </tr>`).join('') : '<tr><td colspan="5">No bidder checks yet.</td></tr>';

  // Lots table: guide price, private reserve, highest bid, status and actions.
  const lotsHTML = P.map(p => {
    const lotBids = B.filter(b => b.property_id === p.id);
    const high = Math.max(p.starting_bid || 0, ...lotBids.map(b => b.amount));
    const reserve = (R.find(r => r.property_id === p.id) || {}).reserve || 0;
    const ended = Date.parse(p.ends_at) <= now;
    const actions = [];
    if (p.status === 'pending') {
      actions.push(`<button type="button" class="btn btn-ink btn-sm" data-status="live" data-lot="${p.id}">Approve</button>`);
      actions.push(`<button type="button" class="btn btn-ghost btn-sm" data-status="rejected" data-lot="${p.id}">Reject</button>`);
    } else if (p.status === 'rejected') {
      actions.push(`<button type="button" class="btn btn-ink btn-sm" data-status="live" data-lot="${p.id}">Publish</button>`);
    } else if (p.status === 'live') {
      if (ended) actions.push(`<button type="button" class="btn btn-ink btn-sm" data-close="${p.id}">Close lot</button>`);
      else actions.push(`<button type="button" class="btn btn-ghost btn-sm" data-status="rejected" data-lot="${p.id}">Withdraw</button>`);
    }
    return `<tr>
      <td><b>${esc(p.name)}</b><br><span class="note">Lot ${p.id} · ${esc(p.place)}</span></td>
      <td>${money(p.price)} / ${reserve ? money(reserve) : '—'}</td>
      <td>${money(high)}</td>
      <td><span class="pill ${p.status === 'live' && !ended ? 'ok' : ''}">${p.status}</span><br>${p.status === 'live' && !ended ? `<span data-countdown data-ends="${p.ends_at}">--</span>` : dateLabel(p.ends_at)}</td>
      <td>${actions.join(' ') || '—'}</td>
    </tr>`;
  }).join('');

  // The 25 newest bids, newest first.
  const bidsHTML = B.slice(0, 25).map(b => {
    const lot = P.find(p => p.id === b.property_id);
    return `<tr>
      <td>${lot ? esc(lot.name) : 'Lot ' + b.property_id}</td>
      <td>${money(b.amount)}</td>
      <td><span class="note">${esc(String(b.bidder_id).slice(0, 8))}…</span></td>
      <td>${new Date(b.created_at).toLocaleString('en-GB')}</td>
    </tr>`;
  }).join('');

  box.innerHTML = `
    <div class="panel"><h4>Bidder checks${waiting.length ? ' (' + waiting.length + ' waiting)' : ''}</h4>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Person</th><th>Contact</th><th>ID photo</th><th>Status</th><th>Action</th></tr></thead><tbody>${verifyHTML}</tbody></table></div>
    </div>
    <div class="panel admin-gap"><h4>Lots</h4>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Lot</th><th>Guide / Reserve</th><th>Highest bid</th><th>Status / ends</th><th>Action</th></tr></thead><tbody>${lotsHTML || '<tr><td colspan="5">No lots yet.</td></tr>'}</tbody></table></div>
      <p class="note">“Close lot” works after the timer ends. It marks the lot sold when the highest bid meets the private reserve, otherwise unsold.</p>
    </div>
    <div class="panel admin-gap"><h4>Recent bids</h4>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Lot</th><th>Bid</th><th>Bidder</th><th>Time</th></tr></thead><tbody>${bidsHTML || '<tr><td colspan="4">No bids yet.</td></tr>'}</tbody></table></div>
    </div>`;

  // One click handler for every button in the panel. The panel redraws after each action.
  box.onclick = async e => {
    const btn = e.target.closest('button');
    if (!btn) return;

    if (btn.dataset.idDoc) {
      // Private bucket: make a short-lived link for the staff member.
      const { data, error } = await sb.storage.from('id-documents').createSignedUrl(btn.dataset.idDoc, 600);
      if (error) { alert('Could not open the ID photo: ' + error.message); return; }
      window.open(data.signedUrl, '_blank');
      return;
    }
    if (btn.dataset.verify) {
      const status = btn.dataset.verify;
      let note = null;
      if (status === 'rejected') {
        note = window.prompt('Reason for rejection (the bidder sees this):', 'The ID photo was not clear.');
        if (note === null) return;
      }
      btn.disabled = true;
      const { error } = await sb.from('verifications')
        .update({ status: status, note: note, updated_at: new Date().toISOString() }).eq('user_id', btn.dataset.user);
      if (error) alert(error.message);
      drawAdmin(box);
      return;
    }
    if (btn.dataset.status) {
      btn.disabled = true;
      const { error } = await sb.from('properties').update({ status: btn.dataset.status }).eq('id', Number(btn.dataset.lot));
      if (error) alert(error.message);
      drawAdmin(box);
      return;
    }
    if (btn.dataset.close) {
      btn.disabled = true;
      const { data, error } = await sb.rpc('close_lot', { p_id: Number(btn.dataset.close) });
      if (error) alert(error.message);
      else alert('Lot closed. Result: ' + data + '.');
      drawAdmin(box);
    }
  };
  startTimers();
}

async function init() {
  layout();
  initMenu();
  await initAuth();

  let lots;
  try {
    lots = await fetchLots();
  } catch (err) {
    console.warn('Could not load properties from Supabase:', err.message);
    lots = LOTS.map(fallbackLot);
  }

  // Each page uses the shared data in its own way.
  if (document.getElementById('filters')) initCatalogue(lots);
  else if (document.getElementById('cards')) renderHome(lots);
  if (document.getElementById('results')) initResults(lots);
  if (document.getElementById('lot')) await renderLot(lots);
  if (document.getElementById('fee-result')) initFees();
  if (document.getElementById('sell-form')) initSell();
  if (document.getElementById('login-form')) initAccount();
  if (document.getElementById('admin')) initAdmin();
  // Timers go last, so timers inside script-built cards are found too.
  startTimers();
  setInterval(tick, 1000);
}

if (typeof document !== 'undefined') init();
if (typeof module !== 'undefined') module.exports = { FEES, sellerFees, buyerFees, minBid, bidError };
