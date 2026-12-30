'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatMoneyPence, parsePoundsToPence, reservationFeePence } from '@auction/contracts';

export default function FeesPage() {
  const [priceText, setPriceText] = useState('350000');
  const pricePence = parsePoundsToPence(priceText);
  const feePence = pricePence != null ? reservationFeePence(pricePence) : null;

  return (
    <div className="container section" style={{ maxWidth: 820 }}>
      <p className="breadcrumb">
        <Link href="/">Home</Link> / Fee calculator
      </p>
      <span className="eyebrow" style={{ display: 'inline-block', marginBottom: 4 }}>
        Fee calculator
      </span>
      <h1>Know your numbers first</h1>
      <p className="muted">
        Enter an expected winning bid to see the example buyer reservation fee. Example only — not a
        final business fee.
      </p>
      <div className="fee-notice">
        <strong>Fees and charges</strong>A buyer reservation fee (example) of 4.8% of the winning bid including VAT,
        minimum £6,000, applies. Example only — not final.
      </div>

      <div className="card" style={{ padding: 20, marginTop: 20, background: 'var(--color-surface)' }}>
        <div className="field">
          <label htmlFor="fee-price">Winning bid (£)</label>
          <input
            id="fee-price"
            className="input"
            type="text"
            inputMode="numeric"
            value={priceText}
            onChange={(e) => setPriceText(e.target.value)}
            aria-describedby="fee-help"
          />
          <span id="fee-help" className="help">
            For example 350000 for £350,000.
          </span>
        </div>
        {pricePence == null ? (
          <p className="error-text" role="alert">
            Enter a valid price in pounds, greater than zero.
          </p>
        ) : (
          <dl className="fee-results" aria-live="polite">
            <div className="slip-row">
              <dt>Winning bid</dt>
              <dd>{formatMoneyPence(pricePence)}</dd>
            </div>
            <div className="slip-row">
              <dt>Buyer reservation fee (example)</dt>
              <dd>{formatMoneyPence(feePence ?? 0)}</dd>
            </div>
            <div className="slip-row total">
              <dt>Total to pay after winning</dt>
              <dd>{formatMoneyPence(pricePence + (feePence ?? 0))}</dd>
            </div>
          </dl>
        )}
        <p className="small muted" style={{ marginTop: 12 }}>
          The calculator shows the buyer side only. Seller fees are not part of this demo. The fee is
          worked out on the server when an auction ends, never by the browser. Payment uses Stripe
          test mode only (or a local demo test checkout when no Stripe test keys are set).
        </p>
      </div>

      <p className="small muted" style={{ marginTop: 16 }}>
        This is a demo site. The fee above is a placeholder to show how a fee is displayed next to
        the guide price and before a bid is confirmed. It is not a real business fee. In a real sale,
        the fee would be confirmed in writing before any bid, with no hidden charges.
      </p>
      <div className="row" style={{ marginTop: 16 }}>
        <Link href="/listings" className="btn btn-primary">
          Browse auctions
        </Link>
        <Link href="/how-it-works" className="btn btn-secondary">
          How auctions work
        </Link>
      </div>
    </div>
  );
}
