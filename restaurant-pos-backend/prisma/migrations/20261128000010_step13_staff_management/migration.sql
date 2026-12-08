-- Step 13: Staff Management, Shifts & Attendance
-- Migration: 20261128000010_step13_staff_management

-- ─── Enums ───────────────────────────────────────────────────────────────────

CREATE TYPE "employment_type" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'TRAINEE');

CREATE TYPE "attendance_status" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'HOLIDAY', 'LEAVE');

CREATE TYPE "shift_type" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING', 'NIGHT', 'FLEXIBLE');

CREATE TYPE "day_of_week" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

CREATE TYPE "leave_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- ─── work_schedules ──────────────────────────────────────────────────────────

CREATE TABLE "work_schedules" (
  "id"                     UUID           NOT NULL DEFAULT gen_random_uuid(),
  "outlet_id"              UUID           NOT NULL,
  "name"                   VARCHAR(120)   NOT NULL,
  "shift_type"             "shift_type"   NOT NULL,
  "start_time"             VARCHAR(5)     NOT NULL,
  "end_time"               VARCHAR(5)     NOT NULL,
  "break_duration_minutes" INT            NOT NULL DEFAULT 30,
  "days_of_week"           "day_of_week"[] NOT NULL DEFAULT '{}',
  "is_active"              BOOLEAN        NOT NULL DEFAULT true,
  "created_at"             TIMESTAMPTZ    NOT NULL DEFAULT now(),
  "updated_at"             TIMESTAMPTZ    NOT NULL DEFAULT now(),

  CONSTRAINT "work_schedules_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "work_schedules_outlet_id_is_active_idx" ON "work_schedules"("outlet_id", "is_active");

ALTER TABLE "work_schedules"
  ADD CONSTRAINT "work_schedules_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT;

-- ─── staff_profiles ──────────────────────────────────────────────────────────

CREATE TABLE "staff_profiles" (
  "id"                      UUID              NOT NULL DEFAULT gen_random_uuid(),
  "user_id"                 UUID              NOT NULL,
  "outlet_id"               UUID              NOT NULL,
  "work_schedule_id"        UUID,
  "employee_code"           VARCHAR(64)       NOT NULL,
  "designation"             VARCHAR(120)      NOT NULL,
  "department"              VARCHAR(120),
  "employment_type"         "employment_type" NOT NULL DEFAULT 'FULL_TIME',
  "joining_date"            DATE              NOT NULL,
  "relieving_date"          DATE,
  "emergency_contact_name"  VARCHAR(120),
  "emergency_contact_phone" VARCHAR(30),
  "bank_account_number"     VARCHAR(64),
  "ifsc_code"               VARCHAR(32),
  "pan_number"              VARCHAR(32),
  "aadhaar_last4"           VARCHAR(4),
  "monthly_salary"          DECIMAL(12,2),
  "hourly_rate"             DECIMAL(10,2),
  "notes"                   VARCHAR(500),
  "is_active"               BOOLEAN           NOT NULL DEFAULT true,
  "created_at"              TIMESTAMPTZ       NOT NULL DEFAULT now(),
  "updated_at"              TIMESTAMPTZ       NOT NULL DEFAULT now(),

  CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_profiles_user_id_key" UNIQUE ("user_id"),
  CONSTRAINT "staff_profiles_outlet_id_employee_code_key" UNIQUE ("outlet_id", "employee_code")
);

CREATE INDEX "staff_profiles_outlet_id_is_active_idx" ON "staff_profiles"("outlet_id", "is_active");

ALTER TABLE "staff_profiles"
  ADD CONSTRAINT "staff_profiles_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "staff_profiles_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "staff_profiles_work_schedule_id_fkey"
    FOREIGN KEY ("work_schedule_id") REFERENCES "work_schedules"("id") ON DELETE SET NULL;

-- ─── staff_attendances ───────────────────────────────────────────────────────

CREATE TABLE "staff_attendances" (
  "id"               UUID                NOT NULL DEFAULT gen_random_uuid(),
  "staff_profile_id" UUID                NOT NULL,
  "outlet_id"        UUID                NOT NULL,
  "work_schedule_id" UUID,
  "attendance_date"  DATE                NOT NULL,
  "status"           "attendance_status" NOT NULL DEFAULT 'PRESENT',
  "check_in_time"    TIMESTAMPTZ,
  "check_out_time"   TIMESTAMPTZ,
  "break_minutes"    INT                 NOT NULL DEFAULT 0,
  "work_minutes"     INT                 NOT NULL DEFAULT 0,
  "overtime_minutes" INT                 NOT NULL DEFAULT 0,
  "notes"            VARCHAR(500),
  "recorded_by_id"   UUID,
  "created_at"       TIMESTAMPTZ         NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ         NOT NULL DEFAULT now(),

  CONSTRAINT "staff_attendances_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_attendances_staff_profile_id_attendance_date_key" UNIQUE ("staff_profile_id", "attendance_date")
);

CREATE INDEX "staff_attendances_outlet_id_attendance_date_idx"        ON "staff_attendances"("outlet_id", "attendance_date");
CREATE INDEX "staff_attendances_staff_profile_id_attendance_date_idx" ON "staff_attendances"("staff_profile_id", "attendance_date");

ALTER TABLE "staff_attendances"
  ADD CONSTRAINT "staff_attendances_staff_profile_id_fkey"
    FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "staff_attendances_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "staff_attendances_work_schedule_id_fkey"
    FOREIGN KEY ("work_schedule_id") REFERENCES "work_schedules"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "staff_attendances_recorded_by_id_fkey"
    FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL;

-- ─── leave_requests ──────────────────────────────────────────────────────────

CREATE TABLE "leave_requests" (
  "id"               UUID           NOT NULL DEFAULT gen_random_uuid(),
  "staff_profile_id" UUID           NOT NULL,
  "outlet_id"        UUID           NOT NULL,
  "from_date"        DATE           NOT NULL,
  "to_date"          DATE           NOT NULL,
  "leave_type"       VARCHAR(64)    NOT NULL,
  "reason"           VARCHAR(500)   NOT NULL,
  "status"           "leave_status" NOT NULL DEFAULT 'PENDING',
  "approved_by_id"   UUID,
  "approval_notes"   VARCHAR(500),
  "created_at"       TIMESTAMPTZ    NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ    NOT NULL DEFAULT now(),

  CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "leave_requests_staff_profile_id_status_idx" ON "leave_requests"("staff_profile_id", "status");
CREATE INDEX "leave_requests_outlet_id_from_to_idx"       ON "leave_requests"("outlet_id", "from_date", "to_date");

ALTER TABLE "leave_requests"
  ADD CONSTRAINT "leave_requests_staff_profile_id_fkey"
    FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "leave_requests_outlet_id_fkey"
    FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE RESTRICT,
  ADD CONSTRAINT "leave_requests_approved_by_id_fkey"
    FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL;
