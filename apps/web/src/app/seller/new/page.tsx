import Link from 'next/link';
import { ListingForm } from '@/components/listing-form';

export const metadata = { title: 'Create a listing' };

export default function NewListingPage() {
  return (
    <div className="container" style={{ maxWidth: 880 }}>
      <p className="breadcrumb">
        <Link href="/seller">Seller dashboard</Link> / Create a listing
      </p>
      <div className="page-head">
        <div>
          <h1>Create a listing</h1>
          <p>Save a draft, then submit it for admin review. Demo data only.</p>
        </div>
      </div>
      <ListingForm />
    </div>
  );
}
