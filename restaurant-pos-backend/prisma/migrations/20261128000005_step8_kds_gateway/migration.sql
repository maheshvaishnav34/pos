-- CreateTable
CREATE TABLE "kitchen_stations" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "item_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kitchen_stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kitchen_display_sessions" (
    "id" UUID NOT NULL,
    "outlet_id" UUID NOT NULL,
    "station_id" UUID,
    "device_id" VARCHAR(128) NOT NULL,
    "socket_id" VARCHAR(128),
    "connected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disconnected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kitchen_display_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "kitchen_stations_outlet_id_code_key" ON "kitchen_stations"("outlet_id", "code");

-- CreateIndex
CREATE INDEX "kitchen_stations_outlet_id_is_active_sort_order_idx" ON "kitchen_stations"("outlet_id", "is_active", "sort_order");

-- CreateIndex
CREATE INDEX "kitchen_display_sessions_outlet_id_disconnected_at_idx" ON "kitchen_display_sessions"("outlet_id", "disconnected_at");

-- CreateIndex
CREATE INDEX "kitchen_display_sessions_socket_id_idx" ON "kitchen_display_sessions"("socket_id");

-- CreateIndex
CREATE INDEX "kitchen_display_sessions_station_id_idx" ON "kitchen_display_sessions"("station_id");

-- AddForeignKey
ALTER TABLE "kitchen_stations" ADD CONSTRAINT "kitchen_stations_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kitchen_display_sessions" ADD CONSTRAINT "kitchen_display_sessions_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kitchen_display_sessions" ADD CONSTRAINT "kitchen_display_sessions_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
