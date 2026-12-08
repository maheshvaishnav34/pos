import { PERMISSIONS } from '@/config/permissions.js';
import { hasPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';

export function useStaffPermission() {
  const user = useAuthStore((s) => s.user);
  return {
    canView: hasPermission(user, PERMISSIONS.STAFF_VIEW),
    canManage: hasPermission(user, PERMISSIONS.STAFF_MANAGE),
    canRecordAttendance: hasPermission(user, PERMISSIONS.STAFF_ATTENDANCE),
    canManageLeaves: hasPermission(user, PERMISSIONS.STAFF_LEAVES_MANAGE),
  };
}
