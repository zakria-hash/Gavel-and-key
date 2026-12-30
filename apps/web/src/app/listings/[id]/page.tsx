'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  formatMoneyPence,
  type PublicListingDto,
  type UserDto,
} from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { formatDateTime, PROPERTY_TYPE_LABELS, TENURE_LABELS } from '@/lib/format';
import { Alert, FeeNotice, LotPlate, StatusStamp } from '@/components/auction-ui';
import { SaleroomClock } from '@/components/saleroom-clock';
import { BidPanel } from '@/components/bid-panel';

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [listing, setListing] = useState<PublicListingDto | null>(null);
  const [user, setUser] = useState<UserDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const l = await api<PublicListingDto>(`/listings/${id}`);
      setListing(l);
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof ApiError ? e.message : 'Could not load this property.');
    }
  }, [id]);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api<PublicListingDto>(`/listings/${id}`),
      api<{ user: UserDto }>('/auth/me').catch(() => ({ user: null as UserDto | null })),
    ])
      .then(([l, me]) => {
        if (!alive) return;
        setListing(l);
        setUser(me.user);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load this property.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    if (!listing) return;
    if (listing.status !== 'LIVE' && listing.status !== 'UPCOMING') return;
    const timer = window.setInterval(() => {
      void refresh();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [listing, refresh]);

  if (loading) {
    return <div className="container section">Loading property…</div>;
  }
  if (error || !listing) {
    return (
      <div className="container section">
        <Alert kind="error">{error ?? 'Property not found.'}</Alert>
        <Link href="/listings" className="btn btn-primary">
          Back to listings
        </Link>
      </div>
    );
  }

  const image = listing.imageUrls[0] ?? '';
  const a = listing.auction;
  const ended = listing.status === 'ENDED_SOLD' || listing.status === 'ENDED_UNSOLD';

  return (
    <div className="container">
      <p className="breadcrumb">
        <Link href="/listings">Property auctions</Link> / Lot {listing.lotNumber}
      </p>
      <div className="detail-layout" style={{ paddingBottom: 96 }}>
        <div>
          {image ? (
            <img className="gallery-main" src={image} alt={`${listing.title}, ${listing.town}`} />
          ) : null}

          <div className="detail-header mt-4">
            <div className="badges">
              <LotPlate lotNumber={listing.lotNumber} />
              <StatusStamp status={listing.status} />
              <SaleroomClock
                endAt={a.endAt}
                startAt={a.startAt}
                serverNow={a.serverNow}
                auctionStatus={a.status}
                size="small"
              />
            </div>
            <h1 style={{ margin: 0 }}>{listing.title}</h1>
            <p className="muted" style={{ margin: 0 }}>
              {listing.addressLine1}, {listing.town}, {listing.postcode}
            </p>
          </div>

          <div>
            <div className="small muted">Guide price</div>
            <p className="price-large">{formatMoneyPence(listing.guidePricePence)}</p>
            <p className="muted small" style={{ margin: '2px 0 0' }}>
              Starting bid {formatMoneyPence(listing.startingBidPence)}
            </p>
          </div>
          <FeeNotice />

          <h2 className="mt-6">Sale particulars</h2>
          <dl className="particulars">
            <div>
              <dt>Property type</dt>
              <dd>{PROPERTY_TYPE_LABELS[listing.propertyType] ?? listing.propertyType}</dd>
            </div>
            <div>
              <dt>Bedrooms</dt>
              <dd>{listing.bedrooms}</dd>
            </div>
            <div>
              <dt>Tenure</dt>
              <dd>{TENURE_LABELS[listing.tenure] ?? listing.tenure}</dd>
            </div>
            <div>
              <dt>EPC rating</dt>
              <dd>{listing.epcRating ?? 'Not provided'}</dd>
            </div>
            <div>
              <dt>Lot number</dt>
              <dd>{listing.lotNumber}</dd>
            </div>
            <div>
              <dt>Auction ends</dt>
              <dd>{formatDateTime(a.endAt)}</dd>
            </div>
          </dl>

          <h2>Description</h2>
          <p style={{ maxWidth: '68ch' }}>{listing.description}</p>
          <p className="small muted">
            Material information: this is demo information for a sample property. It is not an offer
            or a contract. In a real sale the seller would provide verified property information.
          </p>

          <h2 className="mt-6">Auction rules</h2>
          <ul className="small" style={{ maxWidth: '68ch', paddingLeft: 18 }}>
            <li>The highest bid at the end wins, but only if the reserve price is met.</li>
            <li>The reserve price is hidden. The page shows whether it has been met.</li>
            <li>
              Bids must be at least the current bid plus the bid step, and must sit on the step grid
              from the starting bid.
            </li>
            <li>
              A bid in the last 2 minutes extends the end time to 2 minutes after that bid. The
              clock resets each time.
            </li>
            <li>
              The winner pays the buyer reservation fee (example) within 24 hours. Test payments
              only.
            </li>
          </ul>

          <h2 className="mt-6">Bid history</h2>
          {listing.bids.length === 0 ? (
            <p className="muted">
              {ended
                ? 'No bids were placed on this lot.'
                : `No bids yet. Be the first to bid at ${formatMoneyPence(a.startingBidPence)}.`}
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <caption className="sr-only">Bid history, newest first</caption>
                <thead>
                  <tr>
                    <th scope="col">Bidder</th>
                    <th scope="col" className="num">
                      Amount
                    </th>
                    <th scope="col">Time</th>
                    <th scope="col">State</th>
                  </tr>
                </thead>
                <tbody>
                  {listing.bids.map((b) => (
                    <tr key={b.id}>
                      <td>{b.bidderName}</td>
                      <td className="num">{formatMoneyPence(b.amountPence)}</td>
                      <td>{formatDateTime(b.createdAt)}</td>
                      <td>{b.status === 'LEADING' ? 'Leading bid' : 'Outbid'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <BidPanel listing={listing} user={user} onRefresh={refresh} />
      </div>
    </div>
  );
}
