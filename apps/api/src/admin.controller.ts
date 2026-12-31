import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { requireRole, type RequestWithUser } from './common/http';
import { AdminService } from './admin.service';
import { AuditService } from './audit.service';
import { EmailService } from './email.service';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  @Get('listings')
  queue(@Req() req: RequestWithUser, @Query('status') status?: string) {
    requireRole(req, 'ADMIN');
    return this.admin.queue(status);
  }

  @Get('listings/:id')
  get(@Req() req: RequestWithUser, @Param('id') id: string) {
    requireRole(req, 'ADMIN');
    return this.admin.get(id);
  }

  @Post('listings/:id/approve')
  approve(@Req() req: RequestWithUser, @Param('id') id: string) {
    const admin = requireRole(req, 'ADMIN');
    return this.admin.approve(admin.id, id);
  }

  @Post('listings/:id/reject')
  reject(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const admin = requireRole(req, 'ADMIN');
    return this.admin.reject(admin.id, id, body);
  }

  @Get('audit')
  auditLog(
    @Req() req: RequestWithUser,
    @Query('action') action?: string,
    @Query('page') page?: string,
  ) {
    requireRole(req, 'ADMIN');
    const p = Math.max(1, Number(page) || 1);
    return this.audit.list({ action: action?.trim() || undefined, page: p, pageSize: 200 });
  }

  @Get('emails')
  emails(@Req() req: RequestWithUser) {
    requireRole(req, 'ADMIN');
    return this.email.recent(50);
  }
}
