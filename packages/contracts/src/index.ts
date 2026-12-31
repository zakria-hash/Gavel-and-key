import { z } from 'zod';

/* ---------------------------------- enums --------------------------------- */

export const ROLES = ['BUYER', 'SELLER', 'AGENCY', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const LISTING_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'REJECTED',
  'PUBLISHED',
  'WITHDRAWN',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const AUCTION_STATUSES = ['SCHEDULED', 'LIVE', 'ENDED_SOLD', 'ENDED_UNSOLD'] as const;
export type AuctionStatus = (typeof AUCTION_STATUSES)[number];

export const BID_STATUSES = ['LEADING', 'OUTBID'] as const;
export type BidStatus = (typeof BID_STATUSES)[number];

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'EXPIRED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PROPERTY_TYPES = [
  'HOUSE',
  'FLAT',
  'BUNGALOW',
  'LAND',
  'COMMERCIAL',
  'OTHER',
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const TENURES = ['FREEHOLD', 'LEASEHOLD', 'NOT_APPLICABLE'] as const;
export type Tenure = (typeof TENURES)[number];

/* --------------------------------- money ---------------------------------- */

export const MAX_PRICE_PENCE = 10_000_000_000; // £100,000,000 cap for demo sanity.
export const SDLT_RATES_NOTE =
  'Estimate for England and Northern Ireland. Rates from 1 April 2025. Scotland and Wales use different taxes.';
export const BID_EXTENSION_WINDOW_MS = 2 * 60 * 1000; // bid in last 2 minutes extends the clock.
export const BID_EXTENSION_MS = 2 * 60 * 1000; // new end = bid time + 2 minutes.
export const PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 h to pay after winning.
// EXAMPLE ONLY — not a final business fee. Set at 4.8% including VAT with a £6,000 minimum,
// in line with typical UK modern (conditional) auction buyer fees.
export const FEE_RATE = 0.048;
export const FEE_MIN_PENCE = 600_000; // £6,000.
export const MIN_STEP_PENCE = 10_000; // £100.
export const MAX_STEP_PENCE = 1_000_000; // £10,000.
export const SAMPLE_IMAGE =
  '/sample-property.svg'; // Served from the repo root so the demo works offline.

/** Format integer pence as GBP, e.g. 15000000 -> £150,000. */
export function formatMoneyPence(pence: number): string {
  const negative = pence < 0;
  const abs = Math.abs(Math.trunc(pence));
  const pounds = Math.floor(abs / 100);
  const rem = abs % 100;
  const whole = pounds.toLocaleString('en-GB');
  const out = rem === 0 ? `£${whole}` : `£${whole}.${String(rem).padStart(2, '0')}`;
  return negative ? `-${out}` : out;
}

/** Parse a pounds text input into integer pence. Returns null when invalid. */
export function parsePoundsToPence(input: string): number | null {
  if (typeof input !== 'string') return null;
  const cleaned = input.replace(/[£,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const pounds = Number(wholePart);
  if (!Number.isSafeInteger(pounds)) return null;
  const pence = pounds * 100 + Number((fracPart + '00').slice(0, 2));
  if (!Number.isSafeInteger(pence) || pence <= 0 || pence > MAX_PRICE_PENCE) return null;
  return pence;
}

/** Example buyer reservation fee: 4.8% of the winning bid including VAT, minimum £6,000, rounded half up. */
export function reservationFeePence(winningBidPence: number): number {
  if (!Number.isInteger(winningBidPence) || winningBidPence <= 0) return FEE_MIN_PENCE;
  const fee = Math.floor((winningBidPence * 48 + 500) / 1000);
  return Math.max(FEE_MIN_PENCE, fee);
}

/* ------------------------------ stamp duty -------------------------------- */

export type SdltBuyerType = 'STANDARD' | 'FIRST_TIME' | 'SECOND_HOME';

/**
 * Stamp Duty Land Tax on a single residential purchase in England or Northern Ireland (pence).
 * Standard bands: 0% to £125k, 2% to £250k, 5% to £925k, 10% to £1.5m, 12% above.
 * First-time buyer relief: 0% to £300k, 5% on £300k–£500k, no relief above £500k.
 * Additional home: standard bands plus 5 percentage points on the price (homes from £40k).
 * Excludes the 2% non-UK resident surcharge. Rates from 1 April 2025.
 */
export function stampDutyPence(pricePence: number, buyer: SdltBuyerType = 'STANDARD'): number {
  if (!Number.isFinite(pricePence) || pricePence <= 0) return 0;
  const price = Math.round(pricePence);
  const bands: Array<[number, number]> = [
    [12_500_000, 0],
    [25_000_000, 0.02],
    [92_500_000, 0.05],
    [150_000_000, 0.1],
    [Number.POSITIVE_INFINITY, 0.12],
  ];
  const bandTax = (surcharge: number): number => {
    let tax = 0;
    let lower = 0;
    for (const [upper, rate] of bands) {
      const slice = Math.min(price, upper) - lower;
      if (slice > 0) tax += slice * (rate + surcharge);
      lower = upper;
      if (price <= upper) break;
    }
    return Math.round(tax);
  };
  if (buyer === 'SECOND_HOME') return price < 4_000_000 ? bandTax(0) : bandTax(0.05);
  if (buyer === 'FIRST_TIME') {
    if (price > 50_000_000) return bandTax(0); // relief withdrawn above £500,000
    if (price <= 30_000_000) return 0;
    return Math.round((price - 30_000_000) * 0.05);
  }
  return bandTax(0);
}

/* ------------------------------- bid rules -------------------------------- */

export interface BidState {
  startingBidPence: number;
  currentBidPence: number | null;
  bidStepPence: number;
}

/** Minimum acceptable bid: starting bid when no bids, else current + step. */
export function minimumAcceptableBid(state: BidState): number {
  if (state.currentBidPence == null) return state.startingBidPence;
  return state.currentBidPence + state.bidStepPence;
}

/** A bid must be at least the minimum and sit on the step grid from the starting bid. */
export function isValidBidAmount(amountPence: number, state: BidState): boolean {
  if (!Number.isInteger(amountPence) || amountPence <= 0) return false;
  if (amountPence > MAX_PRICE_PENCE) return false;
  if (amountPence < minimumAcceptableBid(state)) return false;
  return (amountPence - state.startingBidPence) % state.bidStepPence === 0;
}

/**
 * New end time when a bid arrives inside the extension window. Resets to bid time + 2 minutes,
 * no cap. Returns null when no extension applies.
 */
export function extendedEndAt(currentEndAt: Date, bidAt: Date): Date | null {
  if (bidAt.getTime() >= currentEndAt.getTime()) return null;
  if (currentEndAt.getTime() - bidAt.getTime() > BID_EXTENSION_WINDOW_MS) return null;
  return new Date(bidAt.getTime() + BID_EXTENSION_MS);
}

/* ------------------------------ auto-bidding ------------------------------ */

export interface AutoBidCandidate {
  bidderId: string;
  maxAmountPence: number;
  createdAtMs: number;
}

export interface AutoBidStep {
  bidderId: string;
  amountPence: number;
}

/**
 * Resolve automatic (maximum) bids after a bid by manualBidderId at manualAmountPence.
 * Each bidder has an effective maximum: the manual bidder keeps the higher of their bid and
 * their own auto-bid; other bidders have their auto-bid maximum. The highest effective
 * maximum leads. Ties go to the bidder who was already leading (the manual bid) or, between
 * two auto-bidders, to the earlier auto-bid. The winner pays the lowest valid amount that
 * beats the next best maximum (and the manual bid), capped at their own maximum.
 * Returns at most one auto-bid step. An empty array means the manual bidder stays leading.
 */
export function autoBidResponse(args: {
  manualBidderId: string;
  manualAmountPence: number;
  bidStepPence: number;
  autoBids: AutoBidCandidate[];
}): AutoBidStep[] {
  const own = args.autoBids.find((a) => a.bidderId === args.manualBidderId);
  const leaderMax = Math.max(args.manualAmountPence, own ? own.maxAmountPence : 0);
  const others = args.autoBids
    .filter((a) => a.bidderId !== args.manualBidderId)
    .slice()
    .sort((a, b) => b.maxAmountPence - a.maxAmountPence || a.createdAtMs - b.createdAtMs);
  const winner = others.find((a) => a.maxAmountPence > leaderMax);
  if (!winner) return [];
  const nextBestAuto = others.find((a) => a.bidderId !== winner.bidderId)?.maxAmountPence ?? 0;
  const amountPence = Math.min(
    winner.maxAmountPence,
    Math.max(leaderMax, nextBestAuto) + args.bidStepPence,
  );
  return [{ bidderId: winner.bidderId, amountPence }];
}

/** Mask a bidder name for public history: "Samantha Reeve" -> "Samantha R.". */
export function maskBidderName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Bidder';
  const first = parts[0] ?? 'Bidder';
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  return last ? `${first} ${last[0]?.toUpperCase()}.` : first;
}

/* ----------------------------- password policy ---------------------------- */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 200;

export interface PasswordRule {
  key: 'length' | 'lower' | 'upper' | 'number' | 'special';
  label: string;
  test: (password: string) => boolean;
}

/** Every password must pass all rules. The same rules are repeated in the site script for fast feedback. */
export const PASSWORD_RULES: PasswordRule[] = [
  { key: 'length', label: 'At least 8 characters', test: (v) => v.length >= PASSWORD_MIN_LENGTH },
  { key: 'lower', label: 'One lowercase letter (a–z)', test: (v) => /[a-z]/.test(v) },
  { key: 'upper', label: 'One uppercase letter (A–Z)', test: (v) => /[A-Z]/.test(v) },
  { key: 'number', label: 'One number (0–9)', test: (v) => /[0-9]/.test(v) },
  { key: 'special', label: 'One special character (for example ! @ # $ %)', test: (v) => /[^A-Za-z0-9\s]/.test(v) },
];

/** Returns the labels of the rules a password does not meet yet. Empty array means the password is allowed. */
export function passwordProblems(password: string): string[] {
  const value = typeof password === 'string' ? password : '';
  return PASSWORD_RULES.filter((rule) => !rule.test(value)).map((rule) => rule.label);
}

export const passwordSchema = z
  .string()
  .max(PASSWORD_MAX_LENGTH, `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`)
  .superRefine((value, ctx) => {
    const missing = passwordProblems(value);
    if (missing.length > 0) {
      ctx.addIssue({
        code: 'custom',
        message: `Password must have: ${missing.join(', ').toLowerCase()}.`,
      });
    }
  });

/* -------------------------------- schemas --------------------------------- */

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
    password: passwordSchema,
    role: z.enum(['BUYER', 'SELLER', 'AGENCY']),
    agencyName: z.string().trim().max(160).optional().default(''),
  })
  .superRefine((value, ctx) => {
    if (value.role === 'AGENCY' && value.agencyName.trim().length < 2) {
      ctx.addIssue({ code: 'custom', path: ['agencyName'], message: 'Enter your agency name.' });
    }
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20).max(200),
  password: passwordSchema,
});

