import { Body, Controller, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { requireRole, type RequestWithUser } from './common/http';
import { ListingsService } from './listings.service';

@Controller('listings')
export class PublicListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.listings.publicList(query);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.listings.publicGet(id);
  }
}

@Controller('seller/listings')
export class SellerListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get()
  list(@Req() req: RequestWithUser) {
    const user = requireRole(req, 'SELLER', 'AGENCY');
    return this.listings.sellerList(user.id);
  }

  @Post()
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    const user = requireRole(req, 'SELLER', 'AGENCY');
    return this.listings.create(user.id, body);
  }

  @Get(':id')
  get(@Req() req: RequestWithUser, @Param('id') id: string) {
    const user = requireRole(req, 'SELLER', 'AGENCY');
    return this.listings.sellerGet(user.id, id);
  }

  @Put(':id')
  update(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const user = requireRole(req, 'SELLER', 'AGENCY');
    return this.listings.update(user.id, id, body);
  }

  @Post(':id/submit')
  submit(@Req() req: RequestWithUser, @Param('id') id: string) {
    const user = requireRole(req, 'SELLER', 'AGENCY');
    return this.listings.submit(user.id, id);
  }
}
