import type {
  AttendanceStatus,
  DayOfWeek,
  EmploymentType,
  LeaveStatus,
  ShiftType,
} from '../../../generated/prisma/client.js';

export interface StaffProfileView {
  id: string;
  userId: string;
  outletId: string;
  workScheduleId: string | null;
  employeeCode: string;
  designation: string;
  department: string | null;
  employmentType: EmploymentType;
  joiningDate: Date;
  relievingDate: Date | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  bankAccountNumber?: string | null;
  ifscCode?: string | null;
  panNumber?: string | null;
  aadhaarLast4?: string | null;
  monthlySalary: string | null;
  hourlyRate: string | null;
  notes: string | null;
  isActive: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
    username: string;
    phone: string | null;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkScheduleView {
  id: string;
  outletId: string;
  name: string;
  shiftType: ShiftType;
  startTime: string;
  endTime: string;
  breakDurationMinutes: number;
  daysOfWeek: DayOfWeek[];
  isActive: boolean;
}

export interface StaffAttendanceView {
  id: string;
  staffProfileId: string;
  outletId: string;
  workScheduleId: string | null;
  attendanceDate: string;
  status: AttendanceStatus;
  checkInTime: Date | null;
  checkOutTime: Date | null;
  breakMinutes: number;
  workMinutes: number;
  overtimeMinutes: number;
  notes: string | null;
  recordedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LeaveRequestView {
  id: string;
  staffProfileId: string;
  outletId: string;
  fromDate: string;
  toDate: string;
  leaveType: string;
  reason: string;
  status: LeaveStatus;
  approvedById: string | null;
  approvalNotes: string | null;
  createdAt: Date;
  updatedAt: Date;
}
