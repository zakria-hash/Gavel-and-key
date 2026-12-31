import { Injectable } from '@nestjs/common';
import {
  autoBidResponse,
  autoBidSchema,
  extendedEndAt,
  formatMoneyPence,
  isValidBidAmount,
  minimumAcceptableBid,
  placeBidSchema,
  type AuctionDto,
  type AutoBidCandidate,
  type AutoBidDto,
  type BidDto,
  type BuyerBidItemDto,
  type PaymentDto,
} from '@auction/contracts';
import type { AutoBid, Prisma } from '@prisma/client';
import { DomainError } from './common/errors';
import { parseWith } from './common/http';
import { toAuctionDtoWithLot } from './common/dto';
import { AuditService } from './audit.service';
import { EmailService } from './email.service';
import { PrismaService } from './prisma.service';

interface OutbidNotice {
  bidderId: string;
  title: string;
  listingId: string;
  amountPence: number;
}

export interface PlaceBidResult {
  bid: BidDto;
  extended: boolean;
  newEndAt: string | null;
  auction: AuctionDto;
  leading: boolean;
  outbidByAutoBid: boolean;
}

export interface AutoBidResult {
  autoBid: AutoBidDto;
  leading: boolean;
  placedBid: boolean;
  extended: boolean;
  newEndAt: string | null;
  auction: AuctionDto;
}

interface LockedAuctionBidRow {
  id: string;
  status: string;
  start_at: Date;
  end_at: Date;
  extension_count: number;
  starting_bid_pence: bigint;
  bid_step_pence: bigint;
  reserve_price_pence: bigint;
  current_bid_pence: bigint | null;
  current_winner_id: string | null;
  seller_id: string;
  lot_number: number;
  listing_id: string;
  listing_title: string;
  buy_now_pence: bigint | null;
}

function toAutoBidDto(a: AutoBid): AutoBidDto {
  return {
    auctionId: a.auctionId,
    maxAmountPence: Number(a.maxAmountPence),
    active: a.active,
    updatedAt: a.updatedAt.toISOString(),
  };
}

