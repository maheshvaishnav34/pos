-- CreateEnum
CREATE TYPE "TableStatus" AS ENUM ('AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING', 'INACTIVE');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateTable
CREATE TABLE "floor_sections" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(300),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "floor_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tables" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "table_number" VARCHAR(32) NOT NULL,
    "display_name" VARCHAR(100),
    "capacity" INTEGER NOT NULL,
    "min_capacity" INTEGER NOT NULL DEFAULT 1,
    "status" "TableStatus" NOT NULL DEFAULT 'AVAILABLE',
    "shape" VARCHAR(32),
    "position_x" INTEGER,
    "position_y" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "table_id" UUID,
    "guest_name" VARCHAR(120) NOT NULL,
    "guest_phone" VARCHAR(30) NOT NULL,
    "guest_email" VARCHAR(255),
    "party_size" INTEGER NOT NULL,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "expected_duration_minutes" INTEGER NOT NULL DEFAULT 90,
    "status" "ReservationStatus" NOT NULL DEFAULT 'PENDING',
    "deposit_amount" DECIMAL(12,2),
    "deposit_paid" BOOLEAN NOT NULL DEFAULT false,
    "special_request" VARCHAR(500),
    "internal_notes" VARCHAR(500),
    "confirmed_at" TIMESTAMP(3),
    "seated_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" VARCHAR(300),
    "no_show_at" TIMESTAMP(3),
    "waitlist_position" INTEGER,
    "assigned_captain_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "floor_sections_outlet_id_name_key" ON "floor_sections"("outlet_id", "name");

-- CreateIndex
CREATE INDEX "floor_sections_outlet_id_sort_order_idx" ON "floor_sections"("outlet_id", "sort_order");

-- CreateIndex
CREATE INDEX "floor_sections_outlet_id_is_active_idx" ON "floor_sections"("outlet_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "tables_outlet_id_table_number_key" ON "tables"("outlet_id", "table_number");

-- CreateIndex
CREATE INDEX "tables_outlet_id_status_idx" ON "tables"("outlet_id", "status");

-- CreateIndex
CREATE INDEX "tables_outlet_id_is_active_idx" ON "tables"("outlet_id", "is_active");

-- CreateIndex
CREATE INDEX "tables_section_id_idx" ON "tables"("section_id");

-- CreateIndex
CREATE INDEX "reservations_outlet_id_status_idx" ON "reservations"("outlet_id", "status");

-- CreateIndex
CREATE INDEX "reservations_outlet_id_scheduled_at_idx" ON "reservations"("outlet_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "reservations_table_id_status_scheduled_at_idx" ON "reservations"("table_id", "status", "scheduled_at");

-- CreateIndex
CREATE INDEX "reservations_outlet_id_waitlist_position_idx" ON "reservations"("outlet_id", "waitlist_position");

-- AddForeignKey
ALTER TABLE "floor_sections" ADD CONSTRAINT "floor_sections_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tables" ADD CONSTRAINT "tables_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tables" ADD CONSTRAINT "tables_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "floor_sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "tables"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_assigned_captain_id_fkey" FOREIGN KEY ("assigned_captain_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
