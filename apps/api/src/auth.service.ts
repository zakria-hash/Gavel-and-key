import { Injectable } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import type { UserDto } from '@auction/contracts';
import { loginSchema, registerSchema } from '@auction/contracts';
import type { z } from 'zod';
import { DomainError } from './common/errors';
import { hashToken, newSessionToken, parseWith, SESSION_TTL_MS } from './common/http';
import { toUserDto } from './common/dto';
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

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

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
