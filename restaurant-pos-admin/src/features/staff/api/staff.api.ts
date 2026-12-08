import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type {
  AttendanceRecord,
  AttendanceStatus,
  DayOfWeek,
  EmploymentType,
  LeaveRequest,
  ShiftType,
  StaffProfile,
  WorkSchedule,
} from '../types/staff.types.js';

export const staffApi = {
  listStaff: async (
    outletId: string,
    params: { search?: string; isActive?: boolean; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<StaffProfile>> => {
    const raw = await apiGet<PaginatedResult<StaffProfile> | FlatPaginatedResult<StaffProfile>>(
      `/outlets/${outletId}/staff`,
      { params: cleanQueryParams(params) },
    );
    return normalizePaginatedResult(raw);
  },

  getStaffById: (id: string) => apiGet<StaffProfile>(`/staff/${id}`),

  createStaff: (
    outletId: string,
    payload: {
      userId: string;
      workScheduleId?: string;
      employeeCode: string;
      designation: string;
      department?: string;
      employmentType?: EmploymentType;
      joiningDate: string;
      bankAccountNumber?: string;
      ifscCode?: string;
      panNumber?: string;
      aadhaarLast4?: string;
      monthlySalary?: string;
      hourlyRate?: string;
    },
  ) => apiPost<StaffProfile>(`/outlets/${outletId}/staff`, payload),

  updateStaff: (
    id: string,
    payload: Partial<{
      workScheduleId: string;
      designation: string;
      department: string;
      employmentType: EmploymentType;
      bankAccountNumber: string;
      ifscCode: string;
      panNumber: string;
      aadhaarLast4: string;
      monthlySalary: string;
      hourlyRate: string;
      notes: string;
    }>,
  ) => apiPatch<StaffProfile>(`/staff/${id}`, payload),

  deactivateStaff: (id: string) => apiPatch<StaffProfile>(`/staff/${id}/deactivate`, {}),

  listSchedules: (outletId: string) =>
    apiGet<WorkSchedule[]>(`/outlets/${outletId}/staff/schedules`),

  createSchedule: (
    outletId: string,
    payload: {
      name: string;
      shiftType: ShiftType;
      startTime: string;
      endTime: string;
      breakDurationMinutes?: number;
      daysOfWeek: DayOfWeek[];
    },
  ) => apiPost<WorkSchedule>(`/outlets/${outletId}/staff/schedules`, payload),

  listAttendance: async (
    outletId: string,
    params: {
      staffProfileId?: string;
      status?: AttendanceStatus;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<PaginatedResult<AttendanceRecord>> => {
    const raw = await apiGet<
      PaginatedResult<AttendanceRecord> | FlatPaginatedResult<AttendanceRecord>
    >(`/outlets/${outletId}/attendance`, { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  recordAttendance: (
    outletId: string,
    payload: {
      staffProfileId: string;
      workScheduleId?: string;
      attendanceDate: string;
      status?: AttendanceStatus;
      checkInTime?: string;
      checkOutTime?: string;
      breakMinutes?: number;
      notes?: string;
    },
  ) => apiPost<AttendanceRecord>(`/outlets/${outletId}/attendance`, payload),

  updateAttendance: (
    outletId: string,
    id: string,
    payload: Partial<{
      status: AttendanceStatus;
      checkInTime: string;
      checkOutTime: string;
      breakMinutes: number;
      notes: string;
    }>,
  ) => apiPatch<AttendanceRecord>(`/outlets/${outletId}/attendance/${id}`, payload),

  listStaffLeaves: (staffId: string) => apiGet<LeaveRequest[]>(`/staff/${staffId}/leaves`),

  submitLeave: (
    staffId: string,
    payload: { fromDate: string; toDate: string; leaveType: string; reason: string },
  ) => apiPost<LeaveRequest>(`/staff/${staffId}/leaves`, payload),

  approveLeave: (leaveId: string, approvalNotes?: string) =>
    apiPatch<LeaveRequest>(`/leaves/${leaveId}/approve`, approvalNotes ? { approvalNotes } : {}),

  rejectLeave: (leaveId: string, approvalNotes?: string) =>
    apiPatch<LeaveRequest>(`/leaves/${leaveId}/reject`, approvalNotes ? { approvalNotes } : {}),
};
