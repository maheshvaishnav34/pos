-- Step 11: CRM, Loyalty & Customer Management
-- Migration: 20261128000008_step11_crm_loyalty

-- ─── Enums ───────────────────────────────────────────────────────────────────

CREATE TYPE "customer_status" AS ENUM ('ACTIVE', 'INACTIVE', 'BLACKLISTED');

CREATE TYPE "consent_channel" AS ENUM ('SMS', 'EMAIL', 'WHATSAPP', 'PUSH', 'MARKETING');

CREATE TYPE "loyalty_tx_type" AS ENUM ('EARN', 'REDEEM', 'EXPIRY', 'ADJUSTMENT', 'REFERRAL_BONUS');

CREATE TYPE "coupon_type" AS ENUM ('PERCENTAGE', 'FLAT_AMOUNT', 'FREE_ITEM', 'BUY_X_GET_Y');

CREATE TYPE "feedback_status" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'CLOSED');

CREATE TYPE "feedback_rating" AS ENUM ('ONE', 'TWO', 'THREE', 'FOUR', 'FIVE');

-- ─── customers ───────────────────────────────────────────────────────────────

CREATE TABLE "customers" (
  "id"             UUID              NOT NULL DEFAULT gen_random_uuid(),
  "business_id"    UUID              NOT NULL,
  "name"           VARCHAR(150)      NOT NULL,
  "phone"          VARCHAR(30)       NOT NULL,
  "email"          VARCHAR(255),
  "date_of_birth"  DATE,
  "anniversary"    DATE,
  "status"         "customer_status" NOT NULL DEFAULT 'ACTIVE',
  "loyalty_points" DECIMAL(14,2)     NOT NULL DEFAULT 0,
  "loyalty_tier"   VARCHAR(64),
  "total_visits"   INT               NOT NULL DEFAULT 0,
  "total_spend"    DECIMAL(14,2)     NOT NULL DEFAULT 0,
  "last_visit_at"  TIMESTAMPTZ,
  "first_visit_at" TIMESTAMPTZ,
  "referred_by_id" UUID,
  "referral_code"  VARCHAR(32)       NOT NULL,
  "notes"          VARCHAR(500),
  "created_at"     TIMESTAMPTZ       NOT NULL DEFAULT now(),
  "updated_at"     TIMESTAMPTZ       NOT NULL DEFAULT now(),

  CONSTRAINT "customers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "customers_referral_code_key" UNIQUE ("referral_code"),
  CONSTRAINT "customers_business_id_phone_key" UNIQUE ("business_id", "phone")
);

CREATE INDEX "customers_business_id_idx"              ON "customers"("business_id");
CREATE INDEX "customers_business_id_status_idx"       ON "customers"("business_id", "status");
CREATE INDEX "customers_business_id_loyalty_tier_idx" ON "customers"("business_id", "loyalty_tier");
CREATE INDEX "customers_referred_by_id_idx"           ON "customers"("referred_by_id");

ALTER TABLE "customers"
  ADD CONSTRAINT "customers_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "customers_referred_by_id_fkey"
    FOREIGN KEY ("referred_by_id") REFERENCES "customers"("id") ON DELETE SET NULL;

-- ─── orders.customer_id link ─────────────────────────────────────────────────

ALTER TABLE "orders"
  ADD COLUMN "customer_id" UUID;

CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL;

-- ─── customer_consents ───────────────────────────────────────────────────────

CREATE TABLE "customer_consents" (
  "id"             UUID              NOT NULL DEFAULT gen_random_uuid(),
  "customer_id"    UUID              NOT NULL,
  "channel"        "consent_channel" NOT NULL,
  "is_granted"     BOOLEAN           NOT NULL DEFAULT false,
  "granted_at"     TIMESTAMPTZ,
  "revoked_at"     TIMESTAMPTZ,
  "consent_source" VARCHAR(64),
  "ip_address"     VARCHAR(64),
  "created_at"     TIMESTAMPTZ       NOT NULL DEFAULT now(),
  "updated_at"     TIMESTAMPTZ       NOT NULL DEFAULT now(),

  CONSTRAINT "customer_consents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "customer_consents_customer_id_channel_key" UNIQUE ("customer_id", "channel")
);

CREATE INDEX "customer_consents_customer_id_idx" ON "customer_consents"("customer_id");

ALTER TABLE "customer_consents"
  ADD CONSTRAINT "customer_consents_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE;

-- ─── loyalty_tiers ───────────────────────────────────────────────────────────

CREATE TABLE "loyalty_tiers" (
  "id"             UUID          NOT NULL DEFAULT gen_random_uuid(),
  "business_id"    UUID          NOT NULL,
  "name"           VARCHAR(64)   NOT NULL,
  "minimum_points" DECIMAL(14,2) NOT NULL,
  "multiplier"     DECIMAL(6,2)  NOT NULL DEFAULT 1,
  "benefits"       JSONB,
  "is_default"     BOOLEAN       NOT NULL DEFAULT false,
  "created_at"     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  "updated_at"     TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT "loyalty_tiers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "loyalty_tiers_business_id_name_key" UNIQUE ("business_id", "name")
);

CREATE INDEX "loyalty_tiers_business_id_idx"                ON "loyalty_tiers"("business_id");
CREATE INDEX "loyalty_tiers_business_id_minimum_points_idx" ON "loyalty_tiers"("business_id", "minimum_points");

ALTER TABLE "loyalty_tiers"
  ADD CONSTRAINT "loyalty_tiers_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT;

-- ─── loyalty_transactions ────────────────────────────────────────────────────

