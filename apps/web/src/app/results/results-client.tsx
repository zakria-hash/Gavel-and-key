'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { PublicListingDto, PublicListingsResponse } from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { ListingCard } from '@/components/listing-card';
import { Alert } from '@/components/auction-ui';

export function ResultsClient() {
  const [items, setItems] = useState<PublicListingDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<PublicListingsResponse>('/listings?status=ended&pageSize=24&sort=ending')
      .then((res) => {
        if (alive) setItems(res.items);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load results.');
      });
    return () => {
      alive = false;
    };
  }, []);

  const sold = items?.filter((l) => l.status === 'ENDED_SOLD') ?? [];
  const unsold = items?.filter((l) => l.status === 'ENDED_UNSOLD') ?? [];

  return (
    <div className="container section">
      <span className="eyebrow" style={{ display: 'inline-block', marginBottom: 4 }}>
        Past results
      </span>
      <h1>Sold and unsold lots</h1>
      <p className="muted">
        Every ended auction appears here with its outcome. Sold lots show the winning bid; unsold
        lots did not reach their reserve.
      </p>

      {error ? <Alert kind="error">{error}</Alert> : null}
      {items == null && !error ? <p className="muted">Loading results…</p> : null}
      {items != null && items.length === 0 ? (
        <div className="empty-state">
          <h2>No results yet</h2>
          <p>When an auction ends, the result will be listed here.</p>
          <Link href="/listings" className="btn btn-primary">
            Browse live auctions
          </Link>
        </div>
      ) : null}

      {sold.length > 0 ? (
        <section className="section" aria-labelledby="sold-heading" style={{ paddingTop: 24 }}>
          <h2 id="sold-heading">Sold</h2>
          <div className="grid-cards">
            {sold.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      ) : null}

      {unsold.length > 0 ? (
        <section className="section" aria-labelledby="unsold-heading">
          <h2 id="unsold-heading">Unsold</h2>
          <div className="grid-cards">
            {unsold.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