// Uploaded files are stored by the API and served at /api/v1/files/<32 hex>.<ext>.
const INTERNAL_FILE_URL = /^\/api\/v1\/files\/[a-f0-9]{32}\.(jpg|png|webp|pdf)$/;

export function isAllowedImageUrl(u: string): boolean {
  if (INTERNAL_FILE_URL.test(u)) return /\.(jpg|png|webp)$/.test(u);
  return u.startsWith('https://') && !/\.svg(\?|#|$)/i.test(u);
}

export function isAllowedDocumentUrl(u: string): boolean {
  return u.startsWith('https://') || INTERNAL_FILE_URL.test(u);
}

const httpsImageUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(isAllowedImageUrl, 'Use an https:// image link or upload a JPG, PNG or WebP photo');

const packDocumentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  url: z.string().trim().max(2048).refine(isAllowedDocumentUrl, 'Document link must be https:// or an uploaded PDF'),
});

export type PackDocument = z.infer<typeof packDocumentSchema>;

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date');

const PENCE_MIN = 100; // £1 minimum in forms; starting bids still whole pounds.

export const listingSchema = z
  .object({
    title: z.string().trim().min(5).max(140),
    description: z.string().trim().min(20).max(5000),
    addressLine1: z.string().trim().min(2).max(160),
    addressLine2: z.string().trim().max(160).optional().default(''),
    town: z.string().trim().min(2).max(100),
    postcode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/, 'Enter a valid UK postcode'),
    propertyType: z.enum(PROPERTY_TYPES),
    bedrooms: z.number().int().min(0).max(20),
    tenure: z.enum(TENURES),
    epcRating: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-G]$/, 'EPC rating must be A–G')
      .optional()
      .or(z.literal('')),
    keyFeatures: z.array(z.string().trim().min(2).max(80)).max(12).optional().default([]),
    councilTaxBand: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-H]$/, 'Council tax band must be A–H')
      .optional()
      .or(z.literal('')),
    leaseYearsRemaining: z.number().int().min(0).max(999).optional().nullable(),
    groundRentPence: z.number().int().min(0).max(MAX_PRICE_PENCE).optional().nullable(),
    serviceChargePence: z.number().int().min(0).max(MAX_PRICE_PENCE).optional().nullable(),
    auctioneerNote: z.string().trim().max(1000).optional().or(z.literal('')),
    importantNotice: z.string().trim().max(1000).optional().or(z.literal('')),
    estimatedRentPence: z.number().int().min(1).max(MAX_PRICE_PENCE).optional().nullable(),
    buyNowPence: z.number().int().min(PENCE_MIN).max(MAX_PRICE_PENCE).nullable().optional(),
    guidePricePence: z.number().int().min(PENCE_MIN).max(MAX_PRICE_PENCE),
    startingBidPence: z.number().int().min(PENCE_MIN).max(MAX_PRICE_PENCE),
    reservePricePence: z.number().int().min(PENCE_MIN).max(MAX_PRICE_PENCE),
    bidStepPence: z.number().int().min(MIN_STEP_PENCE).max(MAX_STEP_PENCE),
    auctionStartAt: isoDate,
    auctionEndAt: isoDate,
    imageUrls: z.array(httpsImageUrl).max(10).optional().default([]),
    packDocuments: z.array(packDocumentSchema).max(10).optional().default([]),
    useSampleImage: z.boolean().optional().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.reservePricePence < v.startingBidPence) {
      ctx.addIssue({
        code: 'custom',
        path: ['reservePricePence'],
        message: 'Reserve price must be the same as or higher than the starting bid',
      });
    }
    if (v.startingBidPence > v.guidePricePence) {
      ctx.addIssue({
        code: 'custom',
        path: ['startingBidPence'],
        message: 'Starting bid should not be higher than the guide price',
      });
    }
    if (v.buyNowPence != null && v.buyNowPence < v.reservePricePence) {
      ctx.addIssue({
        code: 'custom',
        path: ['buyNowPence'],
        message: 'Buy It Now price must be the same as or higher than the reserve price',
      });
    }
    const start = Date.parse(v.auctionStartAt);
    const end = Date.parse(v.auctionEndAt);
    if (!Number.isNaN(start) && !Number.isNaN(end)) {
      if (end <= start) {
        ctx.addIssue({
          code: 'custom',
          path: ['auctionEndAt'],
          message: 'Auction end must be after the start',
        });
      } else {
        const days = (end - start) / 86_400_000;
        if (days < 1) {
          ctx.addIssue({
            code: 'custom',
            path: ['auctionEndAt'],
            message: 'Auction must run for at least 1 day',
          });
        }
        if (days > 30) {
          ctx.addIssue({
            code: 'custom',
            path: ['auctionEndAt'],
            message: 'Auction must run for no more than 30 days',
          });
        }
      }
    }
    if (v.imageUrls.length === 0 && !v.useSampleImage) {
      ctx.addIssue({
        code: 'custom',
        path: ['imageUrls'],
        message: 'Add an image URL or choose the sample image',
      });
    }
  });

