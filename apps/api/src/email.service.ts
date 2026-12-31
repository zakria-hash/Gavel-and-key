import { Injectable, Logger } from '@nestjs/common';
import type { OutboxEmailDto } from '@auction/contracts';
import { PrismaService } from './prisma.service';

/**
 * Demo email service. Every message is stored in the email_outbox table so staff can read it in
 * the staff panel. If RESEND_API_KEY is set, the same message is also sent through Resend.
 * Failures never break the action that triggered the email.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly prisma: PrismaService) {}

  async send(toEmail: string, subject: string, body: string, kind = 'GENERAL'): Promise<void> {
    try {
      await this.prisma.emailOutbox.create({ data: { toEmail, subject, body, kind } });
      const key = process.env.RESEND_API_KEY?.trim();
      if (!key) return;
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM?.trim() || 'Gavel & Key <onboarding@resend.dev>',
          to: [toEmail],
          subject,
          text: body,
        }),
      });
      if (!res.ok) this.logger.warn(`Email provider returned ${res.status}.`);
    } catch (err) {
      this.logger.warn(`Email send failed: ${err instanceof Error ? err.message : 'unknown'}`);
    }
  }

  async recent(limit = 50): Promise<OutboxEmailDto[]> {
    const rows = await this.prisma.emailOutbox.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
    });
    return rows.map((r) => ({
      id: r.id,
      toEmail: r.toEmail,
      subject: r.subject,
      body: r.body,
      kind: r.kind,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
