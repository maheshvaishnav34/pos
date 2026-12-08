-- Step 10: Inventory, Recipes & Procurement
-- Migration: 20261128000007_step10_inventory_procurement

-- ─── Enums ───────────────────────────────────────────────────────────────────

CREATE TYPE "ingredient_unit" AS ENUM (
  'KG', 'GRAM', 'LITRE', 'ML', 'PIECE', 'DOZEN', 'PACKET', 'BOX', 'BOTTLE', 'OTHER'
);

CREATE TYPE "stock_movement_type" AS ENUM (
  'PURCHASE', 'SALE_DEDUCTION', 'MANUAL_ADJUSTMENT', 'WASTAGE',
  'TRANSFER_IN', 'TRANSFER_OUT', 'OPENING', 'RETURN_TO_SUPPLIER',
  'STAFF_MEAL', 'COMPLIMENTARY'
);

CREATE TYPE "purchase_order_status" AS ENUM (
  'DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'
);

CREATE TYPE "grn_status" AS ENUM ('DRAFT', 'CONFIRMED', 'DISCREPANCY');

CREATE TYPE "stock_alert_type" AS ENUM ('LOW_STOCK', 'OUT_OF_STOCK', 'EXPIRY_SOON');

CREATE TYPE "quality_status" AS ENUM ('ACCEPTED', 'REJECTED', 'PARTIAL');

-- ─── ingredients ─────────────────────────────────────────────────────────────

CREATE TABLE "ingredients" (
  "id"             UUID         NOT NULL DEFAULT gen_random_uuid(),
  "business_id"    UUID         NOT NULL,
  "name"           VARCHAR(150) NOT NULL,
  "code"           VARCHAR(64)  NOT NULL,
  "description"    VARCHAR(500),
  "unit"           "ingredient_unit" NOT NULL DEFAULT 'KG',
  "category_code"  VARCHAR(64),
  "reorder_level"  DECIMAL(14,4) NOT NULL DEFAULT 0,
  "reorder_qty"    DECIMAL(14,4) NOT NULL DEFAULT 0,
  "standard_cost"  DECIMAL(12,4) NOT NULL DEFAULT 0,
  "is_active"      BOOLEAN      NOT NULL DEFAULT true,
  "created_at"     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "updated_at"     TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT "ingredients_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ingredients_business_id_code_key" UNIQUE ("business_id", "code")
);

CREATE INDEX "ingredients_business_id_idx"            ON "ingredients"("business_id");
CREATE INDEX "ingredients_business_id_is_active_idx"  ON "ingredients"("business_id", "is_active");
CREATE INDEX "ingredients_business_id_name_idx"       ON "ingredients"("business_id", "name");

ALTER TABLE "ingredients"
  ADD CONSTRAINT "ingredients_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT;

-- ─── recipe_ingredients ───────────────────────────────────────────────────────

CREATE TABLE "recipe_ingredients" (
  "id"              UUID          NOT NULL DEFAULT gen_random_uuid(),
  "menu_item_id"    UUID          NOT NULL,
  "ingredient_id"   UUID          NOT NULL,
  "quantity"        DECIMAL(14,4) NOT NULL,
  "unit"            "ingredient_unit" NOT NULL DEFAULT 'KG',
  "yield_percent"   DECIMAL(6,2)  NOT NULL DEFAULT 100,
  "wastage_percent" DECIMAL(6,2)  NOT NULL DEFAULT 0,
  "notes"           VARCHAR(300),
  "created_at"      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  "updated_at"      TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT "recipe_ingredients_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recipe_ingredients_menu_item_id_ingredient_id_key" UNIQUE ("menu_item_id", "ingredient_id")
);

CREATE INDEX "recipe_ingredients_menu_item_id_idx"  ON "recipe_ingredients"("menu_item_id");
CREATE INDEX "recipe_ingredients_ingredient_id_idx" ON "recipe_ingredients"("ingredient_id");

ALTER TABLE "recipe_ingredients"
  ADD CONSTRAINT "recipe_ingredients_menu_item_id_fkey"
    FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "recipe_ingredients_ingredient_id_fkey"
    FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT;

-- ─── stock_ledger ─────────────────────────────────────────────────────────────