export const rejectListingSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const placeBidSchema = z.object({
  amountPence: z.number().int().min(1).max(MAX_PRICE_PENCE),
});

export const ID_TYPES = ['PASSPORT', 'DRIVING_LICENCE', 'NATIONAL_ID'] as const;
export type IdType = (typeof ID_TYPES)[number];

export const bidRegistrationSchema = z.object({
  idType: z.enum(ID_TYPES),
  idNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{6,20}$/, 'Enter 6 to 20 letters or numbers (no spaces).'),
  acceptTerms: z.boolean().refine((v) => v === true, 'Accept the auction terms to register.'),
});

export const autoBidSchema = z.object({
  maxAmountPence: z.number().int().min(1).max(MAX_PRICE_PENCE),
});

export const ENQUIRY_TYPES = ['VIEWING', 'VALUATION', 'CONTACT'] as const;
export type EnquiryType = (typeof ENQUIRY_TYPES)[number];

export const enquirySchema = z
  .object({
    type: z.enum(ENQUIRY_TYPES),
    listingId: z.string().trim().max(64).optional().or(z.literal('')),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
    phone: z.string().trim().max(30).optional().or(z.literal('')),
    preferredDate: z.string().trim().max(40).optional().or(z.literal('')),
    message: z.string().trim().min(5).max(2000),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'VIEWING' && !v.listingId) {
      ctx.addIssue({ code: 'custom', path: ['listingId'], message: 'Choose a lot for your viewing request.' });
    }
    if (v.type !== 'VIEWING' && v.preferredDate) {
      ctx.addIssue({ code: 'custom', path: ['preferredDate'], message: 'A preferred date only applies to viewings.' });
    }
    if (v.preferredDate) {
      const t = Date.parse(v.preferredDate);
      if (Number.isNaN(t)) {
        ctx.addIssue({ code: 'custom', path: ['preferredDate'], message: 'Enter a valid preferred date.' });
      } else if (t < Date.now() - 86_400_000) {
        ctx.addIssue({ code: 'custom', path: ['preferredDate'], message: 'Choose a date from today onwards.' });
      }
    }
  });