@Injectable()
export class BidsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  private async emailOutbid(notice: OutbidNotice, webUrl: string): Promise<void> {
    const bidder = await this.prisma.user.findUnique({
      where: { id: notice.bidderId },
      select: { email: true, fullName: true },
    });
    if (!bidder) return;
    await this.email.send(
      bidder.email,
      `You have been outbid: ${notice.title}`,
      `Hello ${bidder.fullName},\n\nThe highest bid on ${notice.title} is now ${formatMoneyPence(notice.amountPence)}. Bid again before the auction closes:\n${webUrl}/property.html?lot=${notice.listingId}\n\nGavel & Key (demo)`,
      'OUTBID',
    );
  }

  /** Bidding needs an approved (demo) bidder registration for the lot. */
  private async requireRegistration(
    tx: Prisma.TransactionClient,
    userId: string,
    listingId: string,
  ): Promise<void> {
    const reg = await tx.bidderRegistration.findUnique({
      where: { userId_listingId: { userId, listingId } },
    });
    if (!reg || reg.status !== 'APPROVED') {
      throw new DomainError(
        'BIDDER_NOT_REGISTERED',
        403,
        'Register to bid for this lot before you bid.',
        undefined,
        { listingId },
      );
    }
  }

  private async lockAuction(
    tx: Prisma.TransactionClient,
    auctionId: string,
  ): Promise<LockedAuctionBidRow> {
    const rows = await tx.$queryRaw<LockedAuctionBidRow[]>`
      SELECT a.id, a.status::text AS status, a.start_at, a.end_at, a.extension_count,
             a.starting_bid_pence, a.bid_step_pence, a.reserve_price_pence,
             a.current_bid_pence, a.current_winner_id, l.seller_id, l.lot_number, l.id AS listing_id,
             l.title AS listing_title, l.buy_now_pence
      FROM auctions a JOIN listings l ON l.id = a.listing_id
      WHERE a.id = ${auctionId}
      FOR UPDATE OF a`;
    const row = rows[0];
    if (!row) throw new DomainError('AUCTION_NOT_FOUND', 404, 'Auction not found.');
    return row;
  }

  private async activeAutoBids(
    tx: Prisma.TransactionClient,
    auctionId: string,
  ): Promise<AutoBidCandidate[]> {
    const rows = await tx.autoBid.findMany({
      where: { auctionId, active: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((a) => ({
      bidderId: a.bidderId,
      maxAmountPence: Number(a.maxAmountPence),
      createdAtMs: a.createdAt.getTime(),
    }));
  }

  async placeBid(userId: string, auctionId: string, body: unknown): Promise<PlaceBidResult> {
    const { amountPence } = parseWith(placeBidSchema, body);
    const now = new Date();
    const outbidNotices: OutbidNotice[] = [];

    const result = await this.prisma.$transaction(async (tx) => {
      const row = await this.lockAuction(tx, auctionId);
      if (row.status === 'ENDED_SOLD' || row.status === 'ENDED_UNSOLD') {
        throw new DomainError('AUCTION_ENDED', 409, 'This auction has ended.');
      }
      if (now.getTime() >= row.end_at.getTime()) {
        throw new DomainError('AUCTION_ENDED', 409, 'This auction has ended.');
      }
      if (row.seller_id === userId) {
        throw new DomainError('SELLER_CANNOT_BID', 403, 'You cannot bid on your own listing.');
      }
      await this.requireRegistration(tx, userId, row.listing_id);

      const state = {
        startingBidPence: Number(row.starting_bid_pence),
        currentBidPence: row.current_bid_pence == null ? null : Number(row.current_bid_pence),
        bidStepPence: Number(row.bid_step_pence),
      };
      const minimum = minimumAcceptableBid(state);
      if (amountPence < minimum) {
        throw new DomainError(
          'BID_TOO_LOW',
          400,
          `Your bid is below the minimum. The minimum acceptable bid is ${formatMoneyPence(minimum)}.`,
          { amountPence: `Enter at least ${formatMoneyPence(minimum)}.` },
          { minimumBidPence: minimum },
        );
      }
      if (!isValidBidAmount(amountPence, state)) {
        throw new DomainError(
          'BID_OFF_STEP',
          400,
          `Bids must go up in steps of ${formatMoneyPence(state.bidStepPence)} from the starting bid. The minimum acceptable bid is ${formatMoneyPence(minimum)}.`,
          { amountPence: `Use ${formatMoneyPence(minimum)} or a valid step above it.` },
          { minimumBidPence: minimum, bidStepPence: state.bidStepPence },
        );
      }

      const becameLive = row.status === 'SCHEDULED' && now.getTime() >= row.start_at.getTime();
      if (row.status !== 'LIVE' && !becameLive) {
        throw new DomainError('AUCTION_NOT_LIVE', 409, 'This auction has not started yet.');
      }

      await tx.bid.updateMany({
        where: { auctionId, status: 'LEADING' },
        data: { status: 'OUTBID' },
      });
      const bid = await tx.bid.create({
        data: { auctionId, bidderId: userId, amountPence: BigInt(amountPence), status: 'LEADING' },
      });

      const extension = extendedEndAt(row.end_at, now);
      const newEnd = extension ?? row.end_at;

      // Automatic (maximum) bids answer a manual bid straight away.
      let leaderId = userId;
      let leaderAmount = amountPence;
      const autoBids = await this.activeAutoBids(tx, auctionId);
      const steps = autoBidResponse({
        manualBidderId: userId,
        manualAmountPence: amountPence,
        bidStepPence: state.bidStepPence,
        autoBids,
      });
      for (const step of steps) {
        await tx.bid.updateMany({ where: { auctionId, status: 'LEADING' }, data: { status: 'OUTBID' } });
        await tx.bid.create({
          data: {
            auctionId,
            bidderId: step.bidderId,
            amountPence: BigInt(step.amountPence),
            status: 'LEADING',
          },
        });
        await this.audit.write(tx, {
          actorId: step.bidderId,
          action: 'bid.auto_placed',
          entityType: 'auction',
          entityId: auctionId,
          details: { amountPence: step.amountPence },
        });
        leaderId = step.bidderId;
        leaderAmount = step.amountPence;
      }

      const updated = await tx.auction.update({
        where: { id: auctionId },
        data: {
          status: 'LIVE',
          currentBidPence: BigInt(leaderAmount),
          currentWinnerId: leaderId,
          reserveMet: leaderAmount >= Number(row.reserve_price_pence),
          endAt: newEnd,
          extensionCount: extension ? row.extension_count + 1 : row.extension_count,
        },
      });
      await this.audit.write(tx, {
        actorId: userId,
        action: 'bid.placed',
        entityType: 'auction',
        entityId: auctionId,
        details: { amountPence, extended: extension != null, answeredByAutoBid: steps.length > 0 },
      });

      if (leaderId === userId && row.current_winner_id && row.current_winner_id !== userId) {
        outbidNotices.push({
          bidderId: row.current_winner_id,
          title: row.listing_title,
          listingId: row.listing_id,
          amountPence: leaderAmount,
        });
      }
      const user = await tx.user.findUnique({ where: { id: userId }, select: { fullName: true } });
      const leading = leaderId === userId;
      const dto: BidDto = {
        id: bid.id,
        amountPence,
        status: leading ? 'LEADING' : 'OUTBID',
        bidderName: user?.fullName ?? 'Bidder',
        createdAt: bid.createdAt.toISOString(),
      };
      return {
        bid: dto,
        extended: extension != null,
        newEndAt: extension ? extension.toISOString() : null,
        auction: toAuctionDtoWithLot(updated, row.lot_number, now),
        leading,
        outbidByAutoBid: steps.length > 0 && !leading,
      };
    });
    const webUrl = process.env.WEB_URL ?? 'http://127.0.0.1:3000';
    for (const notice of outbidNotices) await this.emailOutbid(notice, webUrl);
    return result;
  }

  /**
   * Set (or raise) the buyer's maximum bid. We bid the smallest valid step on their behalf
   * when someone bids against them, up to their maximum. Only the bidder can see their maximum.
   */
  async setAutoBid(userId: string, auctionId: string, body: unknown): Promise<AutoBidResult> {
    const { maxAmountPence } = parseWith(autoBidSchema, body);
    const now = new Date();
    const outbidNotices: OutbidNotice[] = [];

    const result = await this.prisma.$transaction(async (tx) => {
      const row = await this.lockAuction(tx, auctionId);
      if (row.status === 'ENDED_SOLD' || row.status === 'ENDED_UNSOLD') {
        throw new DomainError('AUCTION_ENDED', 409, 'This auction has ended.');
      }
      if (now.getTime() >= row.end_at.getTime()) {
        throw new DomainError('AUCTION_ENDED', 409, 'This auction has ended.');
      }
      if (row.seller_id === userId) {
        throw new DomainError('SELLER_CANNOT_BID', 403, 'You cannot bid on your own listing.');
      }
      await this.requireRegistration(tx, userId, row.listing_id);

      const state = {
        startingBidPence: Number(row.starting_bid_pence),
        currentBidPence: row.current_bid_pence == null ? null : Number(row.current_bid_pence),
        bidStepPence: Number(row.bid_step_pence),
      };
      const minimum = minimumAcceptableBid(state);
      if (maxAmountPence < minimum) {
        throw new DomainError(
          'BID_TOO_LOW',
          400,
          `Your maximum bid is below the minimum. The minimum acceptable bid is ${formatMoneyPence(minimum)}.`,
          { maxAmountPence: `Enter at least ${formatMoneyPence(minimum)}.` },
          { minimumBidPence: minimum },
        );
      }
      if (!isValidBidAmount(maxAmountPence, state)) {
        throw new DomainError(
          'BID_OFF_STEP',
          400,
          `Your maximum bid must sit on the bid step of ${formatMoneyPence(state.bidStepPence)}. The minimum acceptable bid is ${formatMoneyPence(minimum)}.`,
          { maxAmountPence: `Use ${formatMoneyPence(minimum)} or a valid step above it.` },
          { minimumBidPence: minimum, bidStepPence: state.bidStepPence },
        );
      }

      const isLive = row.status === 'LIVE' || (row.status === 'SCHEDULED' && now.getTime() >= row.start_at.getTime());
      const autoBidRow = await tx.autoBid.upsert({
        where: { auctionId_bidderId: { auctionId, bidderId: userId } },
        update: { maxAmountPence: BigInt(maxAmountPence), active: true },
        create: { auctionId, bidderId: userId, maxAmountPence: BigInt(maxAmountPence), active: true },
      });

      if (!isLive) {
        // Before the auction starts, the maximum is saved and used when bidding begins.
        await this.audit.write(tx, {
          actorId: userId,
          action: 'autobid.set',
          entityType: 'auction',
          entityId: auctionId,
          details: { maxAmountPence, live: false },
        });
        const unchanged = await tx.auction.findUniqueOrThrow({ where: { id: auctionId } });
        return {
          autoBid: toAutoBidDto(autoBidRow),
          leading: false,
          placedBid: false,
          extended: false,
          newEndAt: null,
          auction: toAuctionDtoWithLot(unchanged, row.lot_number, now),
        };
      }

      let leaderId: string | null = row.current_winner_id;
      let leaderAmount: number | null = state.currentBidPence;
      let placedBid = false;
      let extension: Date | null = null;

      if (leaderId !== userId) {
        // Not leading (or no bids yet): bid the minimum now, then let other maximums answer.
        await tx.bid.updateMany({ where: { auctionId, status: 'LEADING' }, data: { status: 'OUTBID' } });
        await tx.bid.create({
          data: { auctionId, bidderId: userId, amountPence: BigInt(minimum), status: 'LEADING' },
        });
        await this.audit.write(tx, {
          actorId: userId,
          action: 'bid.placed',
          entityType: 'auction',
          entityId: auctionId,
          details: { amountPence: minimum, auto: true },
        });
        leaderId = userId;
        leaderAmount = minimum;
        placedBid = true;
        extension = extendedEndAt(row.end_at, now);

        const autoBids = await this.activeAutoBids(tx, auctionId);
        const steps = autoBidResponse({
          manualBidderId: userId,
          manualAmountPence: minimum,
          bidStepPence: state.bidStepPence,
          autoBids,
        });
        for (const step of steps) {
          await tx.bid.updateMany({ where: { auctionId, status: 'LEADING' }, data: { status: 'OUTBID' } });
          await tx.bid.create({
            data: {
              auctionId,
              bidderId: step.bidderId,
              amountPence: BigInt(step.amountPence),
              status: 'LEADING',
            },
          });
          await this.audit.write(tx, {
            actorId: step.bidderId,
            action: 'bid.auto_placed',
            entityType: 'auction',
            entityId: auctionId,
            details: { amountPence: step.amountPence },
          });
          leaderId = step.bidderId;
          leaderAmount = step.amountPence;
        }
      }

      await this.audit.write(tx, {
        actorId: userId,
        action: 'autobid.set',
        entityType: 'auction',
        entityId: auctionId,
        details: { maxAmountPence, leading: leaderId === userId },
      });

      const finalLeaderId = leaderId ?? userId;
      const finalAmount = leaderAmount ?? minimum;
      const updated = placedBid
        ? await tx.auction.update({
            where: { id: auctionId },
            data: {
              status: 'LIVE',
              currentBidPence: BigInt(finalAmount),
              currentWinnerId: finalLeaderId,
              reserveMet: finalAmount >= Number(row.reserve_price_pence),
              endAt: extension ?? row.end_at,
              extensionCount: extension ? row.extension_count + 1 : row.extension_count,
            },
          })
        : await tx.auction.findUniqueOrThrow({ where: { id: auctionId } });

      if (placedBid && row.current_winner_id && finalLeaderId !== row.current_winner_id) {
        outbidNotices.push({
          bidderId: row.current_winner_id,
          title: row.listing_title,
          listingId: row.listing_id,
          amountPence: finalAmount,
        });
      }
      return {
        autoBid: toAutoBidDto(autoBidRow),
        leading: finalLeaderId === userId,
        placedBid,
        extended: placedBid && extension != null,
        newEndAt: placedBid && extension ? extension.toISOString() : null,
        auction: toAuctionDtoWithLot(updated, row.lot_number, now),
      };
    });
    const webUrl = process.env.WEB_URL ?? 'http://127.0.0.1:3000';
    for (const notice of outbidNotices) await this.emailOutbid(notice, webUrl);
    return result;
  }

  /**
   * Buy It Now: a registered bidder takes a live lot at the fixed price before any bid is placed.
   * The lot ends sold to that buyer straight away; the example reservation fee is then due.
   */
  async buyNow(userId: string, auctionId: string): Promise<{ bid: BidDto; auction: AuctionDto; listingId: string }> {
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const row = await this.lockAuction(tx, auctionId);
      if (row.status === 'ENDED_SOLD' || row.status === 'ENDED_UNSOLD') {
        throw new DomainError('AUCTION_ENDED', 409, 'This auction has ended.');
      }
      if (now.getTime() >= row.end_at.getTime()) {
        throw new DomainError('AUCTION_ENDED', 409, 'This auction has ended.');
      }
      if (row.seller_id === userId) {
        throw new DomainError('SELLER_CANNOT_BID', 403, 'You cannot buy your own listing.');
      }
      await this.requireRegistration(tx, userId, row.listing_id);
      const isLive = row.status === 'LIVE' || (row.status === 'SCHEDULED' && now.getTime() >= row.start_at.getTime());
      if (!isLive) {
        throw new DomainError('AUCTION_NOT_LIVE', 409, 'This auction has not started yet.');
      }
      if (row.buy_now_pence == null) {
        throw new DomainError('BUY_NOW_UNAVAILABLE', 409, 'Buy It Now is not offered on this lot.');
      }
      const existingBids = await tx.bid.count({ where: { auctionId } });
      if (row.current_bid_pence != null || existingBids > 0) {
        throw new DomainError(
          'BUY_NOW_CLOSED',
          409,
          'Bidding has started on this lot, so Buy It Now is closed. Place a bid instead.',
        );
      }
      const price = Number(row.buy_now_pence);
      const bid = await tx.bid.create({
        data: { auctionId, bidderId: userId, amountPence: BigInt(price), status: 'LEADING' },
      });
      const updated = await tx.auction.update({
        where: { id: auctionId },
        data: {
          status: 'ENDED_SOLD',
          endedAt: now,
          currentWinnerId: userId,
          currentBidPence: BigInt(price),
          reserveMet: true,
        },
      });
      await this.audit.write(tx, {
        actorId: userId,
        action: 'auction.bought_now',
        entityType: 'auction',
        entityId: auctionId,
        details: { amountPence: price, listingId: row.listing_id },
      });
      const user = await tx.user.findUnique({ where: { id: userId }, select: { fullName: true } });
      return {
        bid: {
          id: bid.id,
          amountPence: price,
          status: 'LEADING' as const,
          bidderName: user?.fullName ?? 'Bidder',
          createdAt: bid.createdAt.toISOString(),
        },
        auction: toAuctionDtoWithLot(updated, row.lot_number, now),
        listingId: row.listing_id,
        title: row.listing_title,
        lotNumber: row.lot_number,
      };
    });
    await this.emailAuctionWon({
      winnerId: userId,
      amountPence: result.bid.amountPence,
      title: result.title,
      listingId: result.listingId,
      lotNumber: result.lotNumber,
    });
    return { bid: result.bid, auction: result.auction, listingId: result.listingId };
  }

  /** Winner email after a Buy It Now purchase (same wording as an auction win). */
  private async emailAuctionWon(info: {
    winnerId: string;
    amountPence: number;
    title: string;
    listingId: string;
    lotNumber: number | null;
  }): Promise<void> {
    const winner = await this.prisma.user.findUnique({
      where: { id: info.winnerId },
      select: { email: true, fullName: true },
    });
    if (!winner) return;
    const webUrl = process.env.WEB_URL ?? 'http://127.0.0.1:3000';
    await this.email.send(
      winner.email,
      `You bought it now: ${info.title}`,
      `Hello ${winner.fullName},\n\nYou bought ${info.title}${info.lotNumber ? ` (Lot ${info.lotNumber})` : ''} at ${formatMoneyPence(info.amountPence)}.\n\nPay the buyer reservation fee (example) within 24 hours from your account:\n${webUrl}/account.html\n\nGavel & Key (demo)`,
      'AUCTION_WON',
    );
  }

  async cancelAutoBid(userId: string, auctionId: string): Promise<{ ok: boolean }> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Same row lock as bidding, so the cancel cannot interleave with a bid or the auction end.
      const row = await this.lockAuction(tx, auctionId);
      if (row.status === 'ENDED_SOLD' || row.status === 'ENDED_UNSOLD' || now.getTime() >= row.end_at.getTime()) {
        throw new DomainError('AUCTION_ENDED', 409, 'This auction has ended.');
      }
      const existing = await tx.autoBid.findUnique({
        where: { auctionId_bidderId: { auctionId, bidderId: userId } },
      });
      if (!existing || !existing.active) {
        throw new DomainError('AUTOBID_NOT_FOUND', 404, 'You do not have an active auto-bid on this lot.');
      }
      await tx.autoBid.update({
        where: { auctionId_bidderId: { auctionId, bidderId: userId } },
        data: { active: false },
      });
      await this.audit.write(tx, {
        actorId: userId,
        action: 'autobid.cancelled',
        entityType: 'auction',
        entityId: auctionId,
      });
    });
    return { ok: true };
  }

  /** Own auto-bid only. Other bidders' maximums are never shown. */
  async getAutoBid(userId: string, auctionId: string): Promise<{ autoBid: AutoBidDto | null }> {
    const row = await this.prisma.autoBid.findUnique({
      where: { auctionId_bidderId: { auctionId, bidderId: userId } },
    });
    return { autoBid: row && row.active ? toAutoBidDto(row) : null };
  }

  /** Buyer dashboard: one row per auction the buyer has bid on, latest bid first. */
  async buyerBids(userId: string): Promise<BuyerBidItemDto[]> {
    const bids = await this.prisma.bid.findMany({
      where: { bidderId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        auction: {
          include: {
            listing: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } },
            payments: true,
            autoBids: { where: { bidderId: userId, active: true } },
          },
        },
      },
    });
    const seen = new Set<string>();
    const items: BuyerBidItemDto[] = [];
    const demoCheckout = !process.env.STRIPE_SECRET_KEY;
    for (const bid of bids) {
      const auction = bid.auction;
      if (seen.has(auction.id)) continue;
      seen.add(auction.id);
      const payment = auction.payments[0];
      let status: BuyerBidItemDto['status'];
      if (auction.status === 'ENDED_SOLD') {
        status =
          auction.currentWinnerId === userId
            ? payment?.status === 'PAID'
              ? 'DEPOSIT_PAID'
              : 'WON'
            : 'LOST';
      } else if (auction.status === 'ENDED_UNSOLD') {
        status = 'LOST';
      } else {
        status = bid.status === 'LEADING' ? 'LEADING' : 'OUTBID';
      }
      const paymentDto: PaymentDto | null =
        payment && auction.currentWinnerId === userId
          ? {
              id: payment.id,
              auctionId: payment.auctionId,
              amountPence: Number(payment.amountPence),
              currency: payment.currency,
              status: payment.status,
              checkoutUrl: null,
              checkoutExpiresAt: payment.checkoutExpiresAt.toISOString(),
              paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
              demoCheckout,
            }
          : null;
      items.push({
        auctionId: auction.id,
        listingId: auction.listingId,
        listingTitle: auction.listing.title,
        yourBidPence: Number(bid.amountPence),
        currentBidPence: auction.currentBidPence == null ? null : Number(auction.currentBidPence),
        status,
        payment: paymentDto,
        autoBidPence: auction.autoBids[0] ? Number(auction.autoBids[0].maxAmountPence) : null,
      });
    }
    return items;
  }
}

