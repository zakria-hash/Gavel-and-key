export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/London',
  }).format(d);
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeZone: 'Europe/London',
  }).format(d);
}

/** ISO -> value for <input type="datetime-local"> in the browser's local time. */
export function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value -> ISO UTC string (or null if empty/invalid). */
export function fromLocalInputValue(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function penceToPoundsInput(pence: number): string {
  return pence % 100 === 0 ? String(pence / 100) : (pence / 100).toFixed(2);
}

export const PROPERTY_TYPE_LABELS: Record<string, string> = {
  HOUSE: 'House',
  FLAT: 'Flat',
  BUNGALOW: 'Bungalow',
  LAND: 'Land',
  COMMERCIAL: 'Commercial',
  OTHER: 'Other',
};

export const TENURE_LABELS: Record<string, string> = {
  FREEHOLD: 'Freehold',
  LEASEHOLD: 'Leasehold',
  NOT_APPLICABLE: 'Not applicable',
};

export function labelStatus(status: string): string {
  switch (status) {
    case 'UPCOMING':
      return 'Upcoming';
    case 'LIVE':
      return 'Live';
    case 'ENDED_SOLD':
      return 'Sold';
    case 'ENDED_UNSOLD':
      return 'Unsold';
    case 'PENDING_REVIEW':
      return 'In review';
    case 'DRAFT':
      return 'Draft';
    case 'REJECTED':
      return 'Rejected';
    case 'PUBLISHED':
      return 'Published';
    case 'WITHDRAWN':
      return 'Withdrawn';
    case 'LEADING':
      return 'Leading';
    case 'OUTBID':
      return 'Outbid';
    case 'WON':
      return 'Won — pay reservation fee';
    case 'LOST':
      return 'Lost';
    case 'DEPOSIT_PAID':
      return 'Deposit paid';
    case 'PENDING':
      return 'Payment pending';
    case 'PAID':
      return 'Deposit paid';
    case 'EXPIRED':
      return 'Payment expired';
    default:
      return status;
  }
}
