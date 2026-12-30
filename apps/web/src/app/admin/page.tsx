'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatMoneyPence,
  type AdminListingDto,
  type AuditLogDto,
} from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { formatDateTime, PROPERTY_TYPE_LABELS } from '@/lib/format';
import { Alert, StatusStamp } from '@/components/auction-ui';

type Tab = 'PENDING_REVIEW' | 'PUBLISHED' | 'AUDIT';

interface AuditResponse {
  total: number;
  page: number;
  pageSize: number;
  items: AuditLogDto[];
}

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('PENDING_REVIEW');
  const [rows, setRows] = useState<AdminListingDto[] | null>(null);
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [auditAction, setAuditAction] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const rejectRef = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      if (tab === 'AUDIT') {
        const qs = auditAction ? `?action=${encodeURIComponent(auditAction)}` : '';
        setAudit(await api<AuditResponse>(`/admin/audit${qs}`));
      } else {
        setRows(await api<AdminListingDto[]>(`/admin/listings?status=${tab}`));
      }
    } catch (e: unknown) {
      if (e instanceof ApiError && e.status === 401) {
        router.replace('/login?next=/admin');
        return;
      }
      if (e instanceof ApiError && e.status === 403) {
        router.replace('/forbidden');
        return;
      }
      setError(e instanceof ApiError ? e.message : 'Could not load admin data.');
    }
  }, [tab, auditAction, router]);

  useEffect(() => {
    setRows(null);
    setAudit(null);
    void load();
  }, [load]);

  async function approve(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      await api(`/admin/listings/${id}/approve`, { method: 'POST' });
      setMessage('Listing approved. A lot number was assigned and the auction is scheduled.');
      await load();
    } catch (e: unknown) {
      setError(e instanceof ApiError ? e.message : 'Could not approve the listing.');
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function reject() {
    if (!rejectId) return;
    setRejectError(null);
    if (rejectReason.trim().length < 3) {
      setRejectError('Enter a short reason (at least 3 characters) so the seller knows what to fix.');
      return;
    }
    setBusyId(rejectId);
    try {
      await api(`/admin/listings/${rejectId}/reject`, {
        method: 'POST',
        body: { reason: rejectReason.trim() },
      });
      rejectRef.current?.close();
      setRejectId(null);
      setRejectReason('');
      setMessage('Listing rejected. The seller can see the reason.');
      await load();
    } catch (e: unknown) {
      setRejectError(e instanceof ApiError ? e.message : 'Could not reject the listing.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <h1>Admin</h1>
          <p>Review listings, check bids and read the audit log.</p>
        </div>
        <div className="row" role="tablist" aria-label="Admin sections">
          {(
            [
              ['PENDING_REVIEW', 'In review'],
              ['PUBLISHED', 'Published'],
              ['AUDIT', 'Audit log'],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`btn ${tab === key ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {message ? <Alert kind="success">{message}</Alert> : null}
      {error ? <Alert kind="error">{error}</Alert> : null}

      {tab !== 'AUDIT' ? (
        <>
          {rows == null ? <p className="muted">Loading…</p> : null}
          {rows && rows.length === 0 ? (
            <div className="empty-state">
              <h2>{tab === 'PENDING_REVIEW' ? 'Nothing to review' : 'No published listings'}</h2>
              <p>
                {tab === 'PENDING_REVIEW'
                  ? 'When a seller submits a listing, it appears here for approval.'
                  : 'Approved listings will appear here.'}
              </p>
            </div>
          ) : null}
          <div className="stack">
            {(rows ?? []).map((l) => (
              <article className="card" key={l.id} style={{ padding: 16 }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'start' }}>
                  <div>
                    <div className="row">
                      <StatusStamp status={l.status} />
                      <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{l.title}</h2>
                    </div>
                    <p className="small muted" style={{ margin: '6px 0' }}>
                      Seller: {l.sellerName} ({l.sellerEmail}) · {l.addressLine1}, {l.town},{' '}
                      {l.postcode} · {PROPERTY_TYPE_LABELS[l.propertyType] ?? l.propertyType} ·{' '}
                      {l.bedrooms} beds
                    </p>
                    <p className="small" style={{ margin: '6px 0' }}>
                      Guide {formatMoneyPence(l.guidePricePence)} · Starting bid{' '}
                      {formatMoneyPence(l.startingBidPence)} · Reserve{' '}
                      {formatMoneyPence(l.reservePricePence)} (private) · Step{' '}
                      {formatMoneyPence(l.bidStepPence)}
                    </p>
                    <p className="small muted" style={{ margin: '6px 0' }}>
                      Auction: {formatDateTime(l.auctionStartAt)} to {formatDateTime(l.auctionEndAt)}
                      {l.lotNumber ? ` · Lot ${l.lotNumber}` : ''}
                      {l.auction ? ` · Current bid ${formatMoneyPence(l.auction.currentBidPence ?? l.auction.startingBidPence)}` : ''}
                    </p>
                    <p className="small" style={{ margin: '8px 0', maxWidth: '75ch' }}>
                      {l.description}
                    </p>
                    {l.status === 'PENDING_REVIEW' ? (
                      <div className="row mt-4">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyId === l.id}
                          onClick={() => void approve(l.id)}
                        >
                          {busyId === l.id ? 'Working…' : 'Approve listing'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          disabled={busyId === l.id}
                          onClick={() => {
                            setRejectId(l.id);
                            setRejectReason('');
                            setRejectError(null);
                            rejectRef.current?.showModal();
                          }}
                        >
                          Reject…
                        </button>
                      </div>
                    ) : null}
                    {l.status === 'PUBLISHED' ? (
                      <p className="small" style={{ marginTop: 8 }}>
                        <Link href={`/listings/${l.id}`}>View public page</Link>
                      </p>
                    ) : null}
                  </div>
                  {l.imageUrls[0] ? (
                    <img
                      src={l.imageUrls[0]}
                      alt={`${l.title}, ${l.town}`}
                      style={{ width: 180, height: 135, objectFit: 'cover', borderRadius: 4, border: '1px solid var(--color-line)' }}
                    />
                  ) : null}
                </div>

                {tab === 'PUBLISHED' ? (
                  <>
                    <h3 className="mt-4" style={{ fontSize: '1rem' }}>
                      Bids ({l.bids.length})
                    </h3>
                    {l.bids.length === 0 ? (
                      <p className="small muted">No bids yet.</p>
                    ) : (
                      <div className="table-wrap">
                        <table className="data">
                          <thead>
                            <tr>
                              <th scope="col">Bidder</th>
                              <th scope="col">Email</th>
                              <th scope="col" className="num">
                                Amount
                              </th>
                              <th scope="col">Time</th>
                              <th scope="col">State</th>
                            </tr>
                          </thead>
                          <tbody>
                            {l.bids.map((b) => (
                              <tr key={b.id}>
                                <td>{b.bidderName}</td>
                                <td>{b.bidderEmail}</td>
                                <td className="num">{formatMoneyPence(b.amountPence)}</td>
                                <td>{formatDateTime(b.createdAt)}</td>
                                <td>{b.status === 'LEADING' ? 'Leading' : 'Outbid'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                ) : null}
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          <form
            className="row mb-4"
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
          >
            <label htmlFor="audit-action" className="small">
              Filter by action
            </label>
            <select
              id="audit-action"
              className="select"
              style={{ width: 'auto' }}
              value={auditAction}
              onChange={(e) => setAuditAction(e.target.value)}
            >
              <option value="">All actions</option>
              <option value="listing.approved">listing.approved</option>
              <option value="listing.rejected">listing.rejected</option>
              <option value="bid.placed">bid.placed</option>
              <option value="auction.ended_sold">auction.ended_sold</option>
              <option value="auction.ended_unsold">auction.ended_unsold</option>
              <option value="payment.paid">payment.paid</option>
              <option value="payment.expired">payment.expired</option>
            </select>
            <button type="submit" className="btn btn-secondary">
              Apply
            </button>
          </form>
          {audit == null ? <p className="muted">Loading audit log…</p> : null}
          {audit && audit.items.length === 0 ? (
            <div className="empty-state">
              <h2>No audit entries</h2>
              <p>Approvals, rejections, bids, auction results and payments appear here.</p>
            </div>
          ) : null}
          {audit && audit.items.length > 0 ? (
            <div className="table-wrap">
              <table className="data">
                <caption className="sr-only">Audit log, newest first</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Actor</th>
                    <th scope="col">Action</th>
                    <th scope="col">Entity</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.items.map((a) => (
                    <tr key={a.id}>
                      <td>{formatDateTime(a.createdAt)}</td>
                      <td>{a.actorEmail ?? 'system'}</td>
                      <td>{a.action}</td>
                      <td className="small">
                        {a.entityType} …{a.entityId.slice(-6)}
                      </td>
                      <td className="small">
                        {a.details ? JSON.stringify(a.details) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}

      <dialog ref={rejectRef} className="modal" aria-labelledby="reject-title">
        <div className="modal-body">
          <h2 id="reject-title">Reject this listing</h2>
          <p className="small muted">The seller sees this reason and can edit and resubmit.</p>
          {rejectError ? <Alert kind="error">{rejectError}</Alert> : null}
          <div className="field">
            <label htmlFor="reject-reason">Reason</label>
            <textarea
              id="reject-reason"
              className="textarea"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              aria-invalid={Boolean(rejectError)}
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => rejectRef.current?.close()}>
              Cancel
            </button>
            <button type="button" className="btn btn-accent" disabled={busyId != null} onClick={() => void reject()}>
              {busyId ? 'Working…' : 'Reject listing'}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
