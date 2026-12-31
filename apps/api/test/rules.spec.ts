import { describe, expect, it } from 'vitest';
import { parsePage } from '../src/common/http';
import { sniffUpload } from '../src/uploads.controller';
import {
  autoBidResponse,
  autoBidSchema,
  bidRegistrationSchema,
  enquirySchema,
  extendedEndAt,
  forgotPasswordSchema,
  resetPasswordSchema,
  formatMoneyPence,
  isValidBidAmount,
  listingSchema,
  maskBidderName,
  minimumAcceptableBid,
  parsePoundsToPence,
  placeBidSchema,
  registerSchema,
  reservationFeePence,
  stampDutyPence,
  type AutoBidCandidate,
  type BidState,
} from '@auction/contracts';

describe('money', () => {
  it('formats pence as GBP', () => {
    expect(formatMoneyPence(15_000_000)).toBe('£150,000');
    expect(formatMoneyPence(15_000_050)).toBe('£150,000.50');
    expect(formatMoneyPence(250_000)).toBe('£2,500');
  });

  it('parses pounds text to integer pence and rejects bad input', () => {
    expect(parsePoundsToPence('150,000')).toBe(15_000_000);
    expect(parsePoundsToPence('£150000.50')).toBe(15_000_050);
    expect(parsePoundsToPence('151000.5')).toBe(15_100_050);
    expect(parsePoundsToPence('12.345')).toBeNull();
    expect(parsePoundsToPence('-5')).toBeNull();
    expect(parsePoundsToPence('abc')).toBeNull();
    expect(parsePoundsToPence('')).toBeNull();
    expect(parsePoundsToPence('0')).toBeNull();
  });

  it('calculates the example reservation fee: 4.8% inc VAT, min £6,000, rounded half up', () => {
    expect(reservationFeePence(20_000_000)).toBe(960_000); // £200,000 -> £9,600
    expect(reservationFeePence(2_000_000)).toBe(600_000); // £20,000 -> 4.8% is below the £6,000 minimum
    expect(reservationFeePence(12_500_000)).toBe(600_000); // £125,000 -> £6,000 exact
    expect(reservationFeePence(100_000_000)).toBe(4_800_000); // £1,000,000 -> £48,000
    expect(reservationFeePence(12_500_100)).toBe(600_005); // £125,001 -> £6,000.05, rounded half up
  });
});

describe('stamp duty (England and Northern Ireland, rates from 1 April 2025)', () => {
  it('uses standard residential bands', () => {
    expect(stampDutyPence(0)).toBe(0);
    expect(stampDutyPence(12_500_000)).toBe(0); // £125,000
    expect(stampDutyPence(25_000_000)).toBe(250_000); // £250,000 -> £2,500
    expect(stampDutyPence(35_000_000)).toBe(750_000); // £350,000 -> £7,500
    expect(stampDutyPence(92_500_000)).toBe(3_625_000); // £925,000 -> £36,250
    expect(stampDutyPence(150_000_000)).toBe(9_375_000); // £1.5m -> £93,750
    expect(stampDutyPence(200_000_000)).toBe(15_375_000); // £2m -> £153,750
  });

  it('gives first-time buyer relief up to £500,000 only', () => {
    expect(stampDutyPence(30_000_000, 'FIRST_TIME')).toBe(0); // £300,000
    expect(stampDutyPence(35_000_000, 'FIRST_TIME')).toBe(250_000); // £2,500
    expect(stampDutyPence(50_000_000, 'FIRST_TIME')).toBe(1_000_000); // £500,000 -> £10,000
    expect(stampDutyPence(50_000_100, 'FIRST_TIME')).toBe(1_500_005); // £500,001 -> no relief
  });

  it('adds 5 percentage points for an additional home (homes from £40,000)', () => {
    expect(stampDutyPence(3_000_000, 'SECOND_HOME')).toBe(0); // £30,000 -> below the £40,000 threshold
    expect(stampDutyPence(10_000_000, 'SECOND_HOME')).toBe(500_000); // £100,000 -> £5,000
    expect(stampDutyPence(35_000_000, 'SECOND_HOME')).toBe(2_500_000); // £350,000 -> £25,000
    expect(stampDutyPence(100_000_000, 'SECOND_HOME')).toBe(9_375_000); // £1m -> £43,750 + 5% of £1m (£50,000) = £93,750
  });
});

