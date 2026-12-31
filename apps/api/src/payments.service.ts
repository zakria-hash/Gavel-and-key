import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Stripe from 'stripe';
import {
  formatMoneyPence,
  PAYMENT_WINDOW_MS,
  reservationFeePence,
  type PaymentDto,
  type UserDto,
} from '@auction/contracts';
import type { Payment } from '@prisma/client';
import { DomainError } from './common/errors';
import { toPaymentDto } from './common/dto';
import { AuditService } from './audit.service';
import { EmailService } from './email.service';
import { PrismaService } from './prisma.service';

@Injectable()
export class PaymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly stripe: Stripe | null;
  private readonly webhookSecret: string;
  private readonly webUrl: string;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {
    const key = process.env.STRIPE_SECRET_KEY?.trim() || '';
    if (key && !key.startsWith('sk_test_')) {
      throw new Error(
        'STRIPE_SECRET_KEY must be a Stripe TEST key (sk_test_...). Live keys are refused by this demo.',
      );
    }
    this.stripe = key ? new Stripe(key) : null;
    this.webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
    this.webUrl = process.env.WEB_URL ?? 'http://127.0.0.1:3000';
  }

  onModuleInit(): void {
    if (process.env.DISABLE_SCHEDULER === '1') return;
    this.timer = setInterval(() => {
      void this.expirePayments().catch((err) => {
        this.logger.error(`Payment expiry run failed: ${err instanceof Error ? err.message : 'unknown'}`);
      });
    }, 60_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  get demoCheckout(): boolean {
    return this.stripe == null;
  }

  /** Create or reuse the winner's PENDING payment and return a checkout URL. */
  async ensureCheckout(user: UserDto, auctionId: string, now = new Date()): Promise<PaymentDto> {
    const auction = await this.prisma.auction.findUnique({
      where: { id: auctionId },
      include: { listing: { select: { title: true } } },
    });
    if (!auction || auction.status !== 'ENDED_SOLD' || auction.currentWinnerId !== user.id) {
      throw new DomainError('PAYMENT_NOT_FOUND', 404, 'No payment is due for this auction.');
    }
    let payment = await this.prisma.payment.findUnique({ where: { auctionId } });
    if (payment?.status === 'PAID') {
      throw new DomainError('ALREADY_PAID', 409, 'This reservation fee is already paid.');
    }
    const deadline = new Date((auction.endedAt ?? now).getTime() + PAYMENT_WINDOW_MS);
    if (payment?.status === 'EXPIRED' || now.getTime() >= deadline.getTime()) {
      if (payment && payment.status === 'PENDING') await this.markExpired(payment.id);
      throw new DomainError('PAYMENT_WINDOW_CLOSED', 410, 'The 24-hour payment window has closed.');
    }
    const amount = reservationFeePence(Number(auction.currentBidPence ?? 0));
    // Upsert: two checkout calls at the same moment cannot collide on the unique auctionId.
    payment = await this.prisma.payment.upsert({
      where: { auctionId },
      update: { amountPence: BigInt(amount), checkoutExpiresAt: deadline },
      create: {
        auctionId,
        buyerId: user.id,
        amountPence: BigInt(amount),
        checkoutExpiresAt: deadline,
      },
    });

    if (this.stripe) {
      const session = await this.stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: [
          {
            price_data: {
              currency: 'gbp',
              unit_amount: amount,
              product_data: { name: 'Buyer reservation fee (example) — test mode' },
            },
            quantity: 1,
          },
        ],
        success_url: `${this.webUrl}/account.html?payment=success&paymentId=${payment.id}`,
        cancel_url: `${this.webUrl}/account.html?payment=cancelled`,
        client_reference_id: payment.id,
        metadata: { paymentId: payment.id, auctionId },
      });
      payment = await this.prisma.payment.update({
        where: { id: payment.id },
        data: { stripeCheckoutSessionId: session.id },
      });
      return toPaymentDto(payment, session.url, false);
    }

    // No Stripe test keys configured: local demo checkout that behaves like Stripe test mode.
    return toPaymentDto(payment, `${this.webUrl}/account.html?payment=demo&paymentId=${payment.id}`, true);
  }

  async getPaymentForUser(user: UserDto, paymentId: string): Promise<PaymentDto> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || (user.role !== 'ADMIN' && payment.buyerId !== user.id)) {
      throw new DomainError('PAYMENT_NOT_FOUND', 404, 'Payment not found.');
    }
    const expired = this.checkExpiredResponse(payment);
    return expired;
  }

  async getPaymentForAuction(user: UserDto, auctionId: string): Promise<PaymentDto | null> {
    const payment = await this.prisma.payment.findUnique({ where: { auctionId } });
    if (!payment || (user.role !== 'ADMIN' && payment.buyerId !== user.id)) return null;
    return this.checkExpiredResponse(payment);
  }

  private checkExpiredResponse(payment: Payment): PaymentDto {
    return toPaymentDto(payment, null, this.demoCheckout);
  }

  private async markExpired(paymentId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.payment.updateMany({
        where: { id: paymentId, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      if (res.count > 0) {
        await this.audit.write(tx, {
          actorId: null,
          action: 'payment.expired',
          entityType: 'payment',
          entityId: paymentId,
        });
      }
    });
  }

  private async markPaid(paymentId: string, paymentIntentId: string | null): Promise<boolean> {
    const paid = await this.prisma.$transaction(async (tx) => {
      const res = await tx.payment.updateMany({
        where: { id: paymentId, status: 'PENDING' },
        data: {
          status: 'PAID',
          paidAt: new Date(),
          ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
        },
      });
      if (res.count === 0) return false;
      await this.audit.write(tx, {
        actorId: null,
        action: 'payment.paid',
        entityType: 'payment',
        entityId: paymentId,
      });
      return true;
    });
    if (paid) {
      const row = await this.prisma.payment.findUnique({
        where: { id: paymentId },
        include: {
          buyer: { select: { email: true, fullName: true } },
          auction: { select: { listing: { select: { title: true } } } },
        },
      });
      if (row) {
        const title = row.auction.listing.title;
        await this.email.send(
          row.buyer.email,
          `Receipt: buyer reservation fee paid — ${title}`,
          `Hello ${row.buyer.fullName},\n\nWe have received your buyer reservation fee (example) of ${formatMoneyPence(Number(row.amountPence))} for ${title}.\n\nThis is a demo receipt. No real money was taken.\n\nGavel & Key (demo)`,
          'RECEIPT',
        );
      }
    }
    return paid;
  }

  async markPaidBySession(
    sessionId: string,
    paymentIntentId: string | null,
  ): Promise<{ handled: boolean; alreadyPaid?: boolean }> {
    const payment = await this.prisma.payment.findUnique({
      where: { stripeCheckoutSessionId: sessionId },
    });
    if (!payment) return { handled: false };
    if (payment.status !== 'PENDING') return { handled: true, alreadyPaid: true };
    const paid = await this.markPaid(payment.id, paymentIntentId);
    return { handled: true, alreadyPaid: !paid };
  }

  /** Verify a Stripe webhook from the raw request body and mark the payment paid. */
  async handleWebhook(
    rawBody: Buffer,
    signature: string | undefined,
  ): Promise<{ received: boolean }> {
    if (!this.stripe || !this.webhookSecret) {
      throw new DomainError('STRIPE_NOT_CONFIGURED', 400, 'Stripe webhook is not configured.');
    }
    if (!signature) throw new DomainError('INVALID_SIGNATURE', 400, 'Missing Stripe signature.');
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    } catch {
      throw new DomainError('INVALID_SIGNATURE', 400, 'Invalid webhook signature.');
    }
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const pi =
        typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null;
      await this.markPaidBySession(session.id, pi);
    }
    return { received: true };
  }

  /** Demo checkout confirmation, only when no Stripe keys are configured and not in production. */
  async mockConfirm(
    user: UserDto,
    paymentId: string,
    body: Record<string, unknown>,
  ): Promise<PaymentDto> {
    if (this.stripe) {
      throw new DomainError('DEMO_CHECKOUT_DISABLED', 403, 'Demo checkout is disabled when Stripe is configured.');
    }
    // Demo checkout is off in production unless the host explicitly opts in (ALLOW_DEMO_CHECKOUT=1).
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_CHECKOUT !== '1') {
      throw new DomainError('NOT_FOUND', 404, 'Not found.');
    }
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.buyerId !== user.id) {
      throw new DomainError('PAYMENT_NOT_FOUND', 404, 'Payment not found.');
    }
    if (payment.status === 'PAID') return this.getPaymentForUser(user, paymentId);
    if (payment.status === 'EXPIRED' || Date.now() >= payment.checkoutExpiresAt.getTime()) {
      if (payment.status === 'PENDING') await this.markExpired(payment.id);
      throw new DomainError('PAYMENT_WINDOW_CLOSED', 410, 'The 24-hour payment window has closed.');
    }
    const outcome = typeof body?.outcome === 'string' ? body.outcome : '';
    if (outcome === 'decline') {
      throw new DomainError(
        'CARD_DECLINED',
        402,
        'Your card was declined. Try again with the test success card.',
      );
    }
    if (outcome !== 'success') {
      throw new DomainError('VALIDATION_ERROR', 400, 'Outcome must be "success" or "decline".');
    }
    await this.markPaid(payment.id, 'demo_pi_' + payment.id.slice(0, 8));
    return this.getPaymentForUser(user, paymentId);
  }

  async expirePayments(now = new Date()): Promise<void> {
    const due = await this.prisma.payment.findMany({
      where: { status: 'PENDING', checkoutExpiresAt: { lte: now } },
      select: { id: true },
    });
    for (const p of due) await this.markExpired(p.id);
  }
}
