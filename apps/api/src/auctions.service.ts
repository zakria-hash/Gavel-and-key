import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { formatMoneyPence } from '@auction/contracts';
import { DomainError } from './common/errors';
import { AuditService } from './audit.service';
import { EmailService } from './email.service';
import { PrismaService } from './prisma.service';

interface LockedAuctionRow {
  id: string;
  status: string;
  reserve_price_pence: bigint;
  title: string;
  listing_id: string;
  lot_number: number | null;
}

@Injectable()
export class AuctionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuctionsService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  onModuleInit(): void {
    if (process.env.DISABLE_SCHEDULER === '1') return;
    this.timer = setInterval(() => void this.tick(), 30_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.evaluateStates();
    } catch (err) {
      this.logger.error(`Scheduler run failed: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      this.running = false;
    }
  }

  /** Move due auctions to LIVE, and end auctions whose time is up. Idempotent. */
  async evaluateStates(now = new Date()): Promise<void> {
    await this.prisma.auction.updateMany({
      where: {
        status: 'SCHEDULED',
        startAt: { lte: now },
        listing: { status: 'PUBLISHED' },
      },
      data: { status: 'LIVE' },
    });
    const due = await this.prisma.auction.findMany({
      where: { status: 'LIVE', endAt: { lte: now } },
      select: { id: true },
    });
    for (const a of due) {
      await this.finalise(a.id, now).catch((err) => {
        if (!(err instanceof DomainError)) throw err;
      });
    }
  }

  /** Lazy state check for one auction (used on read paths). */
  async syncAuction(auctionId: string, now = new Date()): Promise<void> {
    const a = await this.prisma.auction.findUnique({
      where: { id: auctionId },
      include: { listing: { select: { status: true } } },
    });
    if (!a) return;
    if (a.status === 'SCHEDULED' && a.startAt.getTime() <= now.getTime() && a.listing.status === 'PUBLISHED') {
      await this.prisma.auction.updateMany({
        where: { id: auctionId, status: 'SCHEDULED' },
        data: { status: 'LIVE' },
      });
    }
    if ((a.status === 'LIVE' || a.status === 'SCHEDULED') && a.endAt.getTime() <= now.getTime()) {
      await this.finalise(auctionId, now);
    }
  }

  /** End a live auction exactly once, under the same row lock used for bidding. */
  async finalise(auctionId: string, now = new Date()): Promise<void> {
    let soldInfo: { winnerId: string; amountPence: number; title: string; listingId: string; lotNumber: number | null } | null = null;
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<LockedAuctionRow[]>`
        SELECT a.id, a.status::text AS status, a.reserve_price_pence,
               l.title, l.id AS listing_id, l.lot_number
        FROM auctions a JOIN listings l ON l.id = a.listing_id
        WHERE a.id = ${auctionId} FOR UPDATE OF a`;
      const row = rows[0];
      if (!row) return;
      // A scheduled auction whose end time has also passed is treated as live first.
      if (row.status === 'ENDED_SOLD' || row.status === 'ENDED_UNSOLD') return;
      if (row.status !== 'LIVE' && row.status !== 'SCHEDULED') return;

      const highest = await tx.bid.findFirst({
        where: { auctionId, status: 'LEADING' },
        orderBy: { amountPence: 'desc' },
      });
      const sold = highest != null && Number(highest.amountPence) >= Number(row.reserve_price_pence);

      await tx.auction.update({
        where: { id: auctionId },
        data: sold && highest
          ? {
              status: 'ENDED_SOLD',
              endedAt: now,
              currentWinnerId: highest.bidderId,
              currentBidPence: highest.amountPence,
              reserveMet: true,
            }
          : {
              status: 'ENDED_UNSOLD',
              endedAt: now,
              currentWinnerId: null,
              reserveMet: false,
            },
      });
      await this.audit.write(tx, {
        actorId: null,
        action: sold ? 'auction.ended_sold' : 'auction.ended_unsold',
        entityType: 'auction',
        entityId: auctionId,
        details: { winningBidPence: highest ? Number(highest.amountPence) : null },
      });
      if (sold && highest) {
        soldInfo = {
          winnerId: highest.bidderId,
          amountPence: Number(highest.amountPence),
          title: row.title,
          listingId: row.listing_id,
          lotNumber: row.lot_number,
        };
      }
    });
    if (soldInfo) await this.emailAuctionWon(soldInfo);
  }

  /** Tell the winner by email (stored in the demo outbox, sent if a provider key is set). */
  async emailAuctionWon(info: { winnerId: string; amountPence: number; title: string; listingId: string; lotNumber: number | null }): Promise<void> {
    const winner = await this.prisma.user.findUnique({ where: { id: info.winnerId }, select: { email: true, fullName: true } });
    if (!winner) return;
    const webUrl = process.env.WEB_URL ?? 'http://127.0.0.1:3000';
    await this.email.send(
      winner.email,
      `You won: ${info.title}`,
      `Hello ${winner.fullName},\n\nCongratulations. You are the winning bidder for ${info.title}${info.lotNumber ? ` (Lot ${info.lotNumber})` : ''} at ${formatMoneyPence(info.amountPence)}.\n\nPay the buyer reservation fee (example) within 24 hours from your account:\n${webUrl}/account.html\n\nGavel & Key (demo)`,
      'AUCTION_WON',
    );
  }

  /** Admin approve: lock listing, create auction with next lot number, audit. */
  async approveListing(adminId: string, listingId: string, now = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          auction_start_at: Date;
          auction_end_at: Date;
          starting_bid_pence: bigint;
          bid_step_pence: bigint;
          reserve_price_pence: bigint;
        }>
      >`
        SELECT id, status::text AS status, auction_start_at, auction_end_at,
               starting_bid_pence, bid_step_pence, reserve_price_pence
        FROM listings WHERE id = ${listingId} FOR UPDATE`;
      const row = rows[0];
      if (!row) throw new DomainError('LISTING_NOT_FOUND', 404, 'Listing not found.');
      if (row.status !== 'PENDING_REVIEW') {
        throw new DomainError('LISTING_NOT_PENDING', 409, 'This listing has already been decided.');
      }
      // Serialise lot-number allocation so two approvals at the same moment cannot take one number.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(733100001)`;
      const lotRows = await tx.$queryRaw<Array<{ next: number }>>`
        SELECT COALESCE(MAX(lot_number), 0) + 1 AS next FROM listings`;
      const lotNumber = Number(lotRows[0]?.next ?? 1);
      await tx.auction.create({
        data: {
          listingId,
          status: row.auction_start_at.getTime() <= now.getTime() ? 'LIVE' : 'SCHEDULED',
          startAt: row.auction_start_at,
          endAt: row.auction_end_at,
          originalEndAt: row.auction_end_at,
          startingBidPence: row.starting_bid_pence,
          bidStepPence: row.bid_step_pence,
          reservePricePence: row.reserve_price_pence,
        },
      });
      await tx.listing.update({
        where: { id: listingId },
        data: { status: 'PUBLISHED', lotNumber, approvedAt: now, rejectionReason: null },
      });
      await this.audit.write(tx, {
        actorId: adminId,
        action: 'listing.approved',
        entityType: 'listing',
        entityId: listingId,
        details: { lotNumber },
      });
    });
  }

  /** Admin reject: reason required, audit in the same transaction. */
  async rejectListing(adminId: string, listingId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT id, status::text AS status FROM listings WHERE id = ${listingId} FOR UPDATE`;
      const row = rows[0];
      if (!row) throw new DomainError('LISTING_NOT_FOUND', 404, 'Listing not found.');
      if (row.status !== 'PENDING_REVIEW') {
        throw new DomainError('LISTING_NOT_PENDING', 409, 'This listing has already been decided.');
      }
      await tx.listing.update({
        where: { id: listingId },
        data: { status: 'REJECTED', rejectionReason: reason },
      });
      await this.audit.write(tx, {
        actorId: adminId,
        action: 'listing.rejected',
        entityType: 'listing',
        entityId: listingId,
        details: { reason },
      });
    });
  }
}
