-- CreateEnum
CREATE TYPE "BusinessStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "OutletStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "OutletOperationalStatus" AS ENUM ('OPEN', 'PAUSED', 'CLOSED');

-- DropForeignKey
ALTER TABLE "outlets" DROP CONSTRAINT "outlets_business_id_fkey";

-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "address" VARCHAR(300),
ADD COLUMN     "business_type" VARCHAR(64),
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "country" VARCHAR(100),
ADD COLUMN     "email" VARCHAR(255),
ADD COLUMN     "legal_name" VARCHAR(200),
ADD COLUMN     "logo" VARCHAR(500),
ADD COLUMN     "phone" VARCHAR(30),
ADD COLUMN     "postal_code" VARCHAR(30),
ADD COLUMN     "state" VARCHAR(100),
ADD COLUMN     "status" "BusinessStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "tax_registration_number" VARCHAR(100),
ADD COLUMN     "website" VARCHAR(255);

-- Preserve existing inactive business rows
UPDATE "businesses" SET "status" = 'INACTIVE' WHERE "is_active" = false;

-- AlterTable
ALTER TABLE "outlets" ADD COLUMN     "address" VARCHAR(300),
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "closing_time" VARCHAR(16),
ADD COLUMN     "country" VARCHAR(100),
ADD COLUMN     "email" VARCHAR(255),
ADD COLUMN     "gstin" VARCHAR(32),
ADD COLUMN     "opening_time" VARCHAR(16),
ADD COLUMN     "outlet_type" VARCHAR(64),
ADD COLUMN     "phone" VARCHAR(30),
ADD COLUMN     "postal_code" VARCHAR(30),
ADD COLUMN     "state" VARCHAR(100),
ADD COLUMN     "status" "OutletStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "timezone" VARCHAR(64);

-- Preserve existing inactive outlet rows
UPDATE "outlets" SET "status" = 'INACTIVE' WHERE "is_active" = false;

-- CreateTable
CREATE TABLE "business_settings" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "display_name" VARCHAR(150),
    "logo" VARCHAR(500),
    "contact_email" VARCHAR(255),
    "contact_phone" VARCHAR(30),
    "website" VARCHAR(255),
    "registered_address" VARCHAR(300),
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "country" VARCHAR(100),
    "postal_code" VARCHAR(30),
    "default_currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    "tax_registration_number" VARCHAR(100),
    "tax_registration_label" VARCHAR(64),
    "preferences" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outlet_settings" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "contact_email" VARCHAR(255),
    "contact_phone" VARCHAR(30),
    "address" VARCHAR(300),
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "country" VARCHAR(100),
    "postal_code" VARCHAR(30),
    "opening_time" VARCHAR(16),
    "closing_time" VARCHAR(16),
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    "gstin" VARCHAR(32),
    "receipt_footer" VARCHAR(500),
    "operational_status" "OutletOperationalStatus" NOT NULL DEFAULT 'OPEN',
    "preferences" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outlet_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "business_settings_business_id_key" ON "business_settings"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "outlet_settings_outlet_id_key" ON "outlet_settings"("outlet_id");

-- CreateIndex
CREATE INDEX "businesses_status_idx" ON "businesses"("status");

-- CreateIndex
CREATE INDEX "businesses_business_type_idx" ON "businesses"("business_type");

-- CreateIndex
CREATE INDEX "businesses_city_idx" ON "businesses"("city");

-- CreateIndex
CREATE INDEX "businesses_created_at_idx" ON "businesses"("created_at");

-- CreateIndex
CREATE INDEX "outlets_business_id_status_idx" ON "outlets"("business_id", "status");

-- CreateIndex
CREATE INDEX "outlets_city_idx" ON "outlets"("city");

-- CreateIndex
CREATE INDEX "outlets_created_at_idx" ON "outlets"("created_at");

-- AddForeignKey
ALTER TABLE "outlets" ADD CONSTRAINT "outlets_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlet_settings" ADD CONSTRAINT "outlet_settings_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
