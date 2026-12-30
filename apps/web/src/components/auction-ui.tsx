import type { ReactNode } from 'react';

export function LotPlate({ lotNumber }: { lotNumber: number }) {
  if (!lotNumber) return null;
  return (
    <span className="lot-plate" aria-label={`Lot ${lotNumber}`}>
      Lot {lotNumber}
    </span>
  );
}

const STAMPS: Record<string, { cls: string; label: string }> = {
  LIVE: { cls: 'stamp-live', label: 'Live' },
  UPCOMING: { cls: 'stamp-upcoming', label: 'Upcoming' },
  SCHEDULED: { cls: 'stamp-upcoming', label: 'Upcoming' },
  ENDED_SOLD: { cls: 'stamp-sold', label: 'Sold' },
  ENDED_UNSOLD: { cls: 'stamp-unsold', label: 'Unsold' },
  PENDING_REVIEW: { cls: 'stamp-pending', label: 'In review' },
  DRAFT: { cls: 'stamp-draft', label: 'Draft' },
  REJECTED: { cls: 'stamp-rejected', label: 'Rejected' },
  PUBLISHED: { cls: 'stamp-sold', label: 'Published' },
  WITHDRAWN: { cls: 'stamp-unsold', label: 'Withdrawn' },
  LEADING: { cls: 'stamp-live', label: 'Leading' },
  OUTBID: { cls: 'stamp-rejected', label: 'Outbid' },
  WON: { cls: 'stamp-pending', label: 'Won — pay fee' },
  DEPOSIT_PAID: { cls: 'stamp-sold', label: 'Deposit paid' },
  LOST: { cls: 'stamp-unsold', label: 'Lost' },
  PAID: { cls: 'stamp-sold', label: 'Deposit paid' },
  PENDING: { cls: 'stamp-pending', label: 'Payment pending' },
  EXPIRED: { cls: 'stamp-rejected', label: 'Payment expired' },
};

export function StatusStamp({ status }: { status: string }) {
  const entry = STAMPS[status] ?? { cls: 'stamp-draft', label: status };
  return <span className={`stamp ${entry.cls}`}>{entry.label}</span>;
}

export function FeeNotice({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return <p className="fee-line">plus buyer reservation fee (example)</p>;
  }
  return (
    <div className="fee-notice">
      <strong>Fees and charges</strong>A buyer reservation fee (example) of 4.8% of the winning
      bid including VAT, minimum £6,000, applies. Example only — not final.
    </div>
  );
}

export function Alert({
  kind = 'info',
  children,
}: {
  kind?: 'info' | 'success' | 'error' | 'warning';
  children: ReactNode;
}) {
  const cls = kind === 'info' ? 'alert' : `alert alert-${kind}`;
  return (
    <div
      className={cls}
      role={kind === 'error' ? 'alert' : kind === 'success' ? 'status' : undefined}
    >
      {children}
    </div>
  );
}
