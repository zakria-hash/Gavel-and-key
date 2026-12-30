'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  parsePoundsToPence,
  PROPERTY_TYPES,
  SAMPLE_IMAGE,
  TENURES,
  type SellerListingDto,
} from '@auction/contracts';
import { api, ApiError } from '@/lib/api';
import {
  fromLocalInputValue,
  penceToPoundsInput,
  PROPERTY_TYPE_LABELS,
  TENURE_LABELS,
  toLocalInputValue,
} from '@/lib/format';
import { Alert } from './auction-ui';

interface FormState {
  title: string;
  description: string;
  addressLine1: string;
  addressLine2: string;
  town: string;
  postcode: string;
  propertyType: string;
  bedrooms: string;
  tenure: string;
  epcRating: string;
  guidePrice: string;
  startingBid: string;
  reservePrice: string;
  bidStep: string;
  auctionStartAt: string;
  auctionEndAt: string;
  imageUrlsText: string;
  useSampleImage: boolean;
}

function defaultState(): FormState {
  const start = new Date(Date.now() + 24 * 3600_000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 7 * 24 * 3600_000);
  return {
    title: '',
    description: '',
    addressLine1: '',
    addressLine2: '',
    town: '',
    postcode: '',
    propertyType: 'HOUSE',
    bedrooms: '3',
    tenure: 'FREEHOLD',
    epcRating: '',
    guidePrice: '',
    startingBid: '',
    reservePrice: '',
    bidStep: '1000',
    auctionStartAt: toLocalInputValue(start.toISOString()),
    auctionEndAt: toLocalInputValue(end.toISOString()),
    imageUrlsText: '',
    useSampleImage: true,
  };
}

function fromListing(l: SellerListingDto): FormState {
  return {
    title: l.title,
    description: l.description,
    addressLine1: l.addressLine1,
    addressLine2: l.addressLine2,
    town: l.town,
    postcode: l.postcode,
    propertyType: l.propertyType,
    bedrooms: String(l.bedrooms),
    tenure: l.tenure,
    epcRating: l.epcRating ?? '',
    guidePrice: penceToPoundsInput(l.guidePricePence),
    startingBid: penceToPoundsInput(l.startingBidPence),
    reservePrice: penceToPoundsInput(l.reservePricePence),
    bidStep: penceToPoundsInput(l.bidStepPence),
    auctionStartAt: toLocalInputValue(l.auctionStartAt),
    auctionEndAt: toLocalInputValue(l.auctionEndAt),
    imageUrlsText: l.imageUrls.filter((u) => u !== SAMPLE_IMAGE).join('\n'),
    useSampleImage: l.imageUrls.includes(SAMPLE_IMAGE) || l.imageUrls.length === 0,
  };
}

