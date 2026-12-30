import { Body, Controller, Delete, Get, Param, Post, Query, Req } from '@nestjs/common';
import { rateLimit, requireRole, requireUser, type RequestWithUser } from './common/http';
import { EngagementService } from './engagement.service';

@Controller('listings')
export class ListingEngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Post(':id/watch')
  watch(@Req() req: RequestWithUser, @Param('id') id: string) {
    const user = requireUser(req);
    rateLimit(`watch:${user.id}`, 60, 60 * 1000);
    return this.engagement.watch(user.id, id);
  }

  @Delete(':id/watch')
  unwatch(@Req() req: RequestWithUser, @Param('id') id: string) {
    const user = requireUser(req);
    rateLimit(`watch:${user.id}`, 60, 60 * 1000);
    return this.engagement.unwatch(user.id, id);
  }

  @Post(':id/bid-registration')
  register(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const user = requireRole(req, 'BUYER');
    rateLimit(`bidreg:${user.id}`, 10, 60 * 1000);
    return this.engagement.registerBidder(user.id, id, body);
  }
}

@Controller('me')
export class MeEngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Get('watchlist')
  watchlist(@Req() req: RequestWithUser) {
    const user = requireUser(req);
    return this.engagement.watchlist(user.id);
  }

  @Get('watchlist/ids')
  watchlistIds(@Req() req: RequestWithUser) {
    const user = requireUser(req);
    return this.engagement.watchIds(user.id);
  }

  @Get('registrations')
  registrations(@Req() req: RequestWithUser) {
    const user = requireUser(req);
    return this.engagement.registrations(user.id);
  }
}

@Controller('enquiries')
export class EnquiriesController {
  constructor(private readonly engagement: EngagementService) {}

  @Post()
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    rateLimit(`enquiry:${req.ip}`, 10, 60 * 60 * 1000);
    return this.engagement.createEnquiry(req.user?.id ?? null, body);
  }
}

@Controller('admin/enquiries')
export class AdminEnquiriesController {
  constructor(private readonly engagement: EngagementService) {}

  @Get()
  list(@Req() req: RequestWithUser, @Query('type') type?: string) {
    requireRole(req, 'ADMIN');
    return this.engagement.adminList(type);
  }

  @Post(':id/handle')
  handle(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const admin = requireRole(req, 'ADMIN');
    return this.engagement.handleEnquiry(admin.id, id, body);
  }
}
