'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  formatMoneyPence,
  parsePoundsToPence,
  reservationFeePence,
  type PublicListingDto,
  type UserDto,
} from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { Alert, FeeNotice, LotPlate, StatusStamp } from './auction-ui';
import { SaleroomClock } from './saleroom-clock';

interface Props {
  listing: PublicListingDto;
  user: UserDto | null;
  onRefresh: () => Promise<void>;
}

export function BidPanel({ listing, user, onRefresh }: Props) {
  const router = useRouter();
  const auction = listing.auction;
  const live = listing.status === 'LIVE';
  const ended = listing.status === 'ENDED_SOLD' || listing.status === 'ENDED_UNSOLD';
  const isWinner = ended && listing.status === 'ENDED_SOLD' && user != null && auction.winningBidderId === user.id;
  const canBid = live && user?.role === 'BUYER';

  const [amountText, setAmountText] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingPence, setPendingPence] = useState<number | null>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLDialogElement>(null);

  const minimum = auction.minimumBidPence;
  const step = auction.bidStepPence;

  useEffect(() => {
    if (!live) {
      setAmountText('');
      setFieldError(null);
    }
  }, [live]);

  function openConfirm() {
    setError(null);
    setSuccess(null);
    setFieldError(null);
    const pence = parsePoundsToPence(amountText);
    if (pence == null) {
      setFieldError('Enter a bid amount in pounds, for example 151000 or 151000.50.');
      return;
    }
    if (pence < minimum) {
      setFieldError(`Enter at least ${formatMoneyPence(minimum)}.`);
      return;
    }
    if ((pence - auction.startingBidPence) % step !== 0) {
      setFieldError(
        `Bids go up in steps of ${formatMoneyPence(step)} from the starting bid. The minimum acceptable bid is ${formatMoneyPence(minimum)}.`,
      );
      return;
    }
    setPendingPence(pence);
    confirmRef.current?.showModal();
  }

  async function confirmBid() {
    if (pendingPence == null) return;
    setBusy(true);
    confirmRef.current?.close();
    try {
      await api(`/auctions/${auction.id}/bids`, {
        method: 'POST',
        body: { amountPence: pendingPence },
      });
      setSuccess(`You are the leading bidder at ${formatMoneyPence(pendingPence)}.`);
      setAmountText('');
      setPendingPence(null);
    } catch (e: unknown) {
      if (e instanceof ApiError) {
        setError(e.message);
        if (e.fields?.amountPence) setFieldError(e.fields.amountPence);
      } else {
        setError('Could not place the bid. Please try again.');
      }
    } finally {
      setBusy(false);
      await onRefresh();
    }
  }

  function nudge(direction: 1 | -1) {
    setFieldError(null);
    const current = parsePoundsToPence(amountText);
    let next: number;
    if (current == null) next = minimum;
    else if (direction === 1) next = Math.max(minimum, current + step);
    else next = Math.max(minimum, current - step);
    setAmountText(String(next / 100));
  }

  const bidBlock = (
    <>
      {error ? <Alert kind="error">{error}</Alert> : null}
      {success ? <Alert kind="success">{success}</Alert> : null}
      {canBid ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            openConfirm();
          }}
          noValidate
        >
          <div className="field">
            <label htmlFor={`bid-amount-${auction.id}`}>Your bid in pounds (£)</label>
            <div className="bid-amount-row">
              <button type="button" className="btn btn-secondary" onClick={() => nudge(-1)} aria-label="Decrease bid by one step">
                −
              </button>
              <div className="money-input">
                <span aria-hidden="true">£</span>
                <input
                  id={`bid-amount-${auction.id}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  placeholder={String(minimum / 100)}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={`bid-help-${auction.id}${fieldError ? ` bid-err-${auction.id}` : ''}`}
                />
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => nudge(1)} aria-label="Increase bid by one step">
                +
              </button>
            </div>
            <span id={`bid-help-${auction.id}`} className="help">
              Minimum bid {formatMoneyPence(minimum)}. Bids rise in steps of {formatMoneyPence(step)}.
            </span>
            {fieldError ? (
              <span id={`bid-err-${auction.id}`} className="error-text" role="alert">
                {fieldError}
              </span>
            ) : null}
          </div>
          <button type="submit" className="btn btn-accent btn-lg btn-block" disabled={busy}>
            {busy ? 'Placing bid…' : 'Place bid'}
          </button>
        </form>
      ) : null}
    </>
  );

  return (
    <>
      <aside className="bid-panel bid-panel-inline" aria-label="Bid panel">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <LotPlate lotNumber={listing.lotNumber} />
          <StatusStamp status={listing.status} />
        </div>
        <p className="muted small" style={{ marginBottom: 4 }}>
          {listing.title}
        </p>
        <div className="slip-row">
          <span className="label">Guide price</span>
          <span className="value">{formatMoneyPence(listing.guidePricePence)}</span>
        </div>
        <div className="slip-row">
          <span className="label">{auction.currentBidPence == null ? 'Starting bid' : 'Current bid'}</span>
          <span className="big-value">
            {formatMoneyPence(auction.currentBidPence ?? auction.startingBidPence)}
          </span>
        </div>
        <div className="slip-row">
          <span className="label">Bids</span>
          <span className="value tnum">{listing.bids.length}</span>
        </div>
        <div className="slip-row">
          <span className="label">Reserve</span>
          <span>
            <span className={`stamp ${auction.reserveMet ? 'stamp-sold' : 'stamp-unsold'}`}>
              {auction.reserveMet ? 'Reserve met' : 'Reserve not met'}
            </span>
          </span>
        </div>
        <div className="slip-row">
          <span className="label">{live ? 'Time left' : 'Auction'}</span>
          <SaleroomClock
            endAt={auction.endAt}
            startAt={auction.startAt}
            serverNow={auction.serverNow}
            auctionStatus={auction.status}
          />
        </div>
        <FeeNotice />

        {ended ? (
          <div className="mt-4">
            {listing.status === 'ENDED_SOLD' ? (
              <Alert kind="success">
                <strong>Sold</strong> for {formatMoneyPence(listing.winningBidPence ?? 0)}.
                {isWinner ? ' You won this lot.' : ''}
              </Alert>
            ) : (
              <Alert kind="warning">
                <strong>Unsold.</strong> The reserve was not met.
              </Alert>
            )}
            {isWinner ? (
              <Link href={`/payments/${auction.id}`} className="btn btn-accent btn-lg btn-block">
                Pay reservation fee (example)
              </Link>
            ) : null}
            {!user ? (
              <p className="small muted">
                <Link href={`/login?next=/listings/${listing.id}`}>Sign in</Link> to see if you won.
              </p>
            ) : null}
          </div>
        ) : !live ? (
          <Alert kind="info">
            Bidding opens when the auction starts. The clock shows when it begins.
          </Alert>
        ) : !user ? (
          <Link href={`/login?next=/listings/${listing.id}`} className="btn btn-primary btn-lg btn-block">
            Sign in to bid
          </Link>
        ) : user.role !== 'BUYER' ? (
          <Alert kind="info">
            {user.role === 'SELLER'
              ? 'Seller accounts cannot bid on properties in this demo.'
              : 'Admin accounts cannot bid.'}
          </Alert>
        ) : (
          bidBlock
        )}
      </aside>

      {live ? (
        <div className="sticky-mobile-bar">
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <div>
              <div className="small muted">
                {auction.currentBidPence == null ? 'Starting bid' : 'Current bid'}
              </div>
              <strong className="tnum">
                {formatMoneyPence(auction.currentBidPence ?? auction.startingBidPence)}
              </strong>
            </div>
            {canBid ? (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => {
                  setError(null);
                  sheetRef.current?.showModal();
                }}
              >
                Place bid
              </button>
            ) : !user ? (
              <Link href={`/login?next=/listings/${listing.id}`} className="btn btn-primary">
                Sign in to bid
              </Link>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => router.refresh()}>
                View details
              </button>
            )}
          </div>
        </div>
      ) : null}

      <dialog ref={sheetRef} className="modal" aria-labelledby="sheet-title">
        <div className="modal-body">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 id="sheet-title" style={{ margin: 0 }}>
              Place your bid
            </h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => sheetRef.current?.close()}>
              Close
            </button>
          </div>
          <p className="small muted">
            {listing.title} · Minimum {formatMoneyPence(minimum)}
          </p>
          {bidBlock}
          <div className="row mt-4" style={{ justifyContent: 'space-between' }}>
            <a href="#main" className="small">
              Back to lot details
            </a>
          </div>
          <div className="sr-only" aria-live="polite">
            {success ?? ''}
          </div>
        </div>
      </dialog>

      <dialog ref={confirmRef} className="modal" aria-labelledby="confirm-title">
        <div className="modal-body">
          <h2 id="confirm-title">Confirm your bid</h2>
          {pendingPence != null ? (
            <>
              <div className="slip-row">
                <span className="label">Your bid</span>
                <strong className="tnum">{formatMoneyPence(pendingPence)}</strong>
              </div>
              <div className="slip-row">
                <span className="label">Buyer reservation fee (example)</span>
                <strong className="tnum">{formatMoneyPence(reservationFeePence(pendingPence))}</strong>
              </div>
              <div className="slip-row">
                <span className="label">Total if you win (test mode)</span>
                <strong className="tnum">
                  {formatMoneyPence(pendingPence + reservationFeePence(pendingPence))}
                </strong>
              </div>
              <p className="small muted mt-4">
                A bid is a commitment in a real auction. Demo rules: bids cannot be withdrawn; a bid
                in the last 2 minutes adds 2 minutes to the clock. No real money is taken.
              </p>
            </>
          ) : null}
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => confirmRef.current?.close()}>
              Cancel
            </button>
            <button type="button" className="btn btn-accent" onClick={() => void confirmBid()} disabled={busy}>
              {busy ? 'Placing bid…' : 'Confirm bid'}
            </button>
          </div>
        </div>
      </dialog>

      <p className="small muted mt-4">
        <Link href={`/login?next=/listings/${listing.id}`}>Sign in</Link> ·{' '}
        <Link href="/fees">Fees explained</Link>
      </p>
    </>
  );
}
