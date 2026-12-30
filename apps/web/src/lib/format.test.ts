import { describe, expect, it } from 'vitest';
import {
  fromLocalInputValue,
  labelStatus,
  penceToPoundsInput,
  PROPERTY_TYPE_LABELS,
  TENURE_LABELS,
  toLocalInputValue,
} from './format';

describe('format helpers', () => {
  it('converts pence to a pounds input string', () => {
    expect(penceToPoundsInput(15_000_000)).toBe('150000');
    expect(penceToPoundsInput(15_000_050)).toBe('150000.50');
  });

  it('round-trips datetime-local values', () => {
    const iso = '2026-12-30T12:30:00.000Z';
    expect(fromLocalInputValue(toLocalInputValue(iso))).toBe(iso);
    expect(fromLocalInputValue('')).toBeNull();
    expect(fromLocalInputValue('not-a-date')).toBeNull();
  });

  it('labels statuses and lookups in sentence case', () => {
    expect(labelStatus('LIVE')).toBe('Live');
    expect(labelStatus('PENDING_REVIEW')).toBe('In review');
    expect(labelStatus('DEPOSIT_PAID')).toBe('Deposit paid');
    expect(PROPERTY_TYPE_LABELS.FLAT).toBe('Flat');
    expect(TENURE_LABELS.FREEHOLD).toBe('Freehold');
  });
});
