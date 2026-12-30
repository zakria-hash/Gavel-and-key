import { Suspense } from 'react';
import { ResultsClient } from './results-client';

export const metadata = { title: 'Past results' };

export default function ResultsPage() {
  return (
    <Suspense fallback={<div className="container section">Loading results…</div>}>
      <ResultsClient />
    </Suspense>
  );
}
