import { Body, Controller, Delete, Get, Param, Post, Put, Req } from '@nestjs/common';
import { rateLimit, requireRole, requireUser, type RequestWithUser } from './common/http';
import { BidsService } from './bids.service';

@Controller('auctions')
export class BidsController {
  constructor(private readonly bids: BidsService) {}

  @Post(':id/bids')
  place(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const user = requireRole(req, 'BUYER');
    rateLimit(`bid:${user.id}`, 30, 60 * 1000);
    return this.bids.placeBid(user.id, id, body);
  }

  @Put(':id/auto-bid')
  setAutoBid(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const user = requireRole(req, 'BUYER');
    rateLimit(`autobid:${user.id}`, 20, 60 * 1000);
    return this.bids.setAutoBid(user.id, id, body);
  }

  @Post(':id/buy-now')
  buyNow(@Req() req: RequestWithUser, @Param('id') id: string) {
    const user = requireRole(req, 'BUYER');
    rateLimit(`buynow:${user.id}`, 10, 60 * 1000);
    return this.bids.buyNow(user.id, id);
  }

  @Delete(':id/auto-bid')
  cancelAutoBid(@Req() req: RequestWithUser, @Param('id') id: string) {
    const user = requireRole(req, 'BUYER');
    rateLimit(`autobid:${user.id}`, 20, 60 * 1000);
    return this.bids.cancelAutoBid(user.id, id);
  }

  @Get(':id/auto-bid')
  getAutoBid(@Req() req: RequestWithUser, @Param('id') id: string) {
    const user = requireRole(req, 'BUYER');
    return this.bids.getAutoBid(user.id, id);
  }
}

@Controller('me')
export class MeController {
  constructor(private readonly bids: BidsService) {}

  @Get('bids')
  myBids(@Req() req: RequestWithUser) {
    const user = requireUser(req);
    return this.bids.buyerBids(user.id);
  }
}
