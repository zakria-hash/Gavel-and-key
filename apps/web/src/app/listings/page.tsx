import { Suspense } from 'react';
import { ListingsClient } from './listings-client';

export const metadata = { title: 'Property auctions' };

export default function ListingsPage() {
  return (
    <Suspense fallback={<div className="container section">Loading listings…</div>}>
      <ListingsClient />
    </Suspense>
  );
}
