import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  clearSessionCookie,
  parseCookies,
  rateLimit,
  SESSION_COOKIE,
  setSessionCookie,
  type RequestWithUser,
} from './common/http';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(
    @Req() req: RequestWithUser,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    rateLimit(`register:${req.ip}`, Number(process.env.REGISTER_RATE_LIMIT_PER_HOUR) || 5, 60 * 60 * 1000);
    rateLimit(`register-agent:${req.ip}`, Number(process.env.REGISTER_RATE_LIMIT_PER_HOUR) || 5, 60 * 60 * 1000);
    const { user, token } = await this.auth.register(body);
    setSessionCookie(res, token, process.env.WEB_URL ?? 'http://127.0.0.1:3000');
    return { user };
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Req() req: RequestWithUser,
    @Res({ passthrough: true }) res: Response,
    @Body() body: Record<string, unknown>,
  ) {
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    // Per IP+email only: a shared per-email bucket let one caller lock an account for everyone.
    rateLimit(`login:${req.ip}:${email}`, 10, 15 * 60 * 1000);
    const previousToken = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    const { user, token } = await this.auth.login(body, previousToken);
    setSessionCookie(res, token, process.env.WEB_URL ?? 'http://127.0.0.1:3000');
    return { user };
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: RequestWithUser, @Res({ passthrough: true }) res: Response) {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    await this.auth.logout(token);
    clearSessionCookie(res, process.env.WEB_URL ?? 'http://127.0.0.1:3000');
    return { ok: true };
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(@Req() req: RequestWithUser, @Body() body: Record<string, unknown>) {
    rateLimit(`forgot:${req.ip}`, 10, 15 * 60 * 1000);
    return this.auth.forgotPassword(body);
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPassword(@Req() req: RequestWithUser, @Body() body: Record<string, unknown>) {
    rateLimit(`reset:${req.ip}`, 10, 15 * 60 * 1000);
    return this.auth.resetPassword(body);
  }

  @Get('me')
  me(@Req() req: RequestWithUser) {
    // A guest gets 200 with user: null, so normal guest pages show no console error.
    return { user: req.user ?? null };
  }
}