describe('auto-bid (maximum bidding)', () => {
  const STEP = 100_000; // £1,000
  const bid = (bidderId: string, maxAmountPence: number, createdAtMs = 0): AutoBidCandidate => ({
    bidderId,
    maxAmountPence,
    createdAtMs,
  });

  it('does nothing when no maximum beats the manual bid', () => {
    expect(autoBidResponse({ manualBidderId: 'm', manualAmountPence: 10_000_000, bidStepPence: STEP, autoBids: [] })).toEqual([]);
    expect(
      autoBidResponse({ manualBidderId: 'm', manualAmountPence: 10_000_000, bidStepPence: STEP, autoBids: [bid('x', 9_900_000)] }),
    ).toEqual([]);
    expect(
      autoBidResponse({ manualBidderId: 'm', manualAmountPence: 10_000_000, bidStepPence: STEP, autoBids: [bid('x', 10_000_000)] }),
    ).toEqual([]);
  });

  it('answers with the smallest valid step capped at the maximum', () => {
    expect(
      autoBidResponse({ manualBidderId: 'm', manualAmountPence: 10_000_000, bidStepPence: STEP, autoBids: [bid('x', 12_000_000)] }),
    ).toEqual([{ bidderId: 'x', amountPence: 10_100_000 }]);
    expect(
      autoBidResponse({ manualBidderId: 'm', manualAmountPence: 10_000_000, bidStepPence: STEP, autoBids: [bid('x', 10_050_000)] }),
    ).toEqual([{ bidderId: 'x', amountPence: 10_050_000 }]);
  });

  it('counts the manual bidder\u2019s own maximum when they are leading', () => {
    expect(
      autoBidResponse({
        manualBidderId: 'm',
        manualAmountPence: 10_000_000,
        bidStepPence: STEP,
        autoBids: [bid('m', 11_000_000, 1), bid('x', 11_500_000, 2)],
      }),
    ).toEqual([{ bidderId: 'x', amountPence: 11_100_000 }]);
    expect(
      autoBidResponse({
        manualBidderId: 'm',
        manualAmountPence: 10_000_000,
        bidStepPence: STEP,
        autoBids: [bid('m', 12_000_000, 1), bid('x', 11_500_000, 2)],
      }),
    ).toEqual([]);
  });

  it('lets two maximums fight: the higher maximum wins and pays one step over the next best', () => {
    expect(
      autoBidResponse({
        manualBidderId: 'm',
        manualAmountPence: 10_000_000,
        bidStepPence: STEP,
        autoBids: [bid('a', 11_000_000, 1), bid('b', 12_000_000, 2)],
      }),
    ).toEqual([{ bidderId: 'b', amountPence: 11_100_000 }]);
    // A lower manual bid still makes the winner pay one step over the other maximum.
    expect(
      autoBidResponse({
        manualBidderId: 'm',
        manualAmountPence: 5_000_000,
        bidStepPence: STEP,
        autoBids: [bid('a', 11_000_000, 1), bid('b', 12_000_000, 2)],
      }),
    ).toEqual([{ bidderId: 'b', amountPence: 11_100_000 }]);
  });

  it('breaks equal maximums in favour of the earlier auto-bid, and the manual bid beats an equal maximum', () => {
    expect(
      autoBidResponse({
        manualBidderId: 'm',
        manualAmountPence: 10_000_000,
        bidStepPence: STEP,
        autoBids: [bid('b', 11_000_000, 2), bid('a', 11_000_000, 1)],
      }),
    ).toEqual([{ bidderId: 'a', amountPence: 11_000_000 }]);
    expect(
      autoBidResponse({ manualBidderId: 'm', manualAmountPence: 12_000_000, bidStepPence: STEP, autoBids: [bid('x', 12_000_000, 1)] }),
    ).toEqual([]);
  });
});

