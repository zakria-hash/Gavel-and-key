import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { compare, hash } from 'bcryptjs';
import type { UserDto } from '@auction/contracts';
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from '@auction/contracts';
import type { z } from 'zod';
import { DomainError } from './common/errors';
import { hashToken, newSessionToken, parseWith, SESSION_TTL_MS } from './common/http';
import { toUserDto } from './common/dto';
import { EmailService } from './email.service';
import { PrismaService } from './prisma.service';

// Small common-password block list for the demo. A production system would use a full breached list.
const COMMON_PASSWORDS = new Set([
  'password12',
  'password123',
  'password1234',
  '1234567890',
  'qwertyuiop',
  'letmein123',
  'welcome1234',
  'auction1234',
  'admin12345',
  'p@ssw0rd',
  'passw0rd!',
  'qwerty123!',
  'welcome1!',
  'admin123!',
]);

const FAILED_LOGIN_DELAY_MS = 250;

const RESET_TTL_MS = 60 * 60 * 1000; // reset links last 1 hour

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {}

  async register(raw: unknown): Promise<{ user: UserDto; token: string }> {
    const data = parseWith(registerSchema, raw);
    if (COMMON_PASSWORDS.has(data.password.toLowerCase())) {
      throw new DomainError('WEAK_PASSWORD', 400, 'Choose a less common password.', {
        password: 'This password is too common. Choose another.',
      });
    }
    const existing = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw new DomainError('EMAIL_TAKEN', 409, 'An account with this email already exists.', {
        email: 'An account with this email already exists.',
      });
    }
    // bcrypt cost 12. Documented fallback for Argon2id (native build risk on Windows/Node 26).
    const passwordHash = await hash(data.password, 12);
    const user = await this.prisma.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        passwordHash,
        role: data.role,
        agencyName: data.role === 'AGENCY' ? data.agencyName.trim() : null,
      },
    });
    const token = await this.createSession(user.id);
    return { user: toUserDto(user), token };
  }

  async login(raw: unknown, previousToken?: string): Promise<{ user: UserDto; token: string }> {
    const data = parseWith(loginSchema, raw);
    const user = await this.prisma.user.findUnique({ where: { email: data.email } });
    const ok = user ? await compare(data.password, user.passwordHash) : false;
    if (!user || !ok) {
      // Small wait on failure slows down password guessing.
      await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
      throw new DomainError('INVALID_CREDENTIALS', 401, 'Email or password is incorrect.');
    }
    // Rotate the session on login: revoke the old cookie session if there is one.
    if (previousToken) await this.logout(previousToken);
    const token = await this.createSession(user.id);
    return { user: toUserDto(user), token };
  }

  /**
   * Start a password reset. Always answers ok so the reply does not reveal whether an email exists.
   * In demo email mode (no RESEND_API_KEY) the reply also carries the reset link for the demo.
   */
  async forgotPassword(raw: unknown): Promise<{ ok: true; demoResetUrl?: string }> {
    const { email } = parseWith(forgotPasswordSchema, raw);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return { ok: true };
    const token = randomBytes(32).toString('base64url');
    // A new link cancels every older unused link for this account.
    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
    });
    const webUrl = process.env.WEB_URL ?? 'http://127.0.0.1:3000';
    const url = `${webUrl}/account.html?reset=${token}#reset`;
    await this.email.send(
      user.email,
      'Reset your Gavel & Key password',
      `Hello ${user.fullName},\n\nUse this link to set a new password. It works once and expires in 1 hour:\n${url}\n\nIf you did not ask for this, ignore this email.\n\nGavel & Key (demo)`,
      'PASSWORD_RESET',
    );
    // Demo email mode: no provider key, so the link is also returned for the demo page to show.
    return process.env.RESEND_API_KEY?.trim() ? { ok: true } : { ok: true, demoResetUrl: url };
  }

  async resetPassword(raw: unknown): Promise<{ ok: true }> {
    const { token, password } = parseWith(resetPasswordSchema, raw);
    if (COMMON_PASSWORDS.has(password.toLowerCase())) {
      throw new DomainError('WEAK_PASSWORD', 400, 'Choose a less common password.', {
        password: 'This password is too common. Choose another.',
      });
    }
    const row = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new DomainError('RESET_INVALID', 400, 'This reset link is not valid or has expired. Request a new one.');
    }
    const passwordHash = await hash(password, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
      this.prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      this.prisma.session.updateMany({
        where: { userId: row.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { ok: true };
  }

  async createSession(userId: string): Promise<string> {
    const token = newSessionToken();
    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });
    return token;
  }

  async userForToken(token: string | undefined): Promise<UserDto | null> {
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) return null;
    return toUserDto(session.user);
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.prisma.session.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export type RegisterInput = z.infer<typeof registerSchema>;
