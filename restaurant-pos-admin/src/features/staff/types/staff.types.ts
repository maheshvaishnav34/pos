export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'TRAINEE';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY' | 'HOLIDAY' | 'LEAVE';
export type ShiftType = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT' | 'FLEXIBLE';
export type DayOfWeek =
  'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface StaffProfile {
  id: string;
  userId: string;
  outletId: string;
  workScheduleId: string | null;
  employeeCode: string;
  designation: string;
  department: string | null;
  employmentType: EmploymentType;
  joiningDate: string;
  relievingDate: string | null;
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
  createdAt: string;
}

export interface WorkSchedule {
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

export interface AttendanceRecord {
  id: string;
  staffProfileId: string;
  outletId: string;
  workScheduleId: string | null;
  attendanceDate: string;
  status: AttendanceStatus;
  checkInTime: string | null;
  checkOutTime: string | null;
  breakMinutes: number;
  workMinutes: number;
  overtimeMinutes: number;
  notes: string | null;
  createdAt: string;
}

export interface LeaveRequest {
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
  createdAt: string;
}
