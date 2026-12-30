'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import {
  formatMoneyPence,
  reservationFeePence,
  type BuyerBidItemDto,
  type PaymentDto,
} from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Alert } from '@/components/auction-ui';

function PaymentContent() {
  const params = useParams<{ auctionId: string }>();
  const searchParams = useSearchParams();
  const auctionId = params.auctionId;
  const cancelled = searchParams.get('status') === 'cancelled';
  const [item, setItem] = useState<BuyerBidItemDto | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const items = await api<BuyerBidItemDto[]>('/me/bids');
      const found = items.find((i) => i.auctionId === auctionId) ?? null;
      setItem(found);
    } catch (e: unknown) {
      if (e instanceof ApiError && e.status === 401) {
        window.location.href = `/login?next=/payments/${auctionId}`;
        return;
      }
      setError(e instanceof ApiError ? e.message : 'Could not load this payment.');
    }
  }, [auctionId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const p = await api<PaymentDto>(`/payments/checkout/${auctionId}`, { method: 'POST' });
      if (p.checkoutUrl) {
        window.location.assign(p.checkoutUrl);
      } else {
        setError('Checkout could not be started. Please try again.');
        setBusy(false);
      }
    } catch (e: unknown) {
      if (e instanceof ApiError) {
        if (e.status === 409) {
          await load();
          setError(null);
        } else {
          setError(e.message);
        }
      } else {
        setError('Could not start the payment.');
      }
      setBusy(false);
    }
  }

  if (item === undefined && !error) {
    return <div className="container section">Loading payment…</div>;
  }
  if (error && !item) {
    return (
      <div className="container section">
        <Alert kind="error">{error}</Alert>
        <Link href="/buyer" className="btn btn-primary">
          Back to my bids
        </Link>
      </div>
    );
  }
  if (!item) {
    return (
      <div className="container section" style={{ maxWidth: 640 }}>
        <h1>No payment is due</h1>
        <p>There is no reservation fee due for this auction on your account.</p>
        <Link href="/buyer" className="btn btn-primary">
          Back to my bids
        </Link>
      </div>
    );
  }

  const feePence = item.payment?.amountPence ?? reservationFeePence(item.yourBidPence);
  const paid = item.payment?.status === 'PAID' || item.status === 'DEPOSIT_PAID';
  const expired = item.payment?.status === 'EXPIRED';

  return (
    <div className="container" style={{ maxWidth: 720 }}>
      <p className="breadcrumb">
        <Link href="/buyer">My bids</Link> / Reservation fee
      </p>
      <h1>Buyer reservation fee (example)</h1>
      {cancelled ? (
        <Alert kind="warning">
          Checkout was cancelled. No money was taken. You can try again before the deadline.
        </Alert>
      ) : null}
      {error ? <Alert kind="error">{error}</Alert> : null}

      <div className="card" style={{ padding: 16 }}>
        <div className="slip-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--color-line)' }}>
          <span className="muted">Lot</span>
          <strong>{item.listingTitle}</strong>
        </div>
        <div className="slip-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--color-line)' }}>
          <span className="muted">Winning bid</span>
          <strong className="tnum">{formatMoneyPence(item.yourBidPence)}</strong>
        </div>
        <div className="slip-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--color-line)' }}>
          <span className="muted">Amount due now (example)</span>
          <strong className="tnum">{formatMoneyPence(feePence)}</strong>
        </div>
        {item.payment ? (
          <div className="slip-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0' }}>
            <span className="muted">Pay by</span>
            <strong>{formatDateTime(item.payment.checkoutExpiresAt)}</strong>
          </div>
        ) : null}
      </div>

      <div className="fee-notice mt-4">
        <strong>Example only — not final. Test mode only.</strong>
        This is a demo reservation fee. No real money is taken. With Stripe test keys configured,
        you would pay on Stripe&apos;s hosted checkout page using test card 4242 4242 4242 4242.
      </div>

      {paid ? (
        <Alert kind="success">
          <strong>Deposit paid.</strong> Your reservation fee is marked as paid (test mode). Paid at{' '}
          {item.payment?.paidAt ? formatDateTime(item.payment.paidAt) : '—'}.
        </Alert>
      ) : expired ? (
        <Alert kind="error">
          The 24-hour payment window has closed. The winner did not pay the deposit (demo).
        </Alert>
      ) : (
        <button type="button" className="btn btn-accent btn-lg" disabled={busy} onClick={() => void pay()}>
          {busy ? 'Opening checkout…' : `Pay ${formatMoneyPence(feePence)} (test mode)`}
        </button>
      )}

      <p className="small muted mt-4">
        <Link href={`/listings/${item.listingId}`}>Back to the lot</Link> ·{' '}
        <Link href="/fees">Fees explained</Link>
      </p>
    </div>
  );
}

export default function PaymentPage() {
  return (
    <Suspense fallback={<div className="container section">Loading payment…</div>}>
      <PaymentContent />
    </Suspense>
  );
}
