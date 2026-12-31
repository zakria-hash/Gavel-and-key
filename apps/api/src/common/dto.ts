import type {
  AuctionDto,
  BidDto,
  PackDocument,
  PaymentDto,
  PublicListingDto,
  SellerListingDto,
  UserDto,
} from '@auction/contracts';
import { maskBidderName, minimumAcceptableBid, reservationFeePence } from '@auction/contracts';
import type {
  Auction,
  Bid,
  Listing,
  ListingImage,
  Payment,
  User,
} from '@prisma/client';

export function toUserDto(u: User): UserDto {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    agencyName: u.agencyName ?? null,
  };
}

export function toAuctionDto(a: Auction, now: Date): AuctionDto {
  const currentBidPence = a.currentBidPence == null ? null : Number(a.currentBidPence);
  const startingBidPence = Number(a.startingBidPence);
  const bidStepPence = Number(a.bidStepPence);
  return {
    id: a.id,
    status: a.status,
    lotNumber: 0, // filled by caller from listing
    startAt: a.startAt.toISOString(),
    endAt: a.endAt.toISOString(),
    extensionCount: a.extensionCount,
    startingBidPence,
    bidStepPence,
    currentBidPence,
    reserveMet: a.reserveMet,
    endedAt: a.endedAt ? a.endedAt.toISOString() : null,
    winningBidderId: a.currentWinnerId,
    minimumBidPence: minimumAcceptableBid({ startingBidPence, currentBidPence, bidStepPence }),
    serverNow: now.toISOString(),
  };
}

export function toAuctionDtoWithLot(a: Auction, lotNumber: number, now: Date): AuctionDto {
  return { ...toAuctionDto(a, now), lotNumber };
}

type ListingWithImages = Listing & { images: ListingImage[] };
type ListingFull = ListingWithImages & { auction: Auction | null };

/** Keep only well-formed { name, url } entries from the stored JSON. */
export function parsePackDocuments(value: unknown): PackDocument[] {
  if (!Array.isArray(value)) return [];
  const out: PackDocument[] = [];
  for (const item of value) {
    if (item && typeof item === 'object') {
      const name = (item as { name?: unknown }).name;
      const url = (item as { url?: unknown }).url;
      if (typeof name === 'string' && typeof url === 'string' && name.trim() && url.trim()) {
        out.push({ name: name.slice(0, 120), url: url.slice(0, 2048) });
      }
    }
  }
  return out;
}

export function toSellerListingDto(l: ListingFull, now: Date): SellerListingDto {
  return {
    id: l.id,
    title: l.title,
    description: l.description,
    addressLine1: l.addressLine1,
    addressLine2: l.addressLine2,
    town: l.town,
    postcode: l.postcode,
    propertyType: l.propertyType,
    bedrooms: l.bedrooms,
    tenure: l.tenure,
    epcRating: l.epcRating,
    keyFeatures: l.keyFeatures,
    councilTaxBand: l.councilTaxBand,
    leaseYearsRemaining: l.leaseYearsRemaining,
    groundRentPence: l.groundRentPence == null ? null : Number(l.groundRentPence),
    serviceChargePence: l.serviceChargePence == null ? null : Number(l.serviceChargePence),
    auctioneerNote: l.auctioneerNote,
    importantNotice: l.importantNotice,
    guidePricePence: Number(l.guidePricePence),
    estimatedRentPence: l.estimatedRentPence == null ? null : Number(l.estimatedRentPence),
    buyNowPence: l.buyNowPence == null ? null : Number(l.buyNowPence),
    packDocuments: parsePackDocuments(l.packDocuments),
    startingBidPence: Number(l.startingBidPence),
    reservePricePence: Number(l.reservePricePence),
    bidStepPence: Number(l.bidStepPence),
    auctionStartAt: l.auctionStartAt.toISOString(),
    auctionEndAt: l.auctionEndAt.toISOString(),
    status: l.status,
    rejectionReason: l.rejectionReason,
    lotNumber: l.lotNumber,
    imageUrls: [...l.images].sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.url),
    createdAt: l.createdAt.toISOString(),
    auction: l.auction ? toAuctionDtoWithLot(l.auction, l.lotNumber ?? 0, now) : null,
  };
}

export function publicStatus(l: ListingFull): PublicListingDto['status'] {
  if (!l.auction) return 'UPCOMING';
  if (l.auction.status === 'SCHEDULED') return 'UPCOMING';
  if (l.auction.status === 'LIVE') return 'LIVE';
  return l.auction.status; // ENDED_SOLD | ENDED_UNSOLD
}

export function toPublicBidDto(b: Bid & { bidder: Pick<User, 'fullName'> }): BidDto {
  return {
    id: b.id,
    amountPence: Number(b.amountPence),
    status: b.status,
    bidderName: maskBidderName(b.bidder.fullName),
    createdAt: b.createdAt.toISOString(),
  };
}

export function toPublicListingDto(
  l: ListingFull,
  bids: (Bid & { bidder: Pick<User, 'fullName'> })[],
  now: Date,
): PublicListingDto {
  const status = publicStatus(l);
  const auction = l.auction!;
  const winningBidPence =
    auction.status === 'ENDED_SOLD' && auction.currentBidPence != null
      ? Number(auction.currentBidPence)
      : null;
  return {
    id: l.id,
    title: l.title,
    description: l.description,
    addressLine1: l.addressLine1,
    town: l.town,
    postcode: l.postcode,
    propertyType: l.propertyType,
    bedrooms: l.bedrooms,
    tenure: l.tenure,
    epcRating: l.epcRating,
    keyFeatures: l.keyFeatures,
    councilTaxBand: l.councilTaxBand,
    leaseYearsRemaining: l.leaseYearsRemaining,
    groundRentPence: l.groundRentPence == null ? null : Number(l.groundRentPence),
    serviceChargePence: l.serviceChargePence == null ? null : Number(l.serviceChargePence),
    auctioneerNote: l.auctioneerNote,
    importantNotice: l.importantNotice,
    addendumAt: l.addendumAt ? l.addendumAt.toISOString() : null,
    addendumNote: l.addendumNote,
    packIssuedAt: l.packIssuedAt ? l.packIssuedAt.toISOString() : null,
    contactName: l.contactName,
    contactRole: l.contactRole,
    guidePricePence: Number(l.guidePricePence),
    estimatedRentPence: l.estimatedRentPence == null ? null : Number(l.estimatedRentPence),
    buyNowPence: l.buyNowPence == null ? null : Number(l.buyNowPence),
    packDocuments: parsePackDocuments(l.packDocuments),
    startingBidPence: Number(l.startingBidPence),
    feePence: reservationFeePence(Number(auction.currentBidPence ?? l.startingBidPence)),
    status,
    lotNumber: l.lotNumber ?? 0,
    imageUrls: [...l.images].sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.url),
    auction: toAuctionDtoWithLot(auction, l.lotNumber ?? 0, now),
    bids: bids.map(toPublicBidDto),
    winningBidPence,
  };
}

export function toPaymentDto(
  p: Payment,
  checkoutUrl: string | null,
  demoCheckout: boolean,
): PaymentDto {
  return {
    id: p.id,
    auctionId: p.auctionId,
    amountPence: Number(p.amountPence),
    currency: p.currency,
    status: p.status,
    checkoutUrl,
    checkoutExpiresAt: p.checkoutExpiresAt.toISOString(),
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    demoCheckout,
  };
}
