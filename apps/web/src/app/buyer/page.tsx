'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { BuyerBidItemDto, UserDto } from '@auction/contracts';
import { formatMoneyPence } from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Alert, StatusStamp } from '@/components/auction-ui';

export default function BuyerDashboard() {
  const router = useRouter();
  const [items, setItems] = useState<BuyerBidItemDto[] | null>(null);
  const [user, setUser] = useState<UserDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api<{ user: UserDto }>('/auth/me'), api<BuyerBidItemDto[]>('/me/bids')])
      .then(([me, bids]) => {
        if (!alive) return;
        setUser(me.user);
        setItems(bids);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 401) {
          router.replace('/login?next=/buyer');
          return;
        }
        setError(e instanceof ApiError ? e.message : 'Could not load your bids.');
      });
    return () => {
      alive = false;
    };
  }, [router]);

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <h1>My bids</h1>
          <p>{user ? `Signed in as ${user.fullName}` : 'Your bidding activity.'}</p>
        </div>
        <Link href="/listings" className="btn btn-primary">
          Find a property to bid on
        </Link>
      </div>
      {error ? <Alert kind="error">{error}</Alert> : null}
      {items == null && !error ? <p className="muted">Loading your bids…</p> : null}
      {items && items.length === 0 ? (
        <div className="empty-state">
          <h2>No bids yet</h2>
          <p>When you bid on a live property, it will appear here with its current state.</p>
          <Link href="/listings" className="btn btn-primary">
            Browse live auctions
          </Link>
        </div>
      ) : null}
      {items && items.length > 0 ? (
        <div className="stack">
          {items.map((it) => (
            <div className="list-row" key={it.auctionId}>
              <div>
                <div className="row">
                  <StatusStamp status={it.status} />
                  <Link href={`/listings/${it.listingId}`}>
                    <strong>{it.listingTitle}</strong>
                  </Link>
                </div>
                <p className="small muted" style={{ margin: '6px 0 0' }}>
                  Your bid {formatMoneyPence(it.yourBidPence)}
                  {it.currentBidPence != null
                    ? ` · Current bid ${formatMoneyPence(it.currentBidPence)}`
                    : ''}
                  {it.payment ? ` · Fee ${formatMoneyPence(it.payment.amountPence)} · Pay by ${formatDateTime(it.payment.checkoutExpiresAt)}` : ''}
                </p>
              </div>
              <div className="row">
                {it.status === 'WON' ? (
                  <Link href={`/payments/${it.auctionId}`} className="btn btn-accent">
                    Pay reservation fee (example)
                  </Link>
                ) : null}
                {it.status === 'DEPOSIT_PAID' ? (
                  <Link href={`/payments/${it.auctionId}`} className="btn btn-secondary">
                    View receipt
                  </Link>
                ) : null}
                <Link href={`/listings/${it.listingId}`} className="btn btn-secondary">
                  View lot
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