CREATE TABLE "stock_ledger" (
  "id"              UUID                NOT NULL DEFAULT gen_random_uuid(),
  "outlet_id"       UUID                NOT NULL,
  "ingredient_id"   UUID                NOT NULL,
  "movement_type"   "stock_movement_type" NOT NULL,
  "qty"             DECIMAL(14,4)       NOT NULL,
  "unit_cost"       DECIMAL(12,4)       NOT NULL DEFAULT 0,
  "total_cost"      DECIMAL(14,4)       NOT NULL DEFAULT 0,
  "batch_number"    VARCHAR(64),
  "expiry_date"     DATE,
  "reference_type"  VARCHAR(64),
  "reference_id"    UUID,
  "notes"           VARCHAR(500),
  "performed_by_id" UUID,
  "performed_at"    TIMESTAMPTZ         NOT NULL DEFAULT now(),
  "created_at"      TIMESTAMPTZ         NOT NULL DEFAULT now(),

  CONSTRAINT "stock_ledger_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "stock_ledger_outlet_ingredient_idx"   ON "stock_ledger"("outlet_id", "ingredient_id");
CREATE INDEX "stock_ledger_outlet_movement_idx"     ON "stock_ledger"("outlet_id", "movement_type");
CREATE INDEX "stock_ledger_outlet_performed_at_idx" ON "stock_ledger"("outlet_id", "performed_at");
CREATE INDEX "stock_ledger_ingredient_batch_idx"    ON "stock_ledger"("ingredient_id", "batch_number");

ALTER TABLE "stock_ledger"
  ADD CONSTRAINT "stock_ledger_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "stock_ledger_ingredient_id_fkey"
    FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "stock_ledger_performed_by_id_fkey"
    FOREIGN KEY ("performed_by_id") REFERENCES "users"("id") ON DELETE SET NULL;

-- ─── stock_balances ───────────────────────────────────────────────────────────

CREATE TABLE "stock_balances" (
  "id"            UUID          NOT NULL DEFAULT gen_random_uuid(),
  "outlet_id"     UUID          NOT NULL,
  "ingredient_id" UUID          NOT NULL,
  "current_qty"   DECIMAL(14,4) NOT NULL DEFAULT 0,
  "avg_cost"      DECIMAL(12,4) NOT NULL DEFAULT 0,
  "updated_at"    TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT "stock_balances_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_balances_outlet_id_ingredient_id_key" UNIQUE ("outlet_id", "ingredient_id")
);

CREATE INDEX "stock_balances_outlet_id_idx" ON "stock_balances"("outlet_id");

ALTER TABLE "stock_balances"
  ADD CONSTRAINT "stock_balances_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "stock_balances_ingredient_id_fkey"
    FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT;

-- ─── suppliers ────────────────────────────────────────────────────────────────

CREATE TABLE "suppliers" (
  "id"            UUID         NOT NULL DEFAULT gen_random_uuid(),
  "business_id"   UUID         NOT NULL,
  "name"          VARCHAR(150) NOT NULL,
  "code"          VARCHAR(64)  NOT NULL,
  "contact_name"  VARCHAR(120),
  "email"         VARCHAR(255),
  "phone"         VARCHAR(30),
  "address"       VARCHAR(300),
  "gstin"         VARCHAR(32),
  "payment_terms" VARCHAR(120),
  "is_active"     BOOLEAN      NOT NULL DEFAULT true,
  "created_at"    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "updated_at"    TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "suppliers_business_id_code_key" UNIQUE ("business_id", "code")
);

CREATE INDEX "suppliers_business_id_idx"           ON "suppliers"("business_id");
CREATE INDEX "suppliers_business_id_is_active_idx" ON "suppliers"("business_id", "is_active");

ALTER TABLE "suppliers"
  ADD CONSTRAINT "suppliers_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT;

-- ─── supplier_items ───────────────────────────────────────────────────────────

CREATE TABLE "supplier_items" (
  "id"            UUID         NOT NULL DEFAULT gen_random_uuid(),
  "supplier_id"   UUID         NOT NULL,
  "ingredient_id" UUID         NOT NULL,
  "supplier_code" VARCHAR(64),
  "unit_cost"     DECIMAL(12,4) NOT NULL,
  "lead_time_days" INT         NOT NULL DEFAULT 0,
  "is_preferred"  BOOLEAN      NOT NULL DEFAULT false,
  "created_at"    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "updated_at"    TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT "supplier_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_items_supplier_id_ingredient_id_key" UNIQUE ("supplier_id", "ingredient_id")
);

CREATE INDEX "supplier_items_supplier_id_idx"   ON "supplier_items"("supplier_id");
CREATE INDEX "supplier_items_ingredient_id_idx" ON "supplier_items"("ingredient_id");

ALTER TABLE "supplier_items"
  ADD CONSTRAINT "supplier_items_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "supplier_items_ingredient_id_fkey"
    FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT;

-- ─── purchase_orders ──────────────────────────────────────────────────────────

CREATE TABLE "purchase_orders" (
  "id"             UUID                  NOT NULL DEFAULT gen_random_uuid(),
  "outlet_id"      UUID                  NOT NULL,
  "business_id"    UUID                  NOT NULL,
  "supplier_id"    UUID                  NOT NULL,
  "po_number"      VARCHAR(32)           NOT NULL,
  "status"         "purchase_order_status" NOT NULL DEFAULT 'DRAFT',
  "expected_date"  DATE,
  "notes"          VARCHAR(500),
  "total_amount"   DECIMAL(14,4)         NOT NULL DEFAULT 0,
  "created_by_id"  UUID,
  "approved_by_id" UUID,
  "approved_at"    TIMESTAMPTZ,
  "cancel_reason"  VARCHAR(300),
  "created_at"     TIMESTAMPTZ           NOT NULL DEFAULT now(),
  "updated_at"     TIMESTAMPTZ           NOT NULL DEFAULT now(),

  CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_orders_outlet_id_po_number_key" UNIQUE ("outlet_id", "po_number")
);

CREATE INDEX "purchase_orders_outlet_id_status_idx"     ON "purchase_orders"("outlet_id", "status");
CREATE INDEX "purchase_orders_outlet_id_created_at_idx" ON "purchase_orders"("outlet_id", "created_at");
CREATE INDEX "purchase_orders_supplier_id_idx"          ON "purchase_orders"("supplier_id");

ALTER TABLE "purchase_orders"
  ADD CONSTRAINT "purchase_orders_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "purchase_orders_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "purchase_orders_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "purchase_orders_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "purchase_orders_approved_by_id_fkey"
    FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL;

-- ─── purchase_order_items ─────────────────────────────────────────────────────

CREATE TABLE "purchase_order_items" (
  "id"                UUID            NOT NULL DEFAULT gen_random_uuid(),
  "purchase_order_id" UUID            NOT NULL,
  "ingredient_id"     UUID            NOT NULL,
  "ordered_qty"       DECIMAL(14,4)   NOT NULL,
  "unit"              "ingredient_unit" NOT NULL DEFAULT 'KG',
  "unit_cost"         DECIMAL(12,4)   NOT NULL,
  "total_cost"        DECIMAL(14,4)   NOT NULL,
  "received_qty"      DECIMAL(14,4)   NOT NULL DEFAULT 0,
  "created_at"        TIMESTAMPTZ     NOT NULL DEFAULT now(),
  "updated_at"        TIMESTAMPTZ     NOT NULL DEFAULT now(),

  CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "purchase_order_items_purchase_order_id_idx" ON "purchase_order_items"("purchase_order_id");
CREATE INDEX "purchase_order_items_ingredient_id_idx"     ON "purchase_order_items"("ingredient_id");

ALTER TABLE "purchase_order_items"
  ADD CONSTRAINT "purchase_order_items_purchase_order_id_fkey"
    FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "purchase_order_items_ingredient_id_fkey"
    FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT;

-- ─── goods_receipts ───────────────────────────────────────────────────────────

CREATE TABLE "goods_receipts" (
  "id"                UUID         NOT NULL DEFAULT gen_random_uuid(),
  "outlet_id"         UUID         NOT NULL,
  "purchase_order_id" UUID         NOT NULL,
  "grn_number"        VARCHAR(32)  NOT NULL,
  "status"            "grn_status" NOT NULL DEFAULT 'DRAFT',
  "received_by_id"    UUID,
  "received_at"       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "notes"             VARCHAR(500),
  "discrepancy_note"  VARCHAR(500),
  "created_at"        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "updated_at"        TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT "goods_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "goods_receipts_outlet_id_grn_number_key" UNIQUE ("outlet_id", "grn_number")
);

CREATE INDEX "goods_receipts_outlet_id_status_idx"  ON "goods_receipts"("outlet_id", "status");
CREATE INDEX "goods_receipts_purchase_order_id_idx" ON "goods_receipts"("purchase_order_id");

ALTER TABLE "goods_receipts"
  ADD CONSTRAINT "goods_receipts_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "goods_receipts_purchase_order_id_fkey"
    FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "goods_receipts_received_by_id_fkey"
    FOREIGN KEY ("received_by_id") REFERENCES "users"("id") ON DELETE SET NULL;

-- ─── grn_items ────────────────────────────────────────────────────────────────

CREATE TABLE "grn_items" (
  "id"                      UUID            NOT NULL DEFAULT gen_random_uuid(),
  "goods_receipt_id"        UUID            NOT NULL,
  "purchase_order_item_id"  UUID            NOT NULL,
  "ingredient_id"           UUID            NOT NULL,
  "received_qty"            DECIMAL(14,4)   NOT NULL,
  "unit"                    "ingredient_unit" NOT NULL DEFAULT 'KG',
  "unit_cost"               DECIMAL(12,4)   NOT NULL,
  "total_cost"              DECIMAL(14,4)   NOT NULL,
  "batch_number"            VARCHAR(64),
  "expiry_date"             DATE,
  "quality_status"          "quality_status" NOT NULL DEFAULT 'ACCEPTED',
  "rejection_reason"        VARCHAR(300),
  "created_at"              TIMESTAMPTZ     NOT NULL DEFAULT now(),
  "updated_at"              TIMESTAMPTZ     NOT NULL DEFAULT now(),

  CONSTRAINT "grn_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "grn_items_goods_receipt_id_idx" ON "grn_items"("goods_receipt_id");
CREATE INDEX "grn_items_ingredient_id_idx"    ON "grn_items"("ingredient_id");

ALTER TABLE "grn_items"
  ADD CONSTRAINT "grn_items_goods_receipt_id_fkey"
    FOREIGN KEY ("goods_receipt_id") REFERENCES "goods_receipts"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "grn_items_purchase_order_item_id_fkey"
    FOREIGN KEY ("purchase_order_item_id") REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "grn_items_ingredient_id_fkey"
    FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT;

-- ─── stock_alerts ─────────────────────────────────────────────────────────────

CREATE TABLE "stock_alerts" (
  "id"                 UUID               NOT NULL DEFAULT gen_random_uuid(),
  "outlet_id"          UUID               NOT NULL,
  "ingredient_id"      UUID               NOT NULL,
  "alert_type"         "stock_alert_type" NOT NULL,
  "current_qty"        DECIMAL(14,4)      NOT NULL,
  "threshold_qty"      DECIMAL(14,4)      NOT NULL,
  "is_acknowledged"    BOOLEAN            NOT NULL DEFAULT false,
  "acknowledged_by_id" UUID,
  "acknowledged_at"    TIMESTAMPTZ,
  "created_at"         TIMESTAMPTZ        NOT NULL DEFAULT now(),
  "updated_at"         TIMESTAMPTZ        NOT NULL DEFAULT now(),

  CONSTRAINT "stock_alerts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "stock_alerts_outlet_id_is_acknowledged_idx" ON "stock_alerts"("outlet_id", "is_acknowledged");
CREATE INDEX "stock_alerts_outlet_id_alert_type_idx"      ON "stock_alerts"("outlet_id", "alert_type");
CREATE INDEX "stock_alerts_ingredient_id_idx"             ON "stock_alerts"("ingredient_id");

ALTER TABLE "stock_alerts"
  ADD CONSTRAINT "stock_alerts_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "stock_alerts_ingredient_id_fkey"
    FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "stock_alerts_acknowledged_by_id_fkey"
    FOREIGN KEY ("acknowledged_by_id") REFERENCES "users"("id") ON DELETE SET NULL;