export const handleEnquirySchema = z.object({ handled: z.boolean() });

/* ------------------------------- API types -------------------------------- */

export interface UserDto {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  agencyName: string | null;
}

export interface BidDto {
  id: string;
  amountPence: number;
  status: BidStatus;
  bidderName: string;
  createdAt: string;
}

export interface AuctionDto {
  id: string;
  status: AuctionStatus;
  lotNumber: number;
  startAt: string;
  endAt: string;
  extensionCount: number;
  startingBidPence: number;
  bidStepPence: number;
  currentBidPence: number | null;
  reserveMet: boolean;
  endedAt: string | null;
  winningBidderId: string | null;
  minimumBidPence: number;
  serverNow: string;
}

export interface SellerListingDto {
  id: string;
  title: string;
  description: string;
  addressLine1: string;
  addressLine2: string;
  town: string;
  postcode: string;
  propertyType: PropertyType;
  bedrooms: number;
  tenure: Tenure;
  epcRating: string | null;
  keyFeatures: string[];
  councilTaxBand: string | null;
  leaseYearsRemaining: number | null;
  groundRentPence: number | null;
  serviceChargePence: number | null;
  auctioneerNote: string | null;
  importantNotice: string | null;
  guidePricePence: number;
  estimatedRentPence: number | null;
  buyNowPence: number | null;
  packDocuments: PackDocument[];
  startingBidPence: number;
  reservePricePence: number;
  bidStepPence: number;
  auctionStartAt: string;
  auctionEndAt: string;
  status: ListingStatus;
  rejectionReason: string | null;
  lotNumber: number | null;
  imageUrls: string[];
  createdAt: string;
  auction: AuctionDto | null;
}

