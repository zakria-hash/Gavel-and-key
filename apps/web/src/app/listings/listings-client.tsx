'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  parsePoundsToPence,
  PROPERTY_TYPES,
  type PublicListingsResponse,
} from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import { PROPERTY_TYPE_LABELS } from '@/lib/format';
import { ListingCard } from '@/components/listing-card';
import { Alert } from '@/components/auction-ui';

const PAGE_SIZE = 12;

export function ListingsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState<PublicListingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');
  const [priceError, setPriceError] = useState<string | null>(null);

  const params = useMemo(() => {
    const p = new URLSearchParams(searchParams.toString());
    return p;
  }, [searchParams]);

  const q = params.get('q') ?? '';
  const type = params.get('type') ?? '';
  const beds = params.get('beds') ?? '';
  const status = params.get('status') ?? '';
  const sort = params.get('sort') ?? 'ending';
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);

  const setParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== 'page') next.delete('page');
      router.replace(`/listings${next.toString() ? `?${next.toString()}` : ''}`, { scroll: false });
    },
    [params, router],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams(params.toString());
      qs.set('pageSize', String(PAGE_SIZE));
      if (!qs.get('page')) qs.set('page', '1');
      const res = await api<PublicListingsResponse>(`/listings?${qs.toString()}`);
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof ApiError ? e.message : 'Could not load listings.');
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    void load();
  }, [load]);

  function applyPriceFilter(e: React.FormEvent) {
    e.preventDefault();
    setPriceError(null);
    const min = minText.trim() ? parsePoundsToPence(minText) : null;
    const max = maxText.trim() ? parsePoundsToPence(maxText) : null;
    if (minText.trim() && min == null) {
      setPriceError('Enter a valid minimum guide price in pounds.');
      return;
    }
    if (maxText.trim() && max == null) {
      setPriceError('Enter a valid maximum guide price in pounds.');
      return;
    }
    if (min != null && max != null && min > max) {
      setPriceError('Minimum price must be lower than maximum price.');
      return;
    }
    const next = new URLSearchParams(params.toString());
    if (min != null) next.set('minPricePence', String(min));
    else next.delete('minPricePence');
    if (max != null) next.set('maxPricePence', String(max));
    else next.delete('maxPricePence');
    next.delete('page');
    router.replace(`/listings?${next.toString()}`, { scroll: false });
  }

  function clearFilters() {
    setMinText('');
    setMaxText('');
    setPriceError(null);
    router.replace('/listings', { scroll: false });
  }

  const chips: { label: string; onRemove: () => void }[] = [];
  if (q) chips.push({ label: `Search: "${q}"`, onRemove: () => setParam('q', '') });
  if (type) chips.push({ label: PROPERTY_TYPE_LABELS[type] ?? type, onRemove: () => setParam('type', '') });
  if (beds) chips.push({ label: `${beds}+ bedrooms`, onRemove: () => setParam('beds', '') });
  if (status)
    chips.push({
      label: status === 'live' ? 'Live' : status === 'upcoming' ? 'Upcoming' : 'Ended',
      onRemove: () => setParam('status', ''),
    });
  const minPence = params.get('minPricePence');
  if (minPence) chips.push({ label: `Min £${Number(minPence) / 100}`, onRemove: () => setParam('minPricePence', '') });
  const maxPence = params.get('maxPricePence');
  if (maxPence) chips.push({ label: `Max £${Number(maxPence) / 100}`, onRemove: () => setParam('maxPricePence', '') });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <h1>Property auctions</h1>
          <p>Every lot has a public clock, a visible bid history and plain fees.</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary mobile-filters-button"
          aria-expanded={filtersOpen}
          aria-controls="filters-panel"
          onClick={() => setFiltersOpen((v) => !v)}
        >
          {filtersOpen ? 'Hide filters' : 'Filters'}
        </button>
      </div>

      <div className="listings-layout">
        <aside
          id="filters-panel"
          className={`filters filters-sidebar ${filtersOpen ? 'open' : ''}`}
          aria-label="Filter properties"
        >
          <h2>Filter lots</h2>
          <form onSubmit={applyPriceFilter}>
            <div className="field">
              <label htmlFor="f-q">Search</label>
              <input
                id="f-q"
                className="input"
                defaultValue={q}
                key={`q-${q}`}
                placeholder="Town, postcode or title"
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v !== q) setParam('q', v);
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="f-type">Property type</label>
              <select
                id="f-type"
                className="select"
                value={type}
                onChange={(e) => setParam('type', e.target.value)}
              >
                <option value="">Any type</option>
                {PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {PROPERTY_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-beds">Minimum bedrooms</label>
              <select
                id="f-beds"
                className="select"
                value={beds}
                onChange={(e) => setParam('beds', e.target.value)}
              >
                <option value="">Any</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-status">Auction status</label>
              <select
                id="f-status"
                className="select"
                value={status}
                onChange={(e) => setParam('status', e.target.value)}
              >
                <option value="">Live and upcoming</option>
                <option value="live">Live</option>
                <option value="upcoming">Upcoming</option>
                <option value="ended">Ended</option>
              </select>
            </div>
            <div className="form-grid two">
              <div className="field">
                <label htmlFor="f-min">Min guide price (£)</label>
                <input
                  id="f-min"
                  className="input"
                  inputMode="decimal"
                  value={minText}
                  onChange={(e) => setMinText(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="f-max">Max guide price (£)</label>
                <input
                  id="f-max"
                  className="input"
                  inputMode="decimal"
                  value={maxText}
                  onChange={(e) => setMaxText(e.target.value)}
                />
              </div>
            </div>
            {priceError ? (
              <p className="error-text" role="alert" style={{ color: 'var(--color-error)', fontSize: '0.875rem', fontWeight: 600 }}>
                {priceError}
              </p>
            ) : null}
            <button type="submit" className="btn btn-primary btn-block">
              Apply price range
            </button>
            <button type="button" className="btn btn-ghost btn-block mt-4" onClick={clearFilters}>
              Clear filters
            </button>
          </form>
        </aside>

        <section aria-label="Results">
          {chips.length > 0 ? (
            <div className="chips" aria-label="Active filters">
              {chips.map((c) => (
                <button key={c.label} type="button" className="chip" onClick={c.onRemove}>
                  {c.label} <span aria-hidden="true">×</span>
                  <span className="sr-only">Remove filter</span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="listings-toolbar">
            <p className="muted" style={{ margin: 0 }} role="status">
              {data ? `${data.total} ${data.total === 1 ? 'property' : 'properties'}` : 'Loading…'}
            </p>
            <div className="row">
              <label htmlFor="sort" className="small muted">
                Sort by
              </label>
              <select
                id="sort"
                className="select"
                style={{ width: 'auto' }}
                value={sort}
                onChange={(e) => setParam('sort', e.target.value)}
              >
                <option value="ending">Ending soonest</option>
                <option value="price_asc">Guide price: low to high</option>
                <option value="newest">Newest first</option>
              </select>
            </div>
          </div>

          {error ? <Alert kind="error">{error}</Alert> : null}

          {loading && !data ? <p className="muted">Loading properties…</p> : null}

          {data && data.items.length === 0 ? (
            <div className="empty-state">
              <h2>No properties match these filters</h2>
              <p>Try a wider price range or another town.</p>
              <button type="button" className="btn btn-primary" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          ) : null}

          {data && data.items.length > 0 ? (
            <>
              <div className="grid-cards" aria-busy={loading}>
                {data.items.map((l) => (
                  <ListingCard key={l.id} listing={l} />
                ))}
              </div>
              {totalPages > 1 ? (
                <nav className="row mt-6" aria-label="Pagination" style={{ justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={page <= 1}
                    onClick={() => setParam('page', String(page - 1))}
                  >
                    Previous
                  </button>
                  <span className="small muted tnum">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={page >= totalPages}
                    onClick={() => setParam('page', String(page + 1))}
                  >
                    Next
                  </button>
                </nav>
              ) : null}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
