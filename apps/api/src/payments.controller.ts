import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import type { PaymentDto } from '@auction/contracts';
import { rateLimit, requireUser, type RequestWithUser } from './common/http';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('stripe/webhook')
  @HttpCode(200)
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature?: string,
  ) {
    const raw = req.rawBody ?? Buffer.from('');
    return this.payments.handleWebhook(raw, signature);
  }

  @Post('checkout/:auctionId')
  checkout(@Req() req: RequestWithUser, @Param('auctionId') auctionId: string) {
    const user = requireUser(req);
    rateLimit(`checkout:${user.id}`, 5, 60 * 1000);
    return this.payments.ensureCheckout(user, auctionId);
  }

  @Get('auction/:auctionId')
  forAuction(@Req() req: RequestWithUser, @Param('auctionId') auctionId: string): Promise<PaymentDto | null> {
    const user = requireUser(req);
    return this.payments.getPaymentForAuction(user, auctionId);
  }

  @Get(':id')
  get(@Req() req: RequestWithUser, @Param('id') id: string) {
    const user = requireUser(req);
    return this.payments.getPaymentForUser(user, id);
  }

  @Post(':id/mock-confirm')
  @HttpCode(200)
  mockConfirm(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    const user = requireUser(req);
    return this.payments.mockConfirm(user, id, body);
  }
}