export interface PublicListingDto {
  id: string;
  title: string;
  description: string;
  addressLine1: string;
  town: string;
  postcode: string;
  propertyType: PropertyType;
  bedrooms: number;
  tenure: Tenure;
  epcRating: string | null;
  keyFeatures: string[];
  councilTaxBand: string | null;
  leaseYearsRemaining: number | null;
  groundRentPence: number | null;
  serviceChargePence: number | null;
  auctioneerNote: string | null;
  importantNotice: string | null;
  addendumAt: string | null;
  addendumNote: string | null;
  packIssuedAt: string | null;
  contactName: string | null;
  contactRole: string | null;
  guidePricePence: number;
  estimatedRentPence: number | null;
  buyNowPence: number | null;
  packDocuments: PackDocument[];
  startingBidPence: number;
  feePence: number | null;
  status: 'UPCOMING' | 'LIVE' | 'ENDED_SOLD' | 'ENDED_UNSOLD';
  lotNumber: number;
  imageUrls: string[];
  auction: AuctionDto;
  bids: BidDto[];
  winningBidPence: number | null;
}

export interface PublicListingsResponse {
  items: PublicListingDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Whole-result totals for the search, sent only when query.stats=1. */
  stats?: {
    guideTotalPence: number;
    typeCount: number;
    typeCounts: Record<string, number>;
  };
}

