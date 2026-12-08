-- CreateEnum
CREATE TYPE "OrderRoundingMethod" AS ENUM ('NONE', 'NEAREST_5P', 'NEAREST_RUPEE');

-- CreateEnum
CREATE TYPE "DeviceType" AS ENUM ('POS_TERMINAL', 'KDS', 'CAPTAIN_APP', 'PRINTER', 'CASH_DRAWER');

-- CreateEnum
CREATE TYPE "ConnectorType" AS ENUM ('AGGREGATOR', 'PAYMENT_GATEWAY', 'ACCOUNTING', 'SMS', 'EMAIL', 'WHATSAPP', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ConnectorStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ERROR');

-- CreateEnum
CREATE TYPE "WebhookDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "WebhookLogStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'FAILED', 'RETRYING');

-- CreateTable
CREATE TABLE "pos_configurations" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "default_order_type" "OrderType" NOT NULL DEFAULT 'DINE_IN',
    "auto_confirm_orders" BOOLEAN NOT NULL DEFAULT false,
    "auto_send_kot" BOOLEAN NOT NULL DEFAULT false,
    "kot_print_enabled" BOOLEAN NOT NULL DEFAULT true,
    "receipt_print_enabled" BOOLEAN NOT NULL DEFAULT true,
    "discount_limit" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
    "void_requires_manager_pin" BOOLEAN NOT NULL DEFAULT true,
    "tax_mode" "TaxMode" NOT NULL DEFAULT 'EXCLUSIVE',
    "service_charge_percent" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "rounding_method" "OrderRoundingMethod" NOT NULL DEFAULT 'NONE',
    "order_number_prefix" VARCHAR(20) NOT NULL DEFAULT 'ORD',
    "invoice_number_prefix" VARCHAR(20) NOT NULL DEFAULT 'INV',
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "locale" VARCHAR(20) NOT NULL DEFAULT 'en-IN',
    "preferences" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipt_templates" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "template_name" VARCHAR(120) NOT NULL,
    "header_line_1" VARCHAR(200),
    "header_line_2" VARCHAR(200),
    "header_line_3" VARCHAR(200),
    "footer_line_1" VARCHAR(200),
    "footer_line_2" VARCHAR(200),
    "show_gstin" BOOLEAN NOT NULL DEFAULT true,
    "show_loyalty_balance" BOOLEAN NOT NULL DEFAULT false,
    "show_feedback_qr" BOOLEAN NOT NULL DEFAULT false,
    "show_order_number" BOOLEAN NOT NULL DEFAULT true,
    "logo_url" VARCHAR(500),
    "thermo_printer_width" INTEGER NOT NULL DEFAULT 80,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "receipt_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_configurations" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "tax_label" VARCHAR(64) NOT NULL,
    "rate" DECIMAL(5,2) NOT NULL,
    "applicable_to" VARCHAR(32) NOT NULL DEFAULT 'ALL',
    "is_compound" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tax_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_registrations" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "device_type" "DeviceType" NOT NULL,
    "device_name" VARCHAR(120) NOT NULL,
    "device_code" VARCHAR(64) NOT NULL,
    "ip_address" VARCHAR(64),
    "mac_address" VARCHAR(64),
    "printer_type" VARCHAR(64),
    "printer_width" INTEGER,
    "printer_ip_port" VARCHAR(64),
    "is_online" BOOLEAN NOT NULL DEFAULT false,
    "last_heartbeat_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "device_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_connectors" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "outlet_id" UUID,
    "connector_type" "ConnectorType" NOT NULL,
    "platform" VARCHAR(64) NOT NULL,
    "status" "ConnectorStatus" NOT NULL DEFAULT 'INACTIVE',
    "config" JSONB NOT NULL,
    "last_health_check_at" TIMESTAMP(3),
    "last_health_status" VARCHAR(32),
    "error_message" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_connectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_logs" (
    "id" UUID NOT NULL,
    "connector_id" UUID NOT NULL,
    "direction" "WebhookDirection" NOT NULL,
    "event_type" VARCHAR(120) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "WebhookLogStatus" NOT NULL DEFAULT 'RECEIVED',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "processed_at" TIMESTAMP(3),
    "error_message" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webhook_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pos_configurations_outlet_id_key" ON "pos_configurations"("outlet_id");

-- CreateIndex
CREATE INDEX "receipt_templates_outlet_id_is_default_idx" ON "receipt_templates"("outlet_id", "is_default");

-- CreateIndex
CREATE INDEX "tax_configurations_business_id_is_active_idx" ON "tax_configurations"("business_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "device_registrations_outlet_id_device_code_key" ON "device_registrations"("outlet_id", "device_code");

-- CreateIndex
CREATE INDEX "device_registrations_outlet_id_is_active_is_online_idx" ON "device_registrations"("outlet_id", "is_active", "is_online");

-- CreateIndex
CREATE INDEX "integration_connectors_business_id_outlet_id_idx" ON "integration_connectors"("business_id", "outlet_id");

-- CreateIndex
CREATE INDEX "webhook_logs_connector_id_created_at_idx" ON "webhook_logs"("connector_id", "created_at");

-- CreateIndex
CREATE INDEX "webhook_logs_status_created_at_idx" ON "webhook_logs"("status", "created_at");

-- AddForeignKey
ALTER TABLE "pos_configurations" ADD CONSTRAINT "pos_configurations_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_templates" ADD CONSTRAINT "receipt_templates_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_configurations" ADD CONSTRAINT "tax_configurations_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_registrations" ADD CONSTRAINT "device_registrations_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_connectors" ADD CONSTRAINT "integration_connectors_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_connectors" ADD CONSTRAINT "integration_connectors_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_logs" ADD CONSTRAINT "webhook_logs_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "integration_connectors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
