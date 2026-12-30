'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ListingForm } from '@/components/listing-form';

export default function EditListingPage() {
  const params = useParams<{ id: string }>();
  return (
    <div className="container" style={{ maxWidth: 880 }}>
      <p className="breadcrumb">
        <Link href="/seller">Seller dashboard</Link> / Edit listing
      </p>
      <div className="page-head">
        <div>
          <h1>Edit listing</h1>
          <p>You can edit a draft or a rejected listing, then resubmit it for review.</p>
        </div>
      </div>
      <ListingForm listingId={params.id} />
    </div>
  );
}
