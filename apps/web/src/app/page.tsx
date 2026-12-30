'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { PublicListingDto, PublicListingsResponse } from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { ListingCard } from '@/components/listing-card';
import { Alert } from '@/components/auction-ui';

export default function HomePage() {
  const router = useRouter();
  const [live, setLive] = useState<PublicListingDto[]>([]);
  const [upcoming, setUpcoming] = useState<PublicListingDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([
      api<PublicListingsResponse>('/listings?status=live&sort=ending&pageSize=3'),
      api<PublicListingsResponse>('/listings?status=upcoming&sort=ending&pageSize=3'),
    ])
      .then(([l, u]) => {
        if (!alive) return;
        setLive(l.items);
        setUpcoming(u.items);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load listings.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  function search(e: React.FormEvent) {
    e.preventDefault();
    router.push(q.trim() ? `/listings?q=${encodeURIComponent(q.trim())}` : '/listings');
  }

  return (
    <>
      <section className="hero">
        <div className="container">
          <span className="eyebrow">Buy &amp; sell at auction, online</span>
          <h1>
            The art of the <em>auction</em>,
            <br />
            brought online.
          </h1>
          <p className="lede">
            Browse checked homes, review the details, and bid from wherever you are. Clear guide
            prices. Clear fees. No surprises.
          </p>
          <form className="search-bar" onSubmit={search} role="search">
            <label htmlFor="home-search" className="sr-only">
              Search by town, postcode or property
            </label>
            <input
              id="home-search"
              className="input"
              placeholder="Town, postcode or property"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button className="btn btn-primary btn-lg" type="submit">
              Search properties
            </button>
            <Link href="/fees" className="btn btn-secondary btn-lg">
              Fee calculator
            </Link>
          </form>
          {live.length > 0 ? (
            <p className="small muted" style={{ marginTop: 14 }}>
              {live.length} {live.length === 1 ? 'auction is' : 'auctions are'} live now. Demo only —
              no real sales or payments.
            </p>
          ) : null}
        </div>
      </section>

      <div className="container">
        {error ? (
          <div className="section">
            <Alert kind="error">{error}</Alert>
          </div>
        ) : null}

        <section className="section" aria-labelledby="live-heading">
          <div className="page-head" style={{ marginTop: 0 }}>
            <div>
              <h2 id="live-heading" style={{ marginBottom: 0 }}>
                Live property auctions
              </h2>
              <p>On the rostrum now — lots ending soonest first.</p>
            </div>
            <Link href="/listings" className="btn btn-secondary">
              Browse all lots
            </Link>
          </div>
          {loading ? (
            <p className="muted">Loading live auctions…</p>
          ) : live.length === 0 ? (
            <div className="empty-state">
              <h2>No live auctions right now</h2>
              <p>New lots open regularly. Browse upcoming lots to plan your bid.</p>
              <Link href="/listings?status=upcoming" className="btn btn-primary">
                See upcoming lots
              </Link>
            </div>
          ) : (
            <div className="grid-cards">
              {live.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          )}
        </section>

        <section className="section" aria-labelledby="upcoming-heading">
          <div className="page-head" style={{ marginTop: 0 }}>
            <div>
              <h2 id="upcoming-heading" style={{ marginBottom: 0 }}>
                Upcoming lots
              </h2>
              <p>Get ready before the clock starts.</p>
            </div>
          </div>
          {loading ? (
            <p className="muted">Loading upcoming auctions…</p>
          ) : upcoming.length === 0 ? (
            <div className="empty-state">
              <h2>No upcoming lots yet</h2>
              <p>Check the live auctions for lots open for bids now.</p>
              <Link href="/listings?status=live" className="btn btn-primary">
                See live lots
              </Link>
            </div>
          ) : (
            <div className="grid-cards">
              {upcoming.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          )}
        </section>

        <section className="section" id="how-bidding" aria-labelledby="how-heading">
          <h2 id="how-heading">How bidding works</h2>
          <ol className="steps">
            <li>
              <span className="step-num">1</span>
              <h3>Register to bid</h3>
              <p className="muted small" style={{ margin: 0 }}>
                Create a free buyer account with your email, then open any live lot to see the
                current bid and the next minimum.
              </p>
            </li>
            <li>
              <span className="step-num">2</span>
              <h3>Place your bid</h3>
              <p className="muted small" style={{ margin: 0 }}>
                Bids go up in fixed steps. A bid in the last two minutes extends the clock by two
                minutes so nobody is beaten by the buzzer.
              </p>
            </li>
            <li>
              <span className="step-num">3</span>
              <h3>Win and pay the fee</h3>
              <p className="muted small" style={{ margin: 0 }}>
                If the reserve is met, the highest bidder wins and pays the example reservation fee
                (4.8% inc VAT, min £6,000) within 24 hours. Demo uses test payments only.
              </p>
            </li>
          </ol>
        </section>

        <section className="section">
          <Alert kind="warning">
            <strong>Demo notice.</strong> Every property, seller and bid here is sample data. Photos
            are illustrative. Fees are examples, not final. Payments run in test mode only. This
            site is not a live property business. <Link href="/sell">Sell your property</Link> to
            try the seller journey.
          </Alert>
        </section>
      </div>
    </>
  );
}