CREATE TABLE "loyalty_transactions" (
  "id"             UUID              NOT NULL DEFAULT gen_random_uuid(),
  "customer_id"    UUID              NOT NULL,
  "outlet_id"      UUID              NOT NULL,
  "tx_type"        "loyalty_tx_type" NOT NULL,
  "points"         DECIMAL(14,2)     NOT NULL,
  "order_id"       UUID,
  "reference_type" VARCHAR(64),
  "reference_id"   UUID,
  "notes"          VARCHAR(500),
  "expires_at"     TIMESTAMPTZ,
  "created_by_id"  UUID,
  "created_at"     TIMESTAMPTZ       NOT NULL DEFAULT now(),
  "updated_at"     TIMESTAMPTZ       NOT NULL DEFAULT now(),

  CONSTRAINT "loyalty_transactions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "loyalty_transactions_customer_id_created_at_idx" ON "loyalty_transactions"("customer_id", "created_at");
CREATE INDEX "loyalty_transactions_outlet_id_created_at_idx"   ON "loyalty_transactions"("outlet_id", "created_at");
CREATE INDEX "loyalty_transactions_order_id_tx_type_idx"       ON "loyalty_transactions"("order_id", "tx_type");

ALTER TABLE "loyalty_transactions"
  ADD CONSTRAINT "loyalty_transactions_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "loyalty_transactions_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "loyalty_transactions_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "loyalty_transactions_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL;

-- ─── coupons ─────────────────────────────────────────────────────────────────

CREATE TABLE "coupons" (
  "id"                      UUID          NOT NULL DEFAULT gen_random_uuid(),
  "business_id"             UUID          NOT NULL,
  "code"                    VARCHAR(64)   NOT NULL,
  "name"                    VARCHAR(120)  NOT NULL,
  "description"             VARCHAR(500),
  "coupon_type"             "coupon_type" NOT NULL,
  "discount_value"          DECIMAL(12,2) NOT NULL,
  "minimum_order_amount"    DECIMAL(12,2),
  "maximum_discount_amount" DECIMAL(12,2),
  "applicable_item_ids"     UUID[]        NOT NULL DEFAULT '{}',
  "usage_limit"             INT,
  "per_customer_limit"      INT           NOT NULL DEFAULT 1,
  "usage_count"             INT           NOT NULL DEFAULT 0,
  "is_active"               BOOLEAN       NOT NULL DEFAULT true,
  "valid_from"              TIMESTAMPTZ   NOT NULL,
  "valid_to"                TIMESTAMPTZ   NOT NULL,
  "created_by_id"           UUID,
  "created_at"              TIMESTAMPTZ   NOT NULL DEFAULT now(),
  "updated_at"              TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT "coupons_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "coupons_business_id_code_key" UNIQUE ("business_id", "code")
);

CREATE INDEX "coupons_business_id_is_active_idx" ON "coupons"("business_id", "is_active");
CREATE INDEX "coupons_valid_from_valid_to_idx"   ON "coupons"("valid_from", "valid_to");

ALTER TABLE "coupons"
  ADD CONSTRAINT "coupons_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "coupons_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL;

-- ─── coupon_usages ───────────────────────────────────────────────────────────

CREATE TABLE "coupon_usages" (
  "id"              UUID          NOT NULL DEFAULT gen_random_uuid(),
  "coupon_id"       UUID          NOT NULL,
  "customer_id"     UUID,
  "order_id"        UUID          NOT NULL,
  "discount_amount" DECIMAL(12,2) NOT NULL,
  "redeemed_at"     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  "created_at"      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  "updated_at"      TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT "coupon_usages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "coupon_usages_coupon_id_order_id_key" UNIQUE ("coupon_id", "order_id")
);

CREATE INDEX "coupon_usages_coupon_id_customer_id_idx" ON "coupon_usages"("coupon_id", "customer_id");
CREATE INDEX "coupon_usages_order_id_idx"              ON "coupon_usages"("order_id");

ALTER TABLE "coupon_usages"
  ADD CONSTRAINT "coupon_usages_coupon_id_fkey"
    FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "coupon_usages_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "coupon_usages_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE;

-- ─── customer_feedbacks ──────────────────────────────────────────────────────

CREATE TABLE "customer_feedbacks" (
  "id"              UUID              NOT NULL DEFAULT gen_random_uuid(),
  "business_id"     UUID              NOT NULL,
  "outlet_id"       UUID              NOT NULL,
  "customer_id"     UUID,
  "order_id"        UUID,
  "rating"          "feedback_rating" NOT NULL,
  "comment"         VARCHAR(1000),
  "status"          "feedback_status" NOT NULL DEFAULT 'OPEN',
  "source"          VARCHAR(32)       NOT NULL DEFAULT 'MANUAL',
  "responded_by_id" UUID,
  "response_notes"  VARCHAR(1000),
  "resolved_at"     TIMESTAMPTZ,
  "created_at"      TIMESTAMPTZ       NOT NULL DEFAULT now(),
  "updated_at"      TIMESTAMPTZ       NOT NULL DEFAULT now(),

  CONSTRAINT "customer_feedbacks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "customer_feedbacks_outlet_id_status_idx"      ON "customer_feedbacks"("outlet_id", "status");
CREATE INDEX "customer_feedbacks_business_id_created_at_idx" ON "customer_feedbacks"("business_id", "created_at");
CREATE INDEX "customer_feedbacks_customer_id_idx"           ON "customer_feedbacks"("customer_id");

ALTER TABLE "customer_feedbacks"
  ADD CONSTRAINT "customer_feedbacks_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "customer_feedbacks_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "customer_feedbacks_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "customer_feedbacks_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "customer_feedbacks_responded_by_id_fkey"
    FOREIGN KEY ("responded_by_id") REFERENCES "users"("id") ON DELETE SET NULL;
