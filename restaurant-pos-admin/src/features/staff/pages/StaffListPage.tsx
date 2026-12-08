import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { outletsApi } from '@/features/outlets/api/outlets.api.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye, Plus, UserX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { staffApi } from '../api/staff.api.js';
import { SensitiveFieldMask } from '../components/SensitiveFieldMask.js';
import { useStaffPermission } from '../hooks/useStaffPermission.js';
import type { StaffProfile } from '../types/staff.types.js';

export function StaffListPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canListOutletUsers = hasPermission(currentUser, PERMISSIONS.USERS_MANAGE);
  const { canManage } = useStaffPermission();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<StaffProfile | null>(null);

  const [userId, setUserId] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [designation, setDesignation] = useState('');
  const [joiningDate, setJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [monthlySalary, setMonthlySalary] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [panNumber, setPanNumber] = useState('');

  const query = useQuery({
    queryKey: outletId
      ? queryKeys.staff.list(outletId, { page, search })
      : ['staff', 'list', 'none'],
    queryFn: () => staffApi.listStaff(outletId!, { page, search: search || undefined, limit: 20 }),
    enabled: Boolean(outletId),
  });

  const outletUsersQuery = useQuery({
    queryKey: outletId ? queryKeys.outlets.users(outletId, { limit: 100 }) : ['outlet', 'users'],
    queryFn: () => outletsApi.listUsers(outletId!, { limit: 100 }),
    enabled: Boolean(outletId && createOpen && canListOutletUsers),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      staffApi.createStaff(outletId!, {
        userId: userId.trim(),
        employeeCode: employeeCode.trim().toUpperCase(),
        designation: designation.trim(),
        joiningDate,
        monthlySalary: monthlySalary.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        ifscCode: ifscCode.trim().toUpperCase() || undefined,
        panNumber: panNumber.trim().toUpperCase() || undefined,
      }),
    onSuccess: async () => {
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.staff.all });
      toast.success('Staff profile created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => staffApi.deactivateStaff(id),
    onSuccess: async () => {
      setDeactivateTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.staff.all });
      toast.success('Staff member deactivated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<StaffProfile, unknown>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Employee',
        cell: ({ row }) => (
          <div>
            <Link
              to={`/staff/${row.original.id}`}
              className="font-semibold text-[var(--ink-primary)] hover:text-[var(--brand-primary)] hover:underline"
            >
              {row.original.user?.name ?? row.original.employeeCode}
            </Link>
            <p className="text-xs text-[var(--ink-muted)]">
              <code>{row.original.employeeCode}</code> • {row.original.designation}
            </p>
          </div>
        ),
      },
      {
        id: 'salary',
        header: 'Monthly Salary',
        cell: ({ row }) => (
          <SensitiveFieldMask
            label="Monthly Salary"
            value={row.original.monthlySalary}
            canReveal={canManage}
          />
        ),
      },
      {
        id: 'bank',
        header: 'Bank Account',
        cell: ({ row }) => (
          <SensitiveFieldMask
            label="Bank Account"
            value={row.original.bankAccountNumber}
            canReveal={canManage}
          />
        ),
      },
      {
        id: 'joining',
        header: 'Joined',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.joiningDate)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'ACTIVE' : 'INACTIVE'} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="icon" asChild>
              <Link to={`/staff/${row.original.id}`} aria-label="View staff details">
                <Eye className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            {canManage && row.original.isActive ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-[var(--status-danger)]"
                onClick={() => setDeactivateTarget(row.original)}
                aria-label="Deactivate staff"
              >
                <UserX className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [canManage],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Staff Directory" description="HR profiles, bank masking & schedules." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Staff Directory" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Directory & HR"
        description="Manage outlet employee profiles with permission-gated bank/PAN masking."
        actions={
          canManage ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Add Staff Profile
            </Button>
          ) : null
        }
      />

      <div className="max-w-sm">
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search employee name, code, designation..."
        />
      </div>

      <DataTable
        caption="Outlet staff directory"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Staff Profile"
        size="lg"
        isBusy={createMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium">User Account UUID *</label>
            {outletUsersQuery.data?.items.length ? (
              <select
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                required
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
              >
                <option value="">Select outlet user...</option>
                {outletUsersQuery.data.items.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            ) : (
              <Input
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                required
                placeholder="Existing user UUID"
                className="mt-1"
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Employee Code *</label>
              <Input
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                required
                placeholder="EMP-001"
                className="mt-1 uppercase"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Designation *</label>
              <Input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                required
                placeholder="Senior Captain"
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Joining Date *</label>
              <Input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                required
                className="mt-1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Monthly Salary (INR)</label>
              <Input
                value={monthlySalary}
                onChange={(e) => setMonthlySalary(e.target.value)}
                placeholder="35000.00"
                className="mt-1 tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium">Bank Account</label>
              <Input
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">IFSC</label>
              <Input
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value)}
                className="mt-1 uppercase"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">PAN</label>
              <Input
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value)}
                className="mt-1 uppercase"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Create Profile
            </Button>
          </div>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
        title="Deactivate Staff Profile?"
        description={`Mark ${deactivateTarget?.user?.name ?? deactivateTarget?.employeeCode ?? ''} as inactive?`}
        variant="destructive"
        confirmLabel="Deactivate"
        isLoading={deactivateMutation.isPending}
        onConfirm={() => {
          if (deactivateTarget) deactivateMutation.mutate(deactivateTarget.id);
        }}
      />
    </div>
  );
}
