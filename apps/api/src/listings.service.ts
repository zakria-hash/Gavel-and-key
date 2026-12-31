import { Injectable } from '@nestjs/common';
import {
  listingSchema,
  PROPERTY_TYPES,
  SAMPLE_IMAGE,
  type PropertyType,
  type PublicListingDto,
  type PublicListingsResponse,
  type SellerListingDto,
} from '@auction/contracts';
import type { Prisma } from '@prisma/client';
import { DomainError } from './common/errors';
import { parseWith } from './common/http';
import { toPublicListingDto, toSellerListingDto } from './common/dto';
import { AuctionsService } from './auctions.service';
import { PrismaService } from './prisma.service';

type ListingInput = ReturnType<typeof listingSchema.parse>;

@Injectable()
export class ListingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auctions: AuctionsService,
  ) {}

  private imagesFor(input: ListingInput) {
    const urls = input.imageUrls.length > 0 ? input.imageUrls : [SAMPLE_IMAGE];
    return urls.map((url, index) => ({ url, altText: input.title, sortOrder: index }));
  }

  private dataFor(input: ListingInput) {
    return {
      title: input.title,
      description: input.description,
      addressLine1: input.addressLine1,
      addressLine2: input.addressLine2 ?? '',
      town: input.town,
      postcode: input.postcode,
      propertyType: input.propertyType,
      bedrooms: input.bedrooms,
      tenure: input.tenure,
      epcRating: input.epcRating ? input.epcRating : null,
      keyFeatures: input.keyFeatures ?? [],
      councilTaxBand: input.councilTaxBand ? input.councilTaxBand : null,
      leaseYearsRemaining: input.leaseYearsRemaining ?? null,
      groundRentPence: input.groundRentPence == null ? null : BigInt(input.groundRentPence),
      serviceChargePence: input.serviceChargePence == null ? null : BigInt(input.serviceChargePence),
      auctioneerNote: input.auctioneerNote ? input.auctioneerNote : null,
      importantNotice: input.importantNotice ? input.importantNotice : null,
      guidePricePence: BigInt(input.guidePricePence),
      estimatedRentPence: input.estimatedRentPence == null ? null : BigInt(input.estimatedRentPence),
      buyNowPence: input.buyNowPence == null ? null : BigInt(input.buyNowPence),
      packDocuments: (input.packDocuments ?? []) as Prisma.InputJsonValue,
      startingBidPence: BigInt(input.startingBidPence),
      reservePricePence: BigInt(input.reservePricePence),
      bidStepPence: BigInt(input.bidStepPence),
      auctionStartAt: new Date(input.auctionStartAt),
      auctionEndAt: new Date(input.auctionEndAt),
    };
  }

  async create(sellerId: string, body: unknown): Promise<SellerListingDto> {
    const input = parseWith(listingSchema, body);
    const now = new Date();
    const listing = await this.prisma.listing.create({
      data: {
        ...this.dataFor(input),
        sellerId,
        status: 'DRAFT',
        images: { create: this.imagesFor(input) },
      },
      include: { images: { orderBy: { sortOrder: 'asc' } }, auction: true },
    });
    return toSellerListingDto(listing, now);
  }

  async update(sellerId: string, listingId: string, body: unknown): Promise<SellerListingDto> {
    const input = parseWith(listingSchema, body);
    const now = new Date();
    const existing = await this.prisma.listing.findFirst({
      where: { id: listingId, sellerId },
    });
    if (!existing) throw new DomainError('LISTING_NOT_FOUND', 404, 'Listing not found.');
    if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
      throw new DomainError('LISTING_LOCKED', 409, 'This listing cannot be edited in its current state.');
    }
    const listing = await this.prisma.$transaction(async (tx) => {
      await tx.listingImage.deleteMany({ where: { listingId } });
      return tx.listing.update({
        where: { id: listingId },
        data: {
          ...this.dataFor(input),
          images: { create: this.imagesFor(input) },
        },
        include: { images: { orderBy: { sortOrder: 'asc' } }, auction: true },
      });
    });
    return toSellerListingDto(listing, now);
  }

  async submit(sellerId: string, listingId: string, now = new Date()): Promise<SellerListingDto> {
    const existing = await this.prisma.listing.findFirst({ where: { id: listingId, sellerId } });
    if (!existing) throw new DomainError('LISTING_NOT_FOUND', 404, 'Listing not found.');
    if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
      throw new DomainError('LISTING_LOCKED', 409, 'This listing has already been submitted.');
    }
    if (existing.auctionStartAt.getTime() <= now.getTime()) {
      throw new DomainError(
        'START_IN_PAST',
        400,
        'The auction start time must be in the future. Update the dates before submitting.',
        { auctionStartAt: 'Choose a start date and time in the future.' },
      );
    }
    const listing = await this.prisma.listing.update({
      where: { id: listingId },
      data: { status: 'PENDING_REVIEW', submittedAt: now, rejectionReason: null },
      include: { images: { orderBy: { sortOrder: 'asc' } }, auction: true },
    });
    return toSellerListingDto(listing, now);
  }

  async sellerList(sellerId: string): Promise<SellerListingDto[]> {
    const now = new Date();
    const rows = await this.prisma.listing.findMany({
      where: { sellerId },
      orderBy: { createdAt: 'desc' },
      include: { images: { orderBy: { sortOrder: 'asc' } }, auction: true },
    });
    return rows.map((r) => toSellerListingDto(r, now));
  }

  async sellerGet(sellerId: string, listingId: string): Promise<SellerListingDto> {
    const now = new Date();
    const row = await this.prisma.listing.findFirst({
      where: { id: listingId, sellerId },
      include: { images: { orderBy: { sortOrder: 'asc' } }, auction: true },
    });
    if (!row) throw new DomainError('LISTING_NOT_FOUND', 404, 'Listing not found.');
    return toSellerListingDto(row, now);
  }

  async publicList(query: Record<string, unknown>): Promise<PublicListingsResponse> {
    const now = new Date();
    await this.auctions.evaluateStates(now);

    const q = typeof query.q === 'string' ? query.q.trim() : '';
    const type = typeof query.type === 'string' && PROPERTY_TYPES.includes(query.type as PropertyType)
      ? (query.type as PropertyType)
      : undefined;
    const beds = this.intParam(query.beds);
    const minPrice = this.intParam(query.minPricePence);
    const maxPrice = this.intParam(query.maxPricePence);
    const statusParam = typeof query.status === 'string' ? query.status : '';
    const sort = typeof query.sort === 'string' ? query.sort : 'ending';
    const page = Math.max(1, this.intParam(query.page) ?? 1);
    const pageSize = Math.min(48, Math.max(1, this.intParam(query.pageSize) ?? 12));

    const statusFilter: Prisma.EnumAuctionStatusFilter =
      statusParam === 'ended'
        ? { in: ['ENDED_SOLD', 'ENDED_UNSOLD'] }
        : statusParam === 'live'
          ? { in: ['LIVE'] }
          : statusParam === 'upcoming'
            ? { in: ['SCHEDULED'] }
            : { in: ['LIVE', 'SCHEDULED'] };

    const where: Prisma.ListingWhereInput = {
      status: 'PUBLISHED',
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { town: { contains: q, mode: 'insensitive' } },
              { postcode: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(type ? { propertyType: type } : {}),
      ...(beds != null ? { bedrooms: { gte: beds } } : {}),
      ...(minPrice != null || maxPrice != null
        ? {
            guidePricePence: {
              ...(minPrice != null ? { gte: BigInt(minPrice) } : {}),
              ...(maxPrice != null ? { lte: BigInt(maxPrice) } : {}),
            },
          }
        : {}),
      auction: { is: { status: statusFilter } },
    };

    const orderBy: Prisma.ListingOrderByWithRelationInput[] =
      sort === 'price_asc'
        ? [{ guidePricePence: 'asc' }, { id: 'asc' }]
        : sort === 'newest'
          ? [{ createdAt: 'desc' }, { id: 'asc' }]
          : [{ auction: { endAt: 'asc' } }, { id: 'asc' }];

    const [rows, total] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { images: { orderBy: { sortOrder: 'asc' } }, auction: true },
      }),
      this.prisma.listing.count({ where }),
    ]);

    let stats: PublicListingsResponse['stats'];
    if (query.stats === '1') {
      const [agg, groups] = await Promise.all([
        this.prisma.listing.aggregate({ where, _sum: { guidePricePence: true } }),
        this.prisma.listing.groupBy({ by: ['propertyType'], where, _count: { _all: true } }),
      ]);
      stats = {
        guideTotalPence: Number(agg._sum.guidePricePence ?? BigInt(0)),
        typeCount: groups.length,
        typeCounts: Object.fromEntries(groups.map((g) => [g.propertyType, g._count._all])),
      };
    }
    const items: PublicListingDto[] = rows
      .filter((r) => r.auction != null)
      .map((r) => toPublicListingDto(r, [], now));
    return { items, total, page, pageSize, ...(stats ? { stats } : {}) };
  }

  async publicGet(id: string): Promise<PublicListingDto> {
    const now = new Date();
    const first = await this.prisma.listing.findFirst({
      where: { id, status: 'PUBLISHED' },
      include: { auction: true },
    });
    if (!first || !first.auction) throw new DomainError('LISTING_NOT_FOUND', 404, 'Property not found.');
    await this.auctions.syncAuction(first.auction.id, now);
    const listing = await this.prisma.listing.findFirst({
      where: { id, status: 'PUBLISHED' },
      include: {
        images: { orderBy: { sortOrder: 'asc' } },
        auction: {
          include: {
            bids: {
              take: 50,
              orderBy: [{ createdAt: 'desc' }],
              include: { bidder: { select: { fullName: true } } },
            },
          },
        },
      },
    });
    if (!listing || !listing.auction) throw new DomainError('LISTING_NOT_FOUND', 404, 'Property not found.');
    const { bids, ...auction } = listing.auction;
    return toPublicListingDto({ ...listing, auction }, bids, now);
  }

  private intParam(v: unknown): number | null {
    if (typeof v !== 'string' || v.trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
  }
}
