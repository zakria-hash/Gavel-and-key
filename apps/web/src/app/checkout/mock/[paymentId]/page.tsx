'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { formatMoneyPence, type PaymentDto } from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { Alert } from '@/components/auction-ui';

export default function MockCheckoutPage() {
  const params = useParams<{ paymentId: string }>();
  const router = useRouter();
  const paymentId = params.paymentId;
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [declineMessage, setDeclineMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api<PaymentDto>(`/payments/${paymentId}`)
      .then((p) => {
        if (alive) setPayment(p);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 401) {
          router.replace(`/login?next=/checkout/mock/${paymentId}`);
          return;
        }
        setError(e instanceof ApiError ? e.message : 'Could not load this checkout.');
      });
    return () => {
      alive = false;
    };
  }, [paymentId, router]);

  async function confirm(outcome: 'success' | 'decline') {
    setBusy(true);
    setError(null);
    setDeclineMessage(null);
    try {
      await api(`/payments/${paymentId}/mock-confirm`, { method: 'POST', body: { outcome } });
      router.push(`/payments/return?paymentId=${paymentId}`);
    } catch (e: unknown) {
      if (e instanceof ApiError && e.status === 402) {
        setDeclineMessage(e.message);
      } else {
        setError(e instanceof ApiError ? e.message : 'The test payment failed.');
      }
      setBusy(false);
    }
  }

  if (error && !payment) {
    return (
      <div className="container section" style={{ maxWidth: 560 }}>
        <Alert kind="error">{error}</Alert>
        <Link href="/buyer" className="btn btn-primary">
          Back to my bids
        </Link>
      </div>
    );
  }
  if (!payment) return <div className="container section">Loading demo checkout…</div>;

  return (
    <div className="auth-wrap" style={{ maxWidth: 620 }}>
      <div className="auth-card">
        <p className="small muted" style={{ marginBottom: 4 }}>
          Demo test checkout · Stripe test keys are not configured on this machine
        </p>
        <h1>Pay reservation fee (example)</h1>
        <p className="price-large" style={{ fontSize: '1.8rem' }}>
          {formatMoneyPence(payment.amountPence)}
        </p>
        <p className="small muted">
          This local page stands in for Stripe&apos;s hosted test checkout so the full journey works
          without keys. It behaves like Stripe test mode: no real money, no card data collected.
        </p>
        {declineMessage ? <Alert kind="error">{declineMessage}</Alert> : null}
        {error ? <Alert kind="error">{error}</Alert> : null}
        <div className="stack mt-4">
          <button
            type="button"
            className="btn btn-accent btn-lg btn-block"
            disabled={busy || payment.status !== 'PENDING'}
            onClick={() => void confirm('success')}
          >
            {busy ? 'Processing…' : 'Pay with test card 4242 4242 4242 4242'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            disabled={busy || payment.status !== 'PENDING'}
            onClick={() => void confirm('decline')}
          >
            Try declined test card 4000 0000 0000 0002
          </button>
          <Link href={`/payments/${payment.auctionId}`} className="btn btn-ghost btn-block">
            Cancel and return
          </Link>
        </div>
      </div>
    </div>
  );
}
