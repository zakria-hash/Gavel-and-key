import 'reflect-metadata';
import path from 'node:path';
import dotenv from 'dotenv';

// Load env from apps/api/.env or repo root .env (first existing value wins).
dotenv.config({
  path: [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), '../../.env')],
});

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { raw } from 'express';
import type { NextFunction, Response } from 'express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/errors';
import {
  hashToken,
  originCheck,
  parseCookies,
  randomId,
  rateLimit,
  SESSION_COOKIE,
  securityHeaders,
  type RequestWithUser,
} from './common/http';
import { PrismaService } from './prisma.service';

async function bootstrap(): Promise<void> {
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (stripeKey && !stripeKey.startsWith('sk_test_')) {
    console.error('Refusing to start: STRIPE_SECRET_KEY must be a Stripe TEST key (sk_test_...).');
    process.exit(1);
  }

  const webUrl = process.env.WEB_URL ?? 'http://127.0.0.1:3000';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  // Behind a host proxy, req.ip is the proxy IP unless Express is told to trust one hop.
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.setGlobalPrefix('api/v1');
  // Nest's own parser keeps rawBody for the Stripe webhook signature check.
  app.useBodyParser('json', { limit: '200kb' });
  // Raw file uploads: only the allowed photo and PDF types reach the upload controller.
  app.use('/api/v1/uploads', raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], limit: '10mb' }));
  app.use(securityHeaders);
  app.use(originCheck(webUrl));
  // Global per-IP limit: 300 requests a minute. Stricter limits apply to login, registration and bids.
  app.use((req: RequestWithUser, _res: Response, next: NextFunction) => {
    try {
      rateLimit(`global:${req.ip}`, 300, 60 * 1000);
      next();
    } catch (err) {
      next(err);
    }
  });

  // Request id + session user on every request.
  const prisma = app.get(PrismaService);
  app.use(async (req: RequestWithUser, res: Response, next: NextFunction) => {
    const requestId = randomId();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    req.user = null;
    try {
      const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
      if (token) {
        const session = await prisma.session.findUnique({
          where: { tokenHash: hashToken(token) },
          include: { user: true },
        });
        if (session && !session.revokedAt && session.expiresAt.getTime() > Date.now()) {
          req.user = {
            id: session.user.id,
            fullName: session.user.fullName,
            email: session.user.email,
            role: session.user.role,
            agencyName: session.user.agencyName ?? null,
          };
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  });

  app.enableShutdownHooks();
  app.useGlobalFilters(new AllExceptionsFilter());
  const port = Number(process.env.API_PORT ?? 4000);
  const apiHost = process.env.API_HOST?.trim() || '127.0.0.1';
  await app.listen(port, apiHost);
  console.log(`API listening on http://${apiHost}:${port}/api/v1`);
}

void bootstrap();
