-- Step 12: Reports, Analytics & Day-End Close
-- Migration: 20261128000009_step12_reports_dayend

-- ─── Enums ───────────────────────────────────────────────────────────────────

CREATE TYPE "business_date_status" AS ENUM ('OPEN', 'CLOSED', 'LOCKED');

CREATE TYPE "report_export_status" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

CREATE TYPE "report_export_format" AS ENUM ('CSV', 'JSON');

-- ─── business_dates ──────────────────────────────────────────────────────────

CREATE TABLE "business_dates" (
  "id"              UUID                   NOT NULL DEFAULT gen_random_uuid(),
  "outlet_id"       UUID                   NOT NULL,
  "business_date"   DATE                   NOT NULL,
  "status"          "business_date_status" NOT NULL DEFAULT 'OPEN',
  "opened_by_id"    UUID,
  "closed_by_id"    UUID,
  "closed_at"       TIMESTAMPTZ,
  "locked_by_id"    UUID,
  "locked_at"       TIMESTAMPTZ,
  "cash_variance"   DECIMAL(12,2),
  "closing_summary" JSONB,
  "reopened_by_id"  UUID,
  "reopened_at"     TIMESTAMPTZ,
  "reopen_reason"   VARCHAR(500),
  "created_at"      TIMESTAMPTZ            NOT NULL DEFAULT now(),
  "updated_at"      TIMESTAMPTZ            NOT NULL DEFAULT now(),

  CONSTRAINT "business_dates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "business_dates_outlet_id_business_date_key" UNIQUE ("outlet_id", "business_date")
);

CREATE INDEX "business_dates_outlet_id_status_idx"        ON "business_dates"("outlet_id", "status");
CREATE INDEX "business_dates_outlet_id_business_date_idx" ON "business_dates"("outlet_id", "business_date");

ALTER TABLE "business_dates"
  ADD CONSTRAINT "business_dates_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "business_dates_opened_by_id_fkey"
    FOREIGN KEY ("opened_by_id") REFERENCES "users"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "business_dates_closed_by_id_fkey"
    FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "business_dates_locked_by_id_fkey"
    FOREIGN KEY ("locked_by_id") REFERENCES "users"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "business_dates_reopened_by_id_fkey"
    FOREIGN KEY ("reopened_by_id") REFERENCES "users"("id") ON DELETE SET NULL;

-- ─── report_exports ──────────────────────────────────────────────────────────

CREATE TABLE "report_exports" (
  "id"              UUID                   NOT NULL DEFAULT gen_random_uuid(),
  "outlet_id"       UUID                   NOT NULL,
  "report_type"     VARCHAR(100)           NOT NULL,
  "format"          "report_export_format" NOT NULL DEFAULT 'CSV',
  "parameters"      JSONB                  NOT NULL,
  "status"          "report_export_status" NOT NULL DEFAULT 'PENDING',
  "file_url"        VARCHAR(500),
  "content"         TEXT,
  "error_message"   VARCHAR(500),
  "requested_by_id" UUID,
  "generated_at"    TIMESTAMPTZ,
  "created_at"      TIMESTAMPTZ            NOT NULL DEFAULT now(),
  "updated_at"      TIMESTAMPTZ            NOT NULL DEFAULT now(),

  CONSTRAINT "report_exports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "report_exports_outlet_id_status_idx"     ON "report_exports"("outlet_id", "status");
CREATE INDEX "report_exports_outlet_id_created_at_idx" ON "report_exports"("outlet_id", "created_at");

ALTER TABLE "report_exports"
  ADD CONSTRAINT "report_exports_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "report_exports_requested_by_id_fkey"
    FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL;