describe('bid rules', () => {
  const noBids: BidState = { startingBidPence: 15_000_000, currentBidPence: null, bidStepPence: 100_000 };
  const withBids: BidState = { startingBidPence: 15_000_000, currentBidPence: 15_100_000, bidStepPence: 100_000 };

  it('minimum bid is the starting bid when there are no bids, else current + step', () => {
    expect(minimumAcceptableBid(noBids)).toBe(15_000_000);
    expect(minimumAcceptableBid(withBids)).toBe(15_200_000);
  });

  it('accepts valid bids and rejects below minimum, off-grid or wrong types', () => {
    expect(isValidBidAmount(15_000_000, noBids)).toBe(true);
    expect(isValidBidAmount(15_100_000, noBids)).toBe(true);
    expect(isValidBidAmount(15_050_000, noBids)).toBe(false);
    expect(isValidBidAmount(14_900_000, noBids)).toBe(false);
    expect(isValidBidAmount(15_200_000, withBids)).toBe(true);
    expect(isValidBidAmount(15_100_000, withBids)).toBe(false);
    expect(isValidBidAmount(15_250_000, withBids)).toBe(false);
    expect(isValidBidAmount(-1, noBids)).toBe(false);
    expect(isValidBidAmount(15_000_000.5, noBids)).toBe(false);
  });

  it('extends the clock when a bid arrives in the last 2 minutes, resetting to bid time + 2 minutes', () => {
    const end = new Date('2026-12-29T12:00:00.000Z');
    const inside = new Date(end.getTime() - 120_000); // exactly on boundary
    expect(extendedEndAt(end, inside)?.toISOString()).toBe('2026-12-29T12:00:00.000Z');
    const nearEnd = new Date(end.getTime() - 1);
    expect(extendedEndAt(end, nearEnd)?.toISOString()).toBe('2026-12-29T12:01:59.999Z');
    const beforeWindow = new Date(end.getTime() - 120_001);
    expect(extendedEndAt(end, beforeWindow)).toBeNull();
    const atEnd = new Date(end.getTime());
    expect(extendedEndAt(end, atEnd)).toBeNull();
  });

  it('masks bidder names for public history', () => {
    expect(maskBidderName('Samantha Reeve')).toBe('Samantha R.');
    expect(maskBidderName('Omar Haddad')).toBe('Omar H.');
    expect(maskBidderName('Priya')).toBe('Priya');
    expect(maskBidderName('  ')).toBe('Bidder');
  });
});

