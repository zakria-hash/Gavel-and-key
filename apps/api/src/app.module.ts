import { Controller, Get, Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AuditService } from './audit.service';
import { AuctionsService } from './auctions.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { BidsController, MeController } from './bids.controller';
import { BidsService } from './bids.service';
import { EmailService } from './email.service';
import {
  AdminEnquiriesController,
  EnquiriesController,
  ListingEngagementController,
  MeEngagementController,
} from './engagement.controller';
import { EngagementService } from './engagement.service';
import { ListingsService } from './listings.service';
import { PublicListingsController, SellerListingsController } from './listings.controller';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PrismaService } from './prisma.service';
import { UploadsController } from './uploads.controller';

@Controller('health')
export class HealthController {
  @Get()
  health() {
    return { status: 'ok', time: new Date().toISOString() };
  }
}

@Controller('time')
export class TimeController {
  @Get()
  now() {
    return { now: new Date().toISOString() };
  }
}

@Module({
  controllers: [
    HealthController,
    TimeController,
    AuthController,
    PublicListingsController,
    SellerListingsController,
    AdminController,
    BidsController,
    MeController,
    PaymentsController,
    ListingEngagementController,
    MeEngagementController,
    EnquiriesController,
    AdminEnquiriesController,
    UploadsController,
  ],
  providers: [
    PrismaService,
    AuthService,
    AuditService,
    EmailService,
    AuctionsService,
    ListingsService,
    BidsService,
    EngagementService,
    AdminService,
    PaymentsService,
  ],
})
export class AppModule {}
