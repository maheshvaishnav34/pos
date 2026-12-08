-- CreateEnum
CREATE TYPE "MenuRecordStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "MenuItemType" AS ENUM ('VEG', 'NON_VEG', 'EGG', 'VEGAN', 'BEVERAGE', 'COMBO', 'OTHER');

-- CreateEnum
CREATE TYPE "MenuChannelType" AS ENUM ('DINE_IN', 'TAKEAWAY', 'DELIVERY', 'QR_ORDERING', 'WEBSITE', 'AGGREGATOR');

-- CreateEnum
CREATE TYPE "ComboSelectionMode" AS ENUM ('REQUIRED', 'OPTIONAL');

-- CreateEnum
CREATE TYPE "MenuDayOfWeek" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- CreateEnum
CREATE TYPE "MenuScheduleType" AS ENUM ('AVAILABILITY', 'PRICING');

-- CreateEnum
CREATE TYPE "MenuStockStatus" AS ENUM ('IN_STOCK', 'LOW_STOCK', 'SOLD_OUT');

-- CreateEnum
CREATE TYPE "MenuVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "MenuPublishStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'PARTIAL_FAILURE', 'FAILED');

-- CreateEnum
CREATE TYPE "MenuPublishOutletStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "MenuImportStatus" AS ENUM ('PREVIEWED', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "menu_categories" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "parent_id" UUID,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(500),
    "image" VARCHAR(500),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "MenuRecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_items" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(1000),
    "image" VARCHAR(500),
    "image_meta" JSONB,
    "sku" VARCHAR(64),
    "short_code" VARCHAR(32),
    "barcode" VARCHAR(64),
    "item_type" "MenuItemType" NOT NULL DEFAULT 'OTHER',
    "base_price" DECIMAL(12,2) NOT NULL,
    "tax_class_code" VARCHAR(64),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "MenuRecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_variants" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "menu_item_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "sku" VARCHAR(64),
    "price" DECIMAL(12,2) NOT NULL,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "MenuRecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_item_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modifier_groups" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(300),
    "is_mandatory" BOOLEAN NOT NULL DEFAULT false,
    "min_selections" INTEGER NOT NULL DEFAULT 0,
    "max_selections" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "MenuRecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "modifier_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modifier_options" (
    "id" UUID NOT NULL,
    "modifier_group_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "additional_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "max_quantity" INTEGER NOT NULL DEFAULT 1,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "MenuRecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "modifier_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_item_modifier_groups" (
    "id" UUID NOT NULL,
    "menu_item_id" UUID NOT NULL,
    "modifier_group_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_item_modifier_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "combos" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(500),
    "image" VARCHAR(500),
    "combo_price" DECIMAL(12,2) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "status" "MenuRecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "combos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "combo_items" (
    "id" UUID NOT NULL,
    "combo_id" UUID NOT NULL,
    "menu_item_id" UUID NOT NULL,
    "variant_id" UUID,
    "group_name" VARCHAR(100),
    "selection_mode" "ComboSelectionMode" NOT NULL DEFAULT 'REQUIRED',
    "is_selectable" BOOLEAN NOT NULL DEFAULT true,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "additional_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "combo_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_channels" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "channel_type" "MenuChannelType" NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "config" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_channel_items" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "channel_id" UUID NOT NULL,
    "menu_item_id" UUID NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "price" DECIMAL(12,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_channel_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outlet_menus" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "name" VARCHAR(150),
    "use_business_default" BOOLEAN NOT NULL DEFAULT true,
    "last_published_version_id" UUID,
    "last_published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outlet_menus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outlet_menu_categories" (
    "id" UUID NOT NULL,
    "outlet_menu_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort_order_override" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outlet_menu_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outlet_menu_items" (
    "id" UUID NOT NULL,
    "outlet_menu_id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "menu_item_id" UUID NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "custom_price" DECIMAL(12,2),
    "is_customized" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outlet_menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_prices" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "menu_item_id" UUID NOT NULL,
    "variant_id" UUID,
    "outlet_id" UUID,
    "channel_id" UUID,
    "price" DECIMAL(12,2) NOT NULL,
    "effective_from" TIMESTAMP(3),
    "effective_to" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_schedules" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "outlet_id" UUID,
    "category_id" UUID,
    "menu_item_id" UUID,
    "name" VARCHAR(120) NOT NULL,
    "schedule_type" "MenuScheduleType" NOT NULL DEFAULT 'AVAILABILITY',
    "days_of_week" "MenuDayOfWeek"[],
    "start_time" VARCHAR(8) NOT NULL,
    "end_time" VARCHAR(8) NOT NULL,
    "valid_from" TIMESTAMP(3),
    "valid_to" TIMESTAMP(3),
    "override_price" DECIMAL(12,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_availability" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "outlet_id" UUID,
    "menu_item_id" UUID NOT NULL,
    "is_manually_enabled" BOOLEAN NOT NULL DEFAULT true,
    "stock_status" "MenuStockStatus" NOT NULL DEFAULT 'IN_STOCK',
    "unavailable_reason" VARCHAR(255),
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_versions" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "label" VARCHAR(150),
    "change_summary" VARCHAR(500),
    "status" "MenuVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "snapshot" JSONB NOT NULL,
    "created_by_id" UUID,
    "published_by_id" UUID,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_publish_jobs" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "merge_policy" VARCHAR(32) NOT NULL DEFAULT 'PRESERVE_OVERRIDES',
    "status" "MenuPublishStatus" NOT NULL DEFAULT 'PENDING',
    "total_outlets" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_publish_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_publish_outlet_results" (
    "id" UUID NOT NULL,
    "publish_job_id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "status" "MenuPublishOutletStatus" NOT NULL DEFAULT 'PENDING',
    "error_message" VARCHAR(500),
    "applied_count" INTEGER NOT NULL DEFAULT 0,
    "skipped_override_count" INTEGER NOT NULL DEFAULT 0,
    "attempted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_publish_outlet_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_import_jobs" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "status" "MenuImportStatus" NOT NULL DEFAULT 'PREVIEWED',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "valid_rows" INTEGER NOT NULL DEFAULT 0,
    "error_rows" INTEGER NOT NULL DEFAULT 0,
    "errors" JSONB,
    "parsed_payload" JSONB,
    "summary" JSONB,
    "created_by_id" UUID,
    "committed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "menu_categories_business_id_idx" ON "menu_categories"("business_id");

-- CreateIndex
CREATE INDEX "menu_categories_business_id_parent_id_idx" ON "menu_categories"("business_id", "parent_id");

-- CreateIndex
CREATE INDEX "menu_categories_business_id_status_idx" ON "menu_categories"("business_id", "status");

-- CreateIndex
CREATE INDEX "menu_categories_business_id_sort_order_idx" ON "menu_categories"("business_id", "sort_order");

-- CreateIndex
CREATE INDEX "menu_items_business_id_idx" ON "menu_items"("business_id");

-- CreateIndex
CREATE INDEX "menu_items_category_id_idx" ON "menu_items"("category_id");

-- CreateIndex
CREATE INDEX "menu_items_business_id_status_idx" ON "menu_items"("business_id", "status");

-- CreateIndex
CREATE INDEX "menu_items_business_id_sort_order_idx" ON "menu_items"("business_id", "sort_order");

-- CreateIndex
CREATE INDEX "menu_items_business_id_name_idx" ON "menu_items"("business_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "menu_items_business_id_sku_key" ON "menu_items"("business_id", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "menu_items_business_id_barcode_key" ON "menu_items"("business_id", "barcode");

-- CreateIndex
CREATE INDEX "menu_item_variants_business_id_idx" ON "menu_item_variants"("business_id");

-- CreateIndex
CREATE INDEX "menu_item_variants_menu_item_id_sort_order_idx" ON "menu_item_variants"("menu_item_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "menu_item_variants_menu_item_id_name_key" ON "menu_item_variants"("menu_item_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "menu_item_variants_business_id_sku_key" ON "menu_item_variants"("business_id", "sku");

-- CreateIndex
CREATE INDEX "modifier_groups_business_id_idx" ON "modifier_groups"("business_id");

-- CreateIndex
CREATE INDEX "modifier_groups_business_id_status_idx" ON "modifier_groups"("business_id", "status");

-- CreateIndex
CREATE INDEX "modifier_options_modifier_group_id_sort_order_idx" ON "modifier_options"("modifier_group_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "modifier_options_modifier_group_id_name_key" ON "modifier_options"("modifier_group_id", "name");

-- CreateIndex
CREATE INDEX "menu_item_modifier_groups_modifier_group_id_idx" ON "menu_item_modifier_groups"("modifier_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "menu_item_modifier_groups_menu_item_id_modifier_group_id_key" ON "menu_item_modifier_groups"("menu_item_id", "modifier_group_id");

-- CreateIndex
CREATE INDEX "combos_business_id_idx" ON "combos"("business_id");

-- CreateIndex
CREATE INDEX "combos_business_id_status_idx" ON "combos"("business_id", "status");

-- CreateIndex
CREATE INDEX "combo_items_combo_id_sort_order_idx" ON "combo_items"("combo_id", "sort_order");

-- CreateIndex
CREATE INDEX "combo_items_menu_item_id_idx" ON "combo_items"("menu_item_id");

-- CreateIndex
CREATE INDEX "menu_channels_business_id_channel_type_idx" ON "menu_channels"("business_id", "channel_type");

-- CreateIndex
CREATE UNIQUE INDEX "menu_channels_business_id_code_key" ON "menu_channels"("business_id", "code");

-- CreateIndex
CREATE INDEX "menu_channel_items_business_id_menu_item_id_idx" ON "menu_channel_items"("business_id", "menu_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "menu_channel_items_channel_id_menu_item_id_key" ON "menu_channel_items"("channel_id", "menu_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "outlet_menus_outlet_id_key" ON "outlet_menus"("outlet_id");

-- CreateIndex
CREATE INDEX "outlet_menus_business_id_idx" ON "outlet_menus"("business_id");

-- CreateIndex
CREATE INDEX "outlet_menu_categories_category_id_idx" ON "outlet_menu_categories"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "outlet_menu_categories_outlet_menu_id_category_id_key" ON "outlet_menu_categories"("outlet_menu_id", "category_id");

-- CreateIndex
CREATE INDEX "outlet_menu_items_outlet_menu_id_idx" ON "outlet_menu_items"("outlet_menu_id");

-- CreateIndex
CREATE INDEX "outlet_menu_items_menu_item_id_idx" ON "outlet_menu_items"("menu_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "outlet_menu_items_outlet_id_menu_item_id_key" ON "outlet_menu_items"("outlet_id", "menu_item_id");

-- CreateIndex
CREATE INDEX "menu_prices_business_id_menu_item_id_is_active_idx" ON "menu_prices"("business_id", "menu_item_id", "is_active");

-- CreateIndex
CREATE INDEX "menu_prices_outlet_id_channel_id_idx" ON "menu_prices"("outlet_id", "channel_id");

-- CreateIndex
CREATE INDEX "menu_prices_effective_from_effective_to_idx" ON "menu_prices"("effective_from", "effective_to");

-- CreateIndex
CREATE INDEX "menu_schedules_business_id_is_active_idx" ON "menu_schedules"("business_id", "is_active");

-- CreateIndex
CREATE INDEX "menu_schedules_outlet_id_is_active_idx" ON "menu_schedules"("outlet_id", "is_active");

-- CreateIndex
CREATE INDEX "menu_schedules_menu_item_id_is_active_idx" ON "menu_schedules"("menu_item_id", "is_active");

-- CreateIndex
CREATE INDEX "menu_schedules_category_id_is_active_idx" ON "menu_schedules"("category_id", "is_active");

-- CreateIndex
CREATE INDEX "menu_availability_business_id_outlet_id_menu_item_id_idx" ON "menu_availability"("business_id", "outlet_id", "menu_item_id");

-- CreateIndex
CREATE INDEX "menu_availability_menu_item_id_idx" ON "menu_availability"("menu_item_id");

-- CreateIndex
CREATE INDEX "menu_versions_business_id_status_idx" ON "menu_versions"("business_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "menu_versions_business_id_version_number_key" ON "menu_versions"("business_id", "version_number");

-- CreateIndex
CREATE INDEX "menu_publish_jobs_business_id_status_idx" ON "menu_publish_jobs"("business_id", "status");

-- CreateIndex
CREATE INDEX "menu_publish_outlet_results_outlet_id_idx" ON "menu_publish_outlet_results"("outlet_id");

-- CreateIndex
CREATE UNIQUE INDEX "menu_publish_outlet_results_publish_job_id_outlet_id_key" ON "menu_publish_outlet_results"("publish_job_id", "outlet_id");

-- CreateIndex
CREATE INDEX "menu_import_jobs_business_id_status_idx" ON "menu_import_jobs"("business_id", "status");

-- AddForeignKey
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "menu_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "menu_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_variants" ADD CONSTRAINT "menu_item_variants_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_variants" ADD CONSTRAINT "menu_item_variants_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modifier_groups" ADD CONSTRAINT "modifier_groups_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modifier_options" ADD CONSTRAINT "modifier_options_modifier_group_id_fkey" FOREIGN KEY ("modifier_group_id") REFERENCES "modifier_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_modifier_groups" ADD CONSTRAINT "menu_item_modifier_groups_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_item_modifier_groups" ADD CONSTRAINT "menu_item_modifier_groups_modifier_group_id_fkey" FOREIGN KEY ("modifier_group_id") REFERENCES "modifier_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "combos" ADD CONSTRAINT "combos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "combo_items" ADD CONSTRAINT "combo_items_combo_id_fkey" FOREIGN KEY ("combo_id") REFERENCES "combos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "combo_items" ADD CONSTRAINT "combo_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "combo_items" ADD CONSTRAINT "combo_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "menu_item_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_channels" ADD CONSTRAINT "menu_channels_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_channel_items" ADD CONSTRAINT "menu_channel_items_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "menu_channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_channel_items" ADD CONSTRAINT "menu_channel_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlet_menus" ADD CONSTRAINT "outlet_menus_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlet_menus" ADD CONSTRAINT "outlet_menus_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlet_menu_categories" ADD CONSTRAINT "outlet_menu_categories_outlet_menu_id_fkey" FOREIGN KEY ("outlet_menu_id") REFERENCES "outlet_menus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlet_menu_categories" ADD CONSTRAINT "outlet_menu_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "menu_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlet_menu_items" ADD CONSTRAINT "outlet_menu_items_outlet_menu_id_fkey" FOREIGN KEY ("outlet_menu_id") REFERENCES "outlet_menus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlet_menu_items" ADD CONSTRAINT "outlet_menu_items_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outlet_menu_items" ADD CONSTRAINT "outlet_menu_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_prices" ADD CONSTRAINT "menu_prices_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_prices" ADD CONSTRAINT "menu_prices_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_prices" ADD CONSTRAINT "menu_prices_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "menu_item_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_prices" ADD CONSTRAINT "menu_prices_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_prices" ADD CONSTRAINT "menu_prices_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "menu_channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_schedules" ADD CONSTRAINT "menu_schedules_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_schedules" ADD CONSTRAINT "menu_schedules_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_schedules" ADD CONSTRAINT "menu_schedules_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "menu_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_schedules" ADD CONSTRAINT "menu_schedules_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_availability" ADD CONSTRAINT "menu_availability_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_availability" ADD CONSTRAINT "menu_availability_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_availability" ADD CONSTRAINT "menu_availability_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_versions" ADD CONSTRAINT "menu_versions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_versions" ADD CONSTRAINT "menu_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_publish_jobs" ADD CONSTRAINT "menu_publish_jobs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_publish_jobs" ADD CONSTRAINT "menu_publish_jobs_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "menu_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_publish_jobs" ADD CONSTRAINT "menu_publish_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_publish_outlet_results" ADD CONSTRAINT "menu_publish_outlet_results_publish_job_id_fkey" FOREIGN KEY ("publish_job_id") REFERENCES "menu_publish_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_publish_outlet_results" ADD CONSTRAINT "menu_publish_outlet_results_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_import_jobs" ADD CONSTRAINT "menu_import_jobs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_import_jobs" ADD CONSTRAINT "menu_import_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

