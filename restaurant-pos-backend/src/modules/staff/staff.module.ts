import { Module } from '@nestjs/common';
import { AttendanceController } from './attendance/attendance.controller.js';
import { AttendanceService } from './attendance/attendance.service.js';
import { LeavesController } from './leaves/leaves.controller.js';
import { LeavesService } from './leaves/leaves.service.js';
import { SchedulesController } from './schedules/schedules.controller.js';
import { SchedulesService } from './schedules/schedules.service.js';
import { StaffController } from './staff/staff.controller.js';
import { StaffService } from './staff/staff.service.js';

@Module({
  controllers: [SchedulesController, StaffController, AttendanceController, LeavesController],
  providers: [StaffService, SchedulesService, AttendanceService, LeavesService],
  exports: [StaffService, SchedulesService, AttendanceService, LeavesService],
})
export class StaffModule {}
