'use client';

import Link from 'next/link';
import { formatMoneyPence, type PublicListingDto } from '@auction/contracts';
import { PROPERTY_TYPE_LABELS, TENURE_LABELS } from '@/lib/format';
import { LotPlate, StatusStamp } from './auction-ui';
import { SaleroomClock } from './saleroom-clock';

export function ListingCard({ listing }: { listing: PublicListingDto }) {
  const image = listing.imageUrls[0] ?? '';
  return (
    <article className="listing-card">
      <div className="media">
        {image ? (
          <img src={image} alt={`${listing.title}, ${listing.town}`} loading="lazy" />
        ) : null}
        <LotPlate lotNumber={listing.lotNumber} />
      </div>
      <div className="body">
        <div className="top-row">
          <StatusStamp status={listing.status} />
          <span className="small muted tnum">Lot {listing.lotNumber}</span>
        </div>
        <h3 className="title">
          <Link href={`/listings/${listing.id}`}>{listing.title}</Link>
        </h3>
        <p className="addr">
          {listing.town}, {listing.postcode}
        </p>
        <ul className="meta">
          <li>{PROPERTY_TYPE_LABELS[listing.propertyType] ?? listing.propertyType}</li>
          <li>
            {listing.bedrooms} {listing.bedrooms === 1 ? 'bed' : 'beds'}
          </li>
          <li>{TENURE_LABELS[listing.tenure] ?? listing.tenure}</li>
        </ul>
        <div className="price-block">
          <div className="price-label">Guide price</div>
          <div className="price">{formatMoneyPence(listing.guidePricePence)}</div>
          <p className="muted small" style={{ margin: '2px 0 0' }}>
            Starting bid {formatMoneyPence(listing.startingBidPence)}
          </p>
          <p className="fee-line">plus buyer reservation fee (example)</p>
          <div className="clock-row">
            <SaleroomClock
              endAt={listing.auction.endAt}
              startAt={listing.auction.startAt}
              serverNow={listing.auction.serverNow}
              auctionStatus={listing.auction.status}
              size="small"
            />
          </div>
        </div>
      </div>
    </article>
  );
}
