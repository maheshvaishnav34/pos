import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { CampaignsController } from './campaigns/campaigns.controller.js';
import { CampaignsService } from './campaigns/campaigns.service.js';
import { CouponsController } from './coupons/coupons.controller.js';
import { CouponValidationService } from './coupons/coupon-validation.service.js';
import { CouponsService } from './coupons/coupons.service.js';
import { CustomersController } from './customers/customers.controller.js';
import { CustomersService } from './customers/customers.service.js';
import { FeedbackController } from './feedback/feedback.controller.js';
import { FeedbackService } from './feedback/feedback.service.js';
import { LoyaltyController } from './loyalty/loyalty.controller.js';
import { LoyaltyService } from './loyalty/loyalty.service.js';
import { TierEvaluationService } from './loyalty/tier-evaluation.service.js';

@Module({
  imports: [AuditModule],
  controllers: [
    CustomersController,
    LoyaltyController,
    CouponsController,
    FeedbackController,
    CampaignsController,
  ],
  providers: [
    CustomersService,
    TierEvaluationService,
    LoyaltyService,
    CouponValidationService,
    CouponsService,
    FeedbackService,
    CampaignsService,
  ],
  exports: [
    CustomersService,
    TierEvaluationService,
    LoyaltyService,
    CouponValidationService,
    CouponsService,
    FeedbackService,
    CampaignsService,
  ],
})
export class CustomersModule {}