export interface PaymentDto {
  id: string;
  auctionId: string;
  amountPence: number;
  currency: string;
  status: PaymentStatus;
  checkoutUrl: string | null;
  checkoutExpiresAt: string;
  paidAt: string | null;
  demoCheckout: boolean;
}

export interface BuyerBidItemDto {
  auctionId: string;
  listingId: string;
  listingTitle: string;
  yourBidPence: number;
  currentBidPence: number | null;
  status: 'LEADING' | 'OUTBID' | 'WON' | 'LOST' | 'DEPOSIT_PAID';
  payment: PaymentDto | null;
  autoBidPence: number | null;
}

export interface AutoBidDto {
  auctionId: string;
  maxAmountPence: number;
  active: boolean;
  updatedAt: string;
}

export interface BidderRegistrationDto {
  listingId: string;
  listingTitle: string;
  lotNumber: number | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  idType: IdType;
  idLast4: string;
  approvedAt: string | null;
  createdAt: string;
}

export interface EnquiryDto {
  id: string;
  type: EnquiryType;
  status: 'NEW' | 'HANDLED';
  listingId: string | null;
  listingTitle: string | null;
  name: string;
  email: string;
  phone: string;
  preferredDate: string | null;
  message: string;
  createdAt: string;
}

export interface AdminBidDto extends BidDto {
  bidderEmail: string;
}

export interface AdminListingDto extends SellerListingDto {
  sellerName: string;
  sellerEmail: string;
  bids: AdminBidDto[];
}

export interface OutboxEmailDto {
  id: string;
  toEmail: string;
  subject: string;
  body: string;
  kind: string;
  createdAt: string;
}

export interface UploadResultDto {
  url: string;
  name: string;
  kind: 'image' | 'document';
  size: number;
}

export interface AuditLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown> | null;
  createdAt: string;
  actorEmail: string | null;
}

export interface ApiErrorShape {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
    details?: Record<string, unknown>;
  };
}
