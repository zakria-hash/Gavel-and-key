import { Injectable } from '@nestjs/common';
import {
  rejectListingSchema,
  type AdminListingDto,
  type ListingStatus,
} from '@auction/contracts';
import { DomainError } from './common/errors';
import { parseWith } from './common/http';
import { toAuctionDtoWithLot, toSellerListingDto } from './common/dto';
import { AuctionsService } from './auctions.service';
import { PrismaService } from './prisma.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auctions: AuctionsService,
  ) {}

  private async mapListing(id: string): Promise<AdminListingDto> {
    const now = new Date();
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: {
        seller: { select: { fullName: true, email: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        auction: {
          include: {
            bids: {
              orderBy: { createdAt: 'desc' },
              include: { bidder: { select: { fullName: true, email: true } } },
            },
          },
        },
      },
    });
    if (!listing) throw new DomainError('LISTING_NOT_FOUND', 404, 'Listing not found.');
    const { auction, ...rest } = listing;
    const sellerDto = toSellerListingDto(
      { ...rest, auction: auction ? { ...auction, bids: undefined as never } : null } as never,
      now,
    );
    return {
      ...sellerDto,
      auction: auction
        ? { ...toAuctionDtoWithLot(auction, listing.lotNumber ?? 0, now), status: auction.status }
        : null,
      sellerName: listing.seller.fullName,
      sellerEmail: listing.seller.email,
      bids: (auction?.bids ?? []).map((b) => ({
        id: b.id,
        amountPence: Number(b.amountPence),
        status: b.status,
        bidderName: b.bidder.fullName,
        bidderEmail: b.bidder.email,
        createdAt: b.createdAt.toISOString(),
      })),
    };
  }

  async queue(status: string | undefined): Promise<AdminListingDto[]> {
    const allowed: ListingStatus[] = ['DRAFT', 'PENDING_REVIEW', 'REJECTED', 'PUBLISHED', 'WITHDRAWN'];
    const where =
      status && allowed.includes(status as ListingStatus)
        ? { status: status as ListingStatus }
        : { status: 'PENDING_REVIEW' as ListingStatus };
    const rows = await this.prisma.listing.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      select: { id: true },
    });
    const out: AdminListingDto[] = [];
    for (const r of rows) out.push(await this.mapListing(r.id));
    return out;
  }

  get(listingId: string): Promise<AdminListingDto> {
    return this.mapListing(listingId);
  }

  async approve(adminId: string, listingId: string): Promise<AdminListingDto> {
    await this.auctions.approveListing(adminId, listingId);
    return this.mapListing(listingId);
  }

  async reject(adminId: string, listingId: string, body: unknown): Promise<AdminListingDto> {
    const { reason } = parseWith(rejectListingSchema, body);
    await this.auctions.rejectListing(adminId, listingId, reason);
    return this.mapListing(listingId);
  }
}
