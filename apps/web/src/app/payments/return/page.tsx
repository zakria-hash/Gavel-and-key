'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { formatMoneyPence, type PaymentDto } from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Alert } from '@/components/auction-ui';

function ReturnContent() {
  const searchParams = useSearchParams();
  const paymentId = searchParams.get('paymentId');
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  const check = useCallback(async () => {
    if (!paymentId) {
      setError('Missing payment reference.');
      return;
    }
    try {
      const p = await api<PaymentDto>(`/payments/${paymentId}`);
      setPayment(p);
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof ApiError ? e.message : 'Could not check the payment.');
    }
  }, [paymentId]);

  useEffect(() => {
    void check();
  }, [check]);

  useEffect(() => {
    if (!payment || payment.status !== 'PENDING') return;
    if (tries >= 15) return;
    const t = window.setTimeout(() => {
      setTries((n) => n + 1);
      void check();
    }, 2000);
    return () => window.clearTimeout(t);
  }, [payment, tries, check]);

  if (error && !payment) {
    return (
      <div className="container section" style={{ maxWidth: 640 }}>
        <Alert kind="error">{error}</Alert>
        <Link href="/buyer" className="btn btn-primary">
          Back to my bids
        </Link>
      </div>
    );
  }
  if (!payment) {
    return <div className="container section">Checking your payment…</div>;
  }

  const paid = payment.status === 'PAID';
  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <h1>{paid ? 'Deposit paid' : 'Payment processing'}</h1>
      {paid ? (
        <Alert kind="success">
          <strong>{formatMoneyPence(payment.amountPence)} paid (test mode).</strong>
          {payment.paidAt ? ` Paid at ${formatDateTime(payment.paidAt)}.` : ''} This completes the
          demo journey. No real money was taken.
        </Alert>
      ) : (
        <Alert kind="info">
          We are waiting for the payment confirmation. This page refreshes automatically. You can
          also refresh it in a few seconds.
        </Alert>
      )}
      <div className="row mt-4">
        <button type="button" className="btn btn-primary" onClick={() => void check()}>
          Refresh status
        </button>
        <Link href="/buyer" className="btn btn-secondary">
          Back to my bids
        </Link>
      </div>
      <p className="small muted mt-4">
        Payment reference: <span className="tnum">{payment.id}</span>
      </p>
    </div>
  );
}

export default function PaymentReturnPage() {
  return (
    <Suspense fallback={<div className="container section">Checking your payment…</div>}>
      <ReturnContent />
    </Suspense>
  );
}