describe('schemas', () => {
  it('allows public buyer, seller and agency registration, never ADMIN, and enforces the password policy', () => {
    const base = { fullName: 'Sam Reeve', email: 'SAM@example.com', password: 'Long-Pass-123', role: 'BUYER' };
    expect(registerSchema.parse(base).email).toBe('sam@example.com');
    expect(registerSchema.safeParse({ ...base, role: 'ADMIN' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, role: 'AGENCY' }).success).toBe(false); // agency name required
    expect(registerSchema.safeParse({ ...base, role: 'AGENCY', agencyName: 'Harbour & Vale' }).success).toBe(true);
    // Password policy: 8+ characters, upper, lower, number, special character.
    expect(registerSchema.safeParse({ ...base, password: 'Sh0rt-1' }).success).toBe(false); // too short (7)
    expect(registerSchema.safeParse({ ...base, password: 'alllowercase-123' }).success).toBe(false); // no uppercase
    expect(registerSchema.safeParse({ ...base, password: 'ALLUPPERCASE-123' }).success).toBe(false); // no lowercase
    expect(registerSchema.safeParse({ ...base, password: 'NoNumbers-here' }).success).toBe(false); // no number
    expect(registerSchema.safeParse({ ...base, password: 'NoSpecial123' }).success).toBe(false); // no special
    expect(registerSchema.safeParse({ ...base, password: 'long-password-123' }).success).toBe(false); // no uppercase
  });

  it('validates bid body as a positive integer amount', () => {
    expect(placeBidSchema.safeParse({ amountPence: 15_000_000 }).success).toBe(true);
    expect(placeBidSchema.safeParse({ amountPence: 15_000_000.5 }).success).toBe(false);
    expect(placeBidSchema.safeParse({ amountPence: -5 }).success).toBe(false);
    expect(placeBidSchema.safeParse({ amountPence: '15000000' }).success).toBe(false);
  });

  const validListing = {
    title: '3-bed semi-detached house',
    description: 'A well-presented three-bedroom house with a garden and driveway.',
    addressLine1: '14 Ash Grove',
    addressLine2: '',
    town: 'Sale',
    postcode: 'm33 4ab',
    propertyType: 'HOUSE',
    bedrooms: 3,
    tenure: 'FREEHOLD',
    epcRating: 'C',
    guidePricePence: 16_000_000,
    startingBidPence: 15_000_000,
    reservePricePence: 15_500_000,
    bidStepPence: 100_000,
    auctionStartAt: new Date(Date.now() + 86_400_000).toISOString(),
    auctionEndAt: new Date(Date.now() + 8 * 86_400_000).toISOString(),
    imageUrls: [],
    useSampleImage: true,
  };

  it('accepts a valid listing and normalises the postcode', () => {
    const parsed = listingSchema.parse(validListing);
    expect(parsed.postcode).toBe('M33 4AB');
  });

  it('validates the bidder registration body', () => {
    const base = { idType: 'PASSPORT', idNumber: 'AB123456', acceptTerms: true };
    expect(bidRegistrationSchema.safeParse(base).success).toBe(true);
    expect(bidRegistrationSchema.safeParse({ ...base, acceptTerms: false }).success).toBe(false);
    expect(bidRegistrationSchema.safeParse({ ...base, idNumber: 'AB 123' }).success).toBe(false);
    expect(bidRegistrationSchema.safeParse({ ...base, idNumber: '12345' }).success).toBe(false);
    expect(bidRegistrationSchema.safeParse({ ...base, idType: 'LIBRARY_CARD' }).success).toBe(false);
  });

  it('validates the auto-bid body as a positive integer amount', () => {
    expect(autoBidSchema.safeParse({ maxAmountPence: 15_000_000 }).success).toBe(true);
    expect(autoBidSchema.safeParse({ maxAmountPence: 15_000_000.5 }).success).toBe(false);
    expect(autoBidSchema.safeParse({ maxAmountPence: 0 }).success).toBe(false);
    expect(autoBidSchema.safeParse({ maxAmountPence: '15000000' }).success).toBe(false);
  });

  it('validates viewing, valuation and contact enquiries', () => {
    const future = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const base = { name: 'Hannah Price', email: 'hannah@example.com', phone: '01632 960 118', message: 'Please can I view this lot?' };
    expect(enquirySchema.safeParse({ ...base, type: 'VIEWING', listingId: 'lot-1', preferredDate: future }).success).toBe(true);
    expect(enquirySchema.safeParse({ ...base, type: 'VIEWING' }).success).toBe(false);
    expect(
      enquirySchema.safeParse({ ...base, type: 'VIEWING', listingId: 'lot-1', preferredDate: '2000-01-01' }).success,
    ).toBe(false);
    expect(enquirySchema.safeParse({ ...base, type: 'VALUATION' }).success).toBe(true);
    expect(enquirySchema.safeParse({ ...base, type: 'CONTACT' }).success).toBe(true);
    expect(enquirySchema.safeParse({ ...base, type: 'VALUATION', preferredDate: future }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...base, type: 'VALUATION', message: 'hi' }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...base, type: 'CONTACT', email: 'not-an-email' }).success).toBe(false);
  });

  it('rejects reserve below starting bid, bad step, short auction and unsafe images', () => {
    expect(listingSchema.safeParse({ ...validListing, reservePricePence: 14_000_000 }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, bidStepPence: 5_000 }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, bidStepPence: 2_000_000 }).success).toBe(false);
    expect(
      listingSchema.safeParse({
        ...validListing,
        auctionEndAt: new Date(Date.parse(validListing.auctionStartAt) + 12 * 3_600_000).toISOString(),
      }).success,
    ).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, auctionEndAt: validListing.auctionStartAt }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, imageUrls: ['http://example.com/a.jpg'], useSampleImage: false }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, imageUrls: ['https://example.com/a.svg'], useSampleImage: false }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, imageUrls: [], useSampleImage: false }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, postcode: 'NOT A POSTCODE' }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, tenant: 'x' }).success).toBe(true); // unknown keys stripped, still valid
  });

  it('accepts uploaded photo and PDF URLs, and a Buy It Now price at or above the reserve', () => {
    const id = 'a'.repeat(32);
    const uploaded = {
      ...validListing,
      useSampleImage: false,
      imageUrls: [`/api/v1/files/${id}.webp`],
      packDocuments: [{ name: 'Title register.pdf', url: `/api/v1/files/${id}.pdf` }],
      buyNowPence: 16_500_000,
    };
    expect(listingSchema.safeParse(uploaded).success).toBe(true);
    // Buy It Now equal to the reserve is allowed, below it is not.
    expect(listingSchema.safeParse({ ...validListing, buyNowPence: 15_500_000 }).success).toBe(true);
    expect(listingSchema.safeParse({ ...validListing, buyNowPence: 15_400_000 }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, buyNowPence: null }).success).toBe(true);
    // Uploaded URLs must look like server files of the right kind.
    expect(listingSchema.safeParse({ ...validListing, useSampleImage: false, imageUrls: ['/api/v1/files/../secret.png'] }).success).toBe(false);
    expect(listingSchema.safeParse({ ...validListing, useSampleImage: false, imageUrls: [`/api/v1/files/${id}.pdf`] }).success).toBe(false);
    expect(
      listingSchema.safeParse({ ...validListing, packDocuments: [{ name: 'Bad.pdf', url: '/api/v1/files/not-a-file.pdf' }] }).success,
    ).toBe(false);
  });

  it('sniffs uploaded files by their first bytes and rejects everything else', () => {
    expect(sniffUpload(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]))).toEqual({ ext: 'jpg', kind: 'image', contentType: 'image/jpeg' });
    expect(sniffUpload(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('data')]))?.ext).toBe('png');
    expect(sniffUpload(Buffer.from('RIFF1234WEBPdata'))).toEqual({ ext: 'webp', kind: 'image', contentType: 'image/webp' });
    // A short but valid PDF header is enough to identify the file.
    expect(sniffUpload(Buffer.from('%PDF-1.4'))).toEqual({ ext: 'pdf', kind: 'document', contentType: 'application/pdf' });
    // HTML, SVG and plain text renamed to .png are refused.
    expect(sniffUpload(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(sniffUpload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffUpload(Buffer.from(''))).toBeNull();
    expect(sniffUpload(Buffer.from('RIFF1234AVI '))).toBeNull();
  });

  it('parses a page query value and falls back on bad input', () => {
    expect(parsePage('2')).toBe(2);
    expect(parsePage('3.9')).toBe(3);
    expect(parsePage('Infinity')).toBe(1);
    expect(parsePage('-5')).toBe(1);
    expect(parsePage('0')).toBe(1);
    expect(parsePage('abc')).toBe(1);
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage('1e308')).toBe(1_000_000);
  });

  it('validates forgot-password and reset-password bodies with the same password policy', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'Buyer@Example.com' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ token: 'x'.repeat(40), password: 'New-Pass-123' }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ token: 'x'.repeat(40), password: 'weak' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ token: 'short', password: 'New-Pass-123' }).success).toBe(false);
  });
});
