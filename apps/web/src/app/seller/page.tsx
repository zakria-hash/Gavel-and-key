'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { formatMoneyPence, type SellerListingDto } from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Alert, StatusStamp } from '@/components/auction-ui';

export default function SellerDashboard() {
  const router = useRouter();
  const [listings, setListings] = useState<SellerListingDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<SellerListingDto[]>('/seller/listings')
      .then((rows) => {
        if (alive) setListings(rows);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 401) {
          router.replace('/login?next=/seller');
          return;
        }
        if (e instanceof ApiError && e.status === 403) {
          router.replace('/forbidden');
          return;
        }
        setError(e instanceof ApiError ? e.message : 'Could not load your listings.');
      });
    return () => {
      alive = false;
    };
  }, [router]);

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <h1>Seller dashboard</h1>
          <p>Create a listing, submit it for review, and follow your auctions.</p>
        </div>
        <Link href="/seller/new" className="btn btn-primary">
          Create a listing
        </Link>
      </div>
      {error ? <Alert kind="error">{error}</Alert> : null}
      {listings == null && !error ? <p className="muted">Loading your listings…</p> : null}
      {listings && listings.length === 0 ? (
        <div className="empty-state">
          <h2>No listings yet</h2>
          <p>Create your first listing and send it for admin review.</p>
          <Link href="/seller/new" className="btn btn-primary">
            Create your first listing
          </Link>
        </div>
      ) : null}
      {listings && listings.length > 0 ? (
        <div className="stack">
          {listings.map((l) => (
            <div className="list-row" key={l.id}>
              <div>
                <div className="row">
                  <StatusStamp status={l.status} />
                  <strong>{l.title}</strong>
                </div>
                <p className="small muted" style={{ margin: '6px 0 0' }}>
                  {l.town}, {l.postcode} · Guide {formatMoneyPence(l.guidePricePence)} · Reserve{' '}
                  {formatMoneyPence(l.reservePricePence)} (private) · Auction {formatDateTime(l.auctionStartAt)} to{' '}
                  {formatDateTime(l.auctionEndAt)}
                </p>
                {l.status === 'REJECTED' && l.rejectionReason ? (
                  <Alert kind="error">
                    Rejected by admin: {l.rejectionReason}. You can edit the listing and resubmit.
                  </Alert>
                ) : null}
                {l.status === 'PENDING_REVIEW' ? (
                  <p className="small muted" style={{ margin: '6px 0 0' }}>
                    Waiting for admin review. Editing is locked until the admin decides.
                  </p>
                ) : null}
                {l.auction && l.auction.status === 'ENDED_SOLD' ? (
                  <p className="small" style={{ margin: '6px 0 0' }}>
                    Sold for {formatMoneyPence(l.auction.currentBidPence ?? 0)}.
                  </p>
                ) : null}
                {l.auction && l.auction.status === 'ENDED_UNSOLD' ? (
                  <p className="small muted" style={{ margin: '6px 0 0' }}>
                    Ended unsold — the reserve was not met.
                  </p>
                ) : null}
              </div>
              <div className="row">
                {l.status === 'DRAFT' || l.status === 'REJECTED' ? (
                  <>
                    <Link href={`/seller/${l.id}/edit`} className="btn btn-secondary">
                      Edit listing
                    </Link>
                  </>
                ) : null}
                {l.status === 'PUBLISHED' ? (
                  <Link href={`/listings/${l.id}`} className="btn btn-secondary">
                    View public page
                  </Link>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
