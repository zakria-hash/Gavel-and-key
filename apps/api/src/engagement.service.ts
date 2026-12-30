import { Injectable } from '@nestjs/common';
import {
  bidRegistrationSchema,
  enquirySchema,
  handleEnquirySchema,
  ENQUIRY_TYPES,
  type BidderRegistrationDto,
  type EnquiryDto,
  type EnquiryType,
  type IdType,
  type PublicListingDto,
} from '@auction/contracts';
import type { Prisma } from '@prisma/client';
import { DomainError } from './common/errors';
import { parseWith } from './common/http';
import { toPublicListingDto } from './common/dto';
import { AuditService } from './audit.service';
import { AuctionsService } from './auctions.service';
import { PrismaService } from './prisma.service';

type EnquiryWithListing = Prisma.EnquiryGetPayload<{
  include: { listing: { select: { title: true } } };
}>;

function toEnquiryDto(e: EnquiryWithListing): EnquiryDto {
  return {
    id: e.id,
    type: e.type as EnquiryType,
    status: e.status,
    listingId: e.listingId,
    listingTitle: e.listing?.title ?? null,
    name: e.name,
    email: e.email,
    phone: e.phone,
    preferredDate: e.preferredDate ? e.preferredDate.toISOString() : null,
    message: e.message,
    createdAt: e.createdAt.toISOString(),
  };
}

@Injectable()
export class EngagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auctions: AuctionsService,
    private readonly audit: AuditService,
  ) {}

  private async publishedListing(listingId: string) {
    const listing = await this.prisma.listing.findFirst({
      where: { id: listingId, status: 'PUBLISHED' },
      include: { auction: true },
    });
    if (!listing || !listing.auction) {
      throw new DomainError('LISTING_NOT_FOUND', 404, 'Property not found.');
    }
    return listing;
  }

  /* ------------------------------- watchlist ------------------------------ */

  async watch(userId: string, listingId: string): Promise<{ watching: boolean }> {
    await this.publishedListing(listingId);
    await this.prisma.watchlistItem.upsert({
      where: { userId_listingId: { userId, listingId } },
      update: {},
      create: { userId, listingId },
    });
    return { watching: true };
  }

  async unwatch(userId: string, listingId: string): Promise<{ watching: boolean }> {
    await this.prisma.watchlistItem.deleteMany({ where: { userId, listingId } });
    return { watching: false };
  }

  async watchIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.watchlistItem.findMany({
      where: { userId },
      select: { listingId: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => r.listingId);
  }

  async watchlist(userId: string): Promise<{ items: PublicListingDto[] }> {
    const now = new Date();
    await this.auctions.evaluateStates(now);
    const rows = await this.prisma.watchlistItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        listing: {
          include: { images: { orderBy: { sortOrder: 'asc' } }, auction: true },
        },
      },
    });
    const items: PublicListingDto[] = [];
    for (const row of rows) {
      const l = row.listing;
      if (l.status !== 'PUBLISHED' || !l.auction) continue;
      items.push(toPublicListingDto(l, [], now));
    }
    return { items };
  }

  /* --------------------------- bidder registration -------------------------- */

  async registerBidder(userId: string, listingId: string, body: unknown): Promise<BidderRegistrationDto> {
    const input = parseWith(bidRegistrationSchema, body);
    const listing = await this.publishedListing(listingId);
    if (listing.sellerId === userId) {
      throw new DomainError('SELLER_CANNOT_BID', 403, 'You cannot register to bid on your own listing.');
    }
    const now = new Date();
    const last4 = input.idNumber.slice(-4).toUpperCase();
    // Demo check only: we keep the document type and the last 4 characters, never the full number.
    const row = await this.prisma.bidderRegistration.upsert({
      where: { userId_listingId: { userId, listingId } },
      update: {
        status: 'APPROVED',
        idType: input.idType,
        idLast4: last4,
        termsAcceptedAt: now,
        approvedAt: now,
      },
      create: {
        userId,
        listingId,
        status: 'APPROVED',
        idType: input.idType,
        idLast4: last4,
        termsAcceptedAt: now,
        approvedAt: now,
      },
    });
    await this.audit.write(this.prisma, {
      actorId: userId,
      action: 'bidder.registered',
      entityType: 'listing',
      entityId: listingId,
      details: { idType: input.idType, demoCheck: true },
    });
    return {
      listingId,
      listingTitle: listing.title,
      lotNumber: listing.lotNumber,
      status: row.status,
      idType: row.idType as IdType,
      idLast4: row.idLast4,
      approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async registrations(userId: string): Promise<BidderRegistrationDto[]> {
    const rows = await this.prisma.bidderRegistration.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { listing: { select: { title: true, lotNumber: true } } },
    });
    return rows.map((r) => ({
      listingId: r.listingId,
      listingTitle: r.listing.title,
      lotNumber: r.listing.lotNumber,
      status: r.status,
      idType: r.idType as IdType,
      idLast4: r.idLast4,
      approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /* -------------------------------- enquiries ------------------------------- */

  async createEnquiry(userId: string | null, body: unknown): Promise<EnquiryDto> {
    const input = parseWith(enquirySchema, body);
    let listingId: string | null = null;
    if (input.type === 'VIEWING') {
      const listingIdValue = input.listingId || '';
      const listing = await this.prisma.listing.findFirst({
        where: { id: listingIdValue, status: 'PUBLISHED' },
        select: { id: true },
      });
      if (!listing) {
        throw new DomainError('LISTING_NOT_FOUND', 404, 'That lot could not be found.', {
          listingId: 'Choose a current lot.',
        });
      }
      listingId = listing.id;
    }
    const preferredDate = input.preferredDate ? new Date(input.preferredDate) : null;
    const row = await this.prisma.enquiry.create({
      data: {
        type: input.type,
        status: 'NEW',
        listingId,
        userId,
        name: input.name,
        email: input.email,
        phone: input.phone || '',
        preferredDate,
        message: input.message,
      },
      include: { listing: { select: { title: true } } },
    });
    await this.audit.write(this.prisma, {
      actorId: userId,
      action: 'enquiry.received',
      entityType: 'enquiry',
      entityId: row.id,
      details: { type: input.type, listingId },
    });
    return toEnquiryDto(row);
  }

  async adminList(type?: string): Promise<EnquiryDto[]> {
    const where: Prisma.EnquiryWhereInput =
      type && ENQUIRY_TYPES.includes(type as EnquiryType) ? { type: type as EnquiryType } : {};
    const rows = await this.prisma.enquiry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { listing: { select: { title: true } } },
    });
    return rows.map(toEnquiryDto);
  }

  async handleEnquiry(adminId: string, id: string, body: unknown): Promise<EnquiryDto> {
    const { handled } = parseWith(handleEnquirySchema, body);
    const existing = await this.prisma.enquiry.findUnique({ where: { id } });
    if (!existing) throw new DomainError('ENQUIRY_NOT_FOUND', 404, 'Enquiry not found.');
    const row = await this.prisma.enquiry.update({
      where: { id },
      data: { status: handled ? 'HANDLED' : 'NEW' },
      include: { listing: { select: { title: true } } },
    });
    await this.audit.write(this.prisma, {
      actorId: adminId,
      action: handled ? 'enquiry.handled' : 'enquiry.reopened',
      entityType: 'enquiry',
      entityId: id,
    });
    return toEnquiryDto(row);
  }
}