export function ListingForm({ listingId }: { listingId?: string }) {
  const router = useRouter();
  const [state, setState] = useState<FormState>(defaultState);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);
  const [loading, setLoading] = useState(Boolean(listingId));
  const [savedId, setSavedId] = useState<string | undefined>(listingId);

  useEffect(() => {
    if (!listingId) return;
    let alive = true;
    api<SellerListingDto>(`/seller/listings/${listingId}`)
      .then((l) => {
        if (!alive) return;
        if (l.status !== 'DRAFT' && l.status !== 'REJECTED') {
          setError('This listing is locked and cannot be edited.');
        }
        setState(fromListing(l));
      })
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 401) {
          router.replace(`/login?next=/seller/${listingId}/edit`);
          return;
        }
        setError(e instanceof ApiError ? e.message : 'Could not load the listing.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [listingId, router]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setState((s) => ({ ...s, [key]: value }));
  }

  function buildPayload(): { body: Record<string, unknown> | null; errs: Record<string, string> } {
    const errs: Record<string, string> = {};
    const money = (key: 'guidePrice' | 'startingBid' | 'reservePrice' | 'bidStep', label: string) => {
      const p = parsePoundsToPence(state[key]);
      if (p == null) errs[key] = `Enter a valid ${label} in pounds (for example 150000).`;
      return p;
    };
    const guide = money('guidePrice', 'guide price');
    const starting = money('startingBid', 'starting bid');
    const reserve = money('reservePrice', 'reserve price');
    const step = money('bidStep', 'bid step');
    const start = fromLocalInputValue(state.auctionStartAt);
    const end = fromLocalInputValue(state.auctionEndAt);
    if (!start) errs.auctionStartAt = 'Choose a valid auction start date and time.';
    if (!end) errs.auctionEndAt = 'Choose a valid auction end date and time.';
    const bedrooms = Number(state.bedrooms);
    if (!Number.isInteger(bedrooms) || bedrooms < 0 || bedrooms > 20) {
      errs.bedrooms = 'Enter bedrooms as a whole number from 0 to 20.';
    }
    const imageUrls = state.imageUrlsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const body: Record<string, unknown> = {
      title: state.title,
      description: state.description,
      addressLine1: state.addressLine1,
      addressLine2: state.addressLine2,
      town: state.town,
      postcode: state.postcode,
      propertyType: state.propertyType,
      bedrooms,
      tenure: state.tenure,
      epcRating: state.epcRating,
      guidePricePence: guide,
      startingBidPence: starting,
      reservePricePence: reserve,
      bidStepPence: step,
      auctionStartAt: start,
      auctionEndAt: end,
      imageUrls,
      useSampleImage: state.useSampleImage,
    };
    if (Object.keys(errs).length > 0) return { body: null, errs };
    return { body, errs };
  }

  async function save(action: 'draft' | 'submit') {
    setError(null);
    setFields({});
    const { body, errs } = buildPayload();
    if (!body) {
      setFields(errs);
      setError('Please fix the highlighted fields and try again.');
      return;
    }
    setBusy(action);
    try {
      const saved = savedId
        ? await api<SellerListingDto>(`/seller/listings/${savedId}`, { method: 'PUT', body })
        : await api<SellerListingDto>('/seller/listings', { method: 'POST', body });
      setSavedId(saved.id);
      if (action === 'submit') {
        await api<SellerListingDto>(`/seller/listings/${saved.id}/submit`, { method: 'POST' });
      }
      router.push('/seller');
    } catch (e: unknown) {
      if (e instanceof ApiError) {
        if (e.status === 401) {
          router.replace('/login?next=/seller');
          return;
        }
        if (e.status === 403) {
          router.replace('/forbidden');
          return;
        }
        setError(e.message);
        setFields(e.fields ?? {});
      } else {
        setError('Could not save the listing. Please try again.');
      }
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <p className="muted">Loading listing…</p>;

  const err = (key: string) =>
    fields[key] ? (
      <span id={`err-${key}`} className="error-text" role="alert">
        {fields[key]}
      </span>
    ) : null;
  const invalid = (key: string) => (fields[key] ? true : undefined);
  const described = (key: string, helpId?: string) => {
    const ids = [helpId, fields[key] ? `err-${key}` : undefined].filter(Boolean).join(' ');
    return ids || undefined;
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save('submit');
      }}
      noValidate
    >
      {error ? <Alert kind="error">{error}</Alert> : null}
      {Object.keys(fields).length > 0 ? (
        <Alert kind="error">
          <strong>Check these fields:</strong>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {Object.entries(fields).map(([k, v]) => (
              <li key={k}>{v}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <h2>Property details</h2>
      <div className="card" style={{ padding: 16 }}>
        <div className="field">
          <label htmlFor="l-title">Listing title</label>
          <input id="l-title" className="input" value={state.title} onChange={(e) => set('title', e.target.value)} aria-invalid={invalid('title')} aria-describedby={described('title')} required />
          {err('title')}
        </div>
        <div className="field">
          <label htmlFor="l-desc">Description</label>
          <textarea id="l-desc" className="textarea" value={state.description} onChange={(e) => set('description', e.target.value)} aria-invalid={invalid('description')} aria-describedby={described('description', 'l-desc-help')} required />
          <span id="l-desc-help" className="help">At least 20 characters. Describe the property plainly. No claims you cannot support.</span>
          {err('description')}
        </div>
        <div className="form-grid two">
          <div className="field">
            <label htmlFor="l-addr1">Address line 1</label>
            <input id="l-addr1" className="input" value={state.addressLine1} onChange={(e) => set('addressLine1', e.target.value)} aria-invalid={invalid('addressLine1')} />
            {err('addressLine1')}
          </div>
          <div className="field">
            <label htmlFor="l-addr2">Address line 2 (optional)</label>
            <input id="l-addr2" className="input" value={state.addressLine2} onChange={(e) => set('addressLine2', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="l-town">Town or city</label>
            <input id="l-town" className="input" value={state.town} onChange={(e) => set('town', e.target.value)} aria-invalid={invalid('town')} />
            {err('town')}
          </div>
          <div className="field">
            <label htmlFor="l-postcode">Postcode</label>
            <input id="l-postcode" className="input" value={state.postcode} onChange={(e) => set('postcode', e.target.value.toUpperCase())} aria-invalid={invalid('postcode')} aria-describedby={described('postcode', 'l-postcode-help')} autoComplete="postal-code" />
            <span id="l-postcode-help" className="help">UK postcode, for example M33 4AB.</span>
            {err('postcode')}
          </div>
          <div className="field">
            <label htmlFor="l-type">Property type</label>
            <select id="l-type" className="select" value={state.propertyType} onChange={(e) => set('propertyType', e.target.value)}>
              {PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>{PROPERTY_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="l-beds">Bedrooms</label>
            <input id="l-beds" className="input" type="number" min={0} max={20} value={state.bedrooms} onChange={(e) => set('bedrooms', e.target.value)} aria-invalid={invalid('bedrooms')} />
            {err('bedrooms')}
          </div>
          <div className="field">
            <label htmlFor="l-tenure">Tenure</label>
            <select id="l-tenure" className="select" value={state.tenure} onChange={(e) => set('tenure', e.target.value)}>
              {TENURES.map((t) => (
                <option key={t} value={t}>{TENURE_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="l-epc">EPC rating (optional)</label>
            <select id="l-epc" className="select" value={state.epcRating} onChange={(e) => set('epcRating', e.target.value)} aria-invalid={invalid('epcRating')}>
              <option value="">Not provided</option>
              {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            {err('epcRating')}
          </div>
        </div>
      </div>

      <h2 className="mt-6">Auction and prices</h2>
      <div className="card" style={{ padding: 16 }}>
        <div className="form-grid two">
          <div className="field">
            <label htmlFor="l-guide">Guide price (£)</label>
            <input id="l-guide" className="input" inputMode="decimal" value={state.guidePrice} onChange={(e) => set('guidePrice', e.target.value)} aria-invalid={invalid('guidePrice')} />
            {err('guidePrice')}
          </div>
          <div className="field">
            <label htmlFor="l-startbid">Starting bid (£)</label>
            <input id="l-startbid" className="input" inputMode="decimal" value={state.startingBid} onChange={(e) => set('startingBid', e.target.value)} aria-invalid={invalid('startingBid')} aria-describedby={described('startingBid', 'l-startbid-help')} />
            <span id="l-startbid-help" className="help">Must be the same as or lower than the guide price.</span>
            {err('startingBid')}
          </div>
          <div className="field">
            <label htmlFor="l-reserve">Reserve price (£)</label>
            <input id="l-reserve" className="input" inputMode="decimal" value={state.reservePrice} onChange={(e) => set('reservePrice', e.target.value)} aria-invalid={invalid('reservePrice')} aria-describedby={described('reservePrice', 'l-reserve-help')} />
            <span id="l-reserve-help" className="help">Private: only you and the admin can see it. Must be at least the starting bid.</span>
            {err('reservePrice')}
          </div>
          <div className="field">
            <label htmlFor="l-step">Bid step (£)</label>
            <input id="l-step" className="input" inputMode="decimal" value={state.bidStep} onChange={(e) => set('bidStep', e.target.value)} aria-invalid={invalid('bidStep')} aria-describedby={described('bidStep', 'l-step-help')} />
            <span id="l-step-help" className="help">How much each new bid rises. Between £100 and £10,000.</span>
            {err('bidStep')}
          </div>
          <div className="field">
            <label htmlFor="l-start">Auction starts</label>
            <input id="l-start" className="input" type="datetime-local" value={state.auctionStartAt} onChange={(e) => set('auctionStartAt', e.target.value)} aria-invalid={invalid('auctionStartAt')} />
            {err('auctionStartAt')}
          </div>
          <div className="field">
            <label htmlFor="l-end">Auction ends</label>
            <input id="l-end" className="input" type="datetime-local" value={state.auctionEndAt} onChange={(e) => set('auctionEndAt', e.target.value)} aria-invalid={invalid('auctionEndAt')} aria-describedby={described('auctionEndAt', 'l-end-help')} />
            <span id="l-end-help" className="help">Auctions run for 1 to 30 days. Start must be in the future when you submit.</span>
            {err('auctionEndAt')}
          </div>
        </div>
      </div>

      <h2 className="mt-6">Photos</h2>
      <div className="card" style={{ padding: 16 }}>
        <label className="row" htmlFor="l-sample" style={{ fontWeight: 600, marginBottom: 8 }}>
          <input id="l-sample" type="checkbox" checked={state.useSampleImage} onChange={(e) => set('useSampleImage', e.target.checked)} />
          Use the sample photo (demo)
        </label>
        <div className="field">
          <label htmlFor="l-images">Image URLs (optional, one per line)</label>
          <textarea id="l-images" className="textarea" value={state.imageUrlsText} onChange={(e) => set('imageUrlsText', e.target.value)} aria-invalid={invalid('imageUrls')} aria-describedby={described('imageUrls', 'l-images-help')} placeholder="https://example.com/photo.jpg" />
          <span id="l-images-help" className="help">
            Must be https and must not be an SVG file. Up to 10. Uploads from a device are not part of this demo.
          </span>
          {err('imageUrls')}
          {err('useSampleImage')}
        </div>
      </div>

      <div className="row mt-6" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-secondary" disabled={busy != null} onClick={() => void save('draft')}>
          {busy === 'draft' ? 'Saving draft…' : 'Save draft'}
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy != null}>
          {busy === 'submit' ? 'Submitting…' : 'Save and submit for review'}
        </button>
      </div>
    </form>
  );
}
