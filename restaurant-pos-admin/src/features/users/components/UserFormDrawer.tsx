import { FieldError } from '@/components/shared/FieldError.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { PasswordInput } from '@/features/auth/components/PasswordInput.js';
import { businessesApi } from '@/features/businesses/api/businesses.api.js';
import { outletsApi } from '@/features/outlets/api/outlets.api.js';
import { rbacApi } from '@/features/roles-permissions/api/rbac.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { applyServerFieldErrors } from '@/lib/form-utils.js';
import { idbCache } from '@/lib/idb-cache.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { Role, User } from '@/types/rbac.types.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { usersApi } from '../api/users.api.js';
import {
  CREATE_USER_DEFAULTS,
  createUserSchema,
  type CreateUserFormValues,
  type ScopedRoleDraftRow,
  toCreateUserPayload,
  toUpdateUserPayload,
  updateUserSchema,
  type UpdateUserFormValues,
  validateScopedRoleAssignments,
} from '../schemas/user.schema.js';

const USER_CREATE_DRAFT_KEY = 'draft:user:create';
const USER_FORM_FIELDS: readonly (keyof CreateUserFormValues)[] = [
  'name',
  'email',
  'username',
  'phone',
  'password',
];

type CreateDraftNonSecret = Omit<CreateUserFormValues, 'password'>;

export interface UserFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userToEdit?: User | null;
  onSuccess?: (user: User) => void;
}

export function UserFormDrawer({ open, onOpenChange, userToEdit, onSuccess }: UserFormDrawerProps) {
  const isEdit = Boolean(userToEdit);
  const currentActor = useAuthStore((s) => s.user);
  const canViewBusinesses = hasPermission(currentActor, PERMISSIONS.BUSINESSES_VIEW);
  const canViewOutlets = hasPermission(currentActor, PERMISSIONS.OUTLETS_VIEW);
  const canManageRoles = hasPermission(currentActor, PERMISSIONS.ROLES_MANAGE);
  const queryClient = useQueryClient();
  const baseId = useId();

  const [serverError, setServerError] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [roleRows, setRoleRows] = useState<ScopedRoleDraftRow[]>([]);
  const [roleRowErrors, setRoleRowErrors] = useState<Record<string, string>>({});

  const businessesQuery = useQuery({
    queryKey: queryKeys.businesses.list({ scope: 'user-form', limit: 50 }),
    queryFn: () => businessesApi.list({ limit: 50 }),
    enabled: open && canViewBusinesses,
    staleTime: 60_000,
  });

  const outletsQuery = useQuery({
    queryKey: queryKeys.outlets.list({ scope: 'user-form', limit: 100 }),
    queryFn: () => outletsApi.list({ limit: 100 }),
    enabled: open && canViewOutlets,
    staleTime: 60_000,
  });

  const rolesQuery = useQuery({
    queryKey: queryKeys.roles.list({ scope: 'user-form', limit: 100, isActive: true }),
    queryFn: () => rbacApi.listRoles({ limit: 100, isActive: true }),
    enabled: open && !isEdit && canManageRoles,
    staleTime: 60_000,
  });

  const assignableRoles = useMemo(() => {
    const items = rolesQuery.data?.items ?? [];
    if (!currentActor || currentActor.isSuperAdmin) return items;
    return items.filter(
      (role) =>
        role.scope !== 'PLATFORM' && role.hierarchyLevel > currentActor.highestHierarchyLevel,
    );
  }, [rolesQuery.data, currentActor]);

  const rolesById = useMemo(
    () => new Map<string, Role>(assignableRoles.map((r) => [r.id, r])),
    [assignableRoles],
  );

  const schema = useMemo(() => (isEdit ? updateUserSchema : createUserSchema), [isEdit]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(schema as typeof createUserSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: CREATE_USER_DEFAULTS,
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    setRoleRowErrors({});

    if (userToEdit) {
      setRestoredDraft(false);
      setRoleRows([]);
      reset({
        name: userToEdit.name,
        email: userToEdit.email,
        username: userToEdit.username,
        phone: userToEdit.phone ?? '',
        password: '',
        businessIds: userToEdit.businesses.filter((b) => b.isActive).map((b) => b.businessId),
        outletIds: userToEdit.outlets.filter((o) => o.isActive).map((o) => o.outletId),
      });
      return;
    }

    let cancelled = false;
    setRoleRows([]);
    void idbCache.getDraft<CreateDraftNonSecret>(USER_CREATE_DRAFT_KEY).then((draft) => {
      if (cancelled) return;
      if (draft?.value) {
        reset({
          ...CREATE_USER_DEFAULTS,
          ...draft.value,
          password: '',
        });
        setRestoredDraft(true);
      } else {
        reset(CREATE_USER_DEFAULTS);
        setRestoredDraft(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, userToEdit, reset]);

  useEffect(() => {
    if (!open || isEdit) return;
    let timeout: number | undefined;
    const subscription = watch((values) => {
      if (!isDirty) return;
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => {
        const nonSecret: CreateDraftNonSecret = {
          name: values.name ?? '',
          email: values.email ?? '',
          username: values.username ?? '',
          phone: values.phone ?? '',
          businessIds: (values.businessIds ?? []).filter((id): id is string => Boolean(id)),
          outletIds: (values.outletIds ?? []).filter((id): id is string => Boolean(id)),
        };
        void idbCache.saveDraft(USER_CREATE_DRAFT_KEY, nonSecret);
      }, 300);
    });
    return () => {
      window.clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, [open, isEdit, isDirty, watch]);

  const selectedBusinessIds = watch('businessIds') ?? [];
  const selectedOutletIds = watch('outletIds') ?? [];

  const availableBusinesses = useMemo(() => {
    if (businessesQuery.data?.items) {
      return businessesQuery.data.items.map((b) => ({ id: b.id, label: b.businessName }));
    }
    return (currentActor?.businesses ?? [])
      .filter((b) => b.isActive)
      .map((b) => ({ id: b.businessId, label: `Business ${b.businessId.slice(0, 8)}` }));
  }, [businessesQuery.data, currentActor]);

  const availableOutlets = useMemo(() => {
    if (outletsQuery.data?.items) {
      return outletsQuery.data.items.map((o) => ({
        id: o.id,
        businessId: o.businessId,
        label: `${o.outletName} (${o.outletCode})`,
      }));
    }
    return (currentActor?.outlets ?? [])
      .filter((o) => o.isActive)
      .map((o) => ({
        id: o.outletId,
        businessId: o.businessId,
        label: `Outlet ${o.outletId.slice(0, 8)}`,
      }));
  }, [outletsQuery.data, currentActor]);

  const mutation = useMutation({
    mutationFn: async (values: CreateUserFormValues) => {
      if (userToEdit) {
        return usersApi.update(userToEdit.id, toUpdateUserPayload(values as UpdateUserFormValues));
      }
      const roleCheck = validateScopedRoleAssignments(roleRows, rolesById);
      return usersApi.create(toCreateUserPayload(values, roleCheck.payload));
    },
    onSuccess: async (saved) => {
      if (!isEdit) {
        await idbCache.clearDraft(USER_CREATE_DRAFT_KEY);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.users.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.businesses.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.all }),
      ]);
      toast.success(isEdit ? `Updated user ${saved.name}` : `Created user ${saved.name}`);
      onOpenChange(false);
      onSuccess?.(saved);
    },
    onError: (err) => {
      const apiErr = parseApiError(err);
      setServerError(applyServerFieldErrors(apiErr, setError, USER_FORM_FIELDS));
    },
  });

  const toggleIdInArray = (field: 'businessIds' | 'outletIds', id: string) => {
    const current = field === 'businessIds' ? selectedBusinessIds : selectedOutletIds;
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    setValue(field, next, { shouldDirty: true });
  };

  const addRoleRow = () => {
    setRoleRows((prev) => [
      ...prev,
      {
        rowKey: crypto.randomUUID(),
        roleId: assignableRoles[0]?.id ?? '',
        businessId: availableBusinesses[0]?.id ?? '',
        outletId: availableOutlets[0]?.id ?? '',
      },
    ]);
  };

  const handleFormSubmit = (values: CreateUserFormValues) => {
    setServerError(null);
    if (!isEdit && roleRows.length > 0) {
      const check = validateScopedRoleAssignments(roleRows, rolesById);
      if (!check.valid) {
        setRoleRowErrors(check.errors);
        return;
      }
    }
    setRoleRowErrors({});
    mutation.mutate(values);
  };

  const handleDiscardDraft = async () => {
    await idbCache.clearDraft(USER_CREATE_DRAFT_KEY);
    reset(CREATE_USER_DEFAULTS);
    setRestoredDraft(false);
  };

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? `Edit ${userToEdit?.name ?? 'User'}` : 'Create Staff User'}
      description={
        isEdit
          ? 'Update profile identity and tenant access assignments.'
          : 'Provision a staff member with strong credentials, scoped roles, and outlet access.'
      }
      isBusy={mutation.isPending}
    >
      <form noValidate onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
        {restoredDraft && !isEdit ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-info)]/30 bg-[var(--status-info-bg)] px-3.5 py-2.5 text-xs text-[var(--status-info)]">
            <div className="flex items-center gap-2 font-medium">
              <Badge variant="info">Draft restored</Badge>
              <span>Recovered non-secret user profile fields from browser storage.</span>
            </div>
            <button
              type="button"
              onClick={() => void handleDiscardDraft()}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold underline hover:no-underline"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Discard draft
            </button>
          </div>
        ) : null}

        {serverError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] p-3 text-sm text-[var(--status-danger)]"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <fieldset disabled={mutation.isPending} className="space-y-4">
          <legend className="text-sm font-semibold text-[var(--ink-primary)]">
            Identity & Credentials
          </legend>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-name`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Full Name <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-name`}
                autoFocus
                required
                autoComplete="name"
                placeholder="e.g. Aarav Sharma"
                aria-invalid={errors.name ? 'true' : undefined}
                aria-describedby={errors.name ? `${baseId}-name-err` : undefined}
                {...register('name')}
              />
              <FieldError id={`${baseId}-name-err`} message={errors.name?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-username`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Username <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-username`}
                required
                autoComplete="username"
                placeholder="aarav.sharma"
                aria-invalid={errors.username ? 'true' : undefined}
                aria-describedby={errors.username ? `${baseId}-username-err` : undefined}
                {...register('username')}
              />
              <FieldError id={`${baseId}-username-err`} message={errors.username?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-email`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Email Address <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-email`}
                type="email"
                required
                autoComplete="email"
                placeholder="aarav@spicegarden.in"
                aria-invalid={errors.email ? 'true' : undefined}
                aria-describedby={errors.email ? `${baseId}-email-err` : undefined}
                {...register('email')}
              />
              <FieldError id={`${baseId}-email-err`} message={errors.email?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-phone`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Phone Number
              </label>
              <Input
                id={`${baseId}-phone`}
                type="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                aria-invalid={errors.phone ? 'true' : undefined}
                aria-describedby={errors.phone ? `${baseId}-phone-err` : undefined}
                {...register('phone')}
              />
              <FieldError id={`${baseId}-phone-err`} message={errors.phone?.message} />
            </div>

            {!isEdit ? (
              <div className="sm:col-span-2">
                <label
                  htmlFor={`${baseId}-password`}
                  className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
                >
                  Initial Password <span className="text-[var(--brand-primary)]">*</span>
                </label>
                <PasswordInput
                  id={`${baseId}-password`}
                  required
                  autoComplete="new-password"
                  placeholder="Min 8 chars, upper + lower + digit"
                  aria-invalid={errors.password ? 'true' : undefined}
                  aria-describedby={errors.password ? `${baseId}-password-err` : undefined}
                  {...register('password')}
                />
                <FieldError id={`${baseId}-password-err`} message={errors.password?.message} />
              </div>
            ) : null}
          </div>
        </fieldset>

        {availableBusinesses.length > 0 ? (
          <fieldset disabled={mutation.isPending} className="space-y-2">
            <legend className="text-sm font-semibold text-[var(--ink-primary)]">
              Authorized Businesses
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {availableBusinesses.map((biz) => {
                const checked = selectedBusinessIds.includes(biz.id);
                return (
                  <label
                    key={biz.id}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-sm hover:bg-[var(--surface-muted)]/60"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIdInArray('businessIds', biz.id)}
                      className="size-4 accent-[var(--brand-primary)]"
                    />
                    <span className="font-medium text-[var(--ink-primary)]">{biz.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        {availableOutlets.length > 0 ? (
          <fieldset disabled={mutation.isPending} className="space-y-2">
            <legend className="text-sm font-semibold text-[var(--ink-primary)]">
              Authorized Outlets
            </legend>
            <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {availableOutlets.map((outlet) => {
                const checked = selectedOutletIds.includes(outlet.id);
                return (
                  <label
                    key={outlet.id}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-sm hover:bg-[var(--surface-muted)]/60"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIdInArray('outletIds', outlet.id)}
                      className="size-4 accent-[var(--brand-primary)]"
                    />
                    <span className="text-[var(--ink-primary)]">{outlet.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        {!isEdit && canManageRoles ? (
          <fieldset disabled={mutation.isPending} className="space-y-3">
            <div className="flex items-center justify-between">
              <legend className="text-sm font-semibold text-[var(--ink-primary)]">
                Initial Scoped Role Assignments
              </legend>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={assignableRoles.length === 0}
                onClick={addRoleRow}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add Role
              </Button>
            </div>

            {roleRows.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                Optional — you can also assign scoped roles after creating the user.
              </p>
            ) : (
              <div className="space-y-2.5">
                {roleRows.map((row) => {
                  const matchedRole = rolesById.get(row.roleId);
                  return (
                    <div
                      key={row.rowKey}
                      className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-5">
                          <label className="mb-1 block text-xs font-medium text-[var(--ink-muted)]">
                            Role
                          </label>
                          <select
                            aria-label="Select initial role"
                            value={row.roleId}
                            onChange={(e) => {
                              const nextRoleId = e.target.value;
                              setRoleRows((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey ? { ...r, roleId: nextRoleId } : r,
                                ),
                              );
                            }}
                            className="min-h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-2.5 text-sm text-[var(--ink-primary)]"
                          >
                            {assignableRoles.map((role) => (
                              <option key={role.id} value={role.id}>
                                {role.name} ({role.scope})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-6">
                          {matchedRole?.scope === 'BUSINESS' ? (
                            <>
                              <label className="mb-1 block text-xs font-medium text-[var(--ink-muted)]">
                                Target Business
                              </label>
                              <select
                                aria-label="Target business for initial role"
                                value={row.businessId}
                                onChange={(e) => {
                                  const nextBizId = e.target.value;
                                  setRoleRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, businessId: nextBizId } : r,
                                    ),
                                  );
                                }}
                                className="min-h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-2.5 text-sm text-[var(--ink-primary)]"
                              >
                                <option value="">Select business...</option>
                                {availableBusinesses.map((biz) => (
                                  <option key={biz.id} value={biz.id}>
                                    {biz.label}
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : matchedRole?.scope === 'OUTLET' ? (
                            <>
                              <label className="mb-1 block text-xs font-medium text-[var(--ink-muted)]">
                                Target Outlet
                              </label>
                              <select
                                aria-label="Target outlet for initial role"
                                value={row.outletId}
                                onChange={(e) => {
                                  const nextOutletId = e.target.value;
                                  const matchedOutlet = availableOutlets.find(
                                    (o) => o.id === nextOutletId,
                                  );
                                  setRoleRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            outletId: nextOutletId,
                                            businessId: matchedOutlet?.businessId ?? '',
                                          }
                                        : r,
                                    ),
                                  );
                                }}
                                className="min-h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-2.5 text-sm text-[var(--ink-primary)]"
                              >
                                <option value="">Select outlet...</option>
                                {availableOutlets.map((outlet) => (
                                  <option key={outlet.id} value={outlet.id}>
                                    {outlet.label}
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <div className="flex h-full items-end pb-2 text-xs text-[var(--ink-muted)]">
                              Platform-wide scope
                            </div>
                          )}
                        </div>

                        <div className="flex items-end justify-end sm:col-span-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Remove role assignment row"
                            onClick={() =>
                              setRoleRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey))
                            }
                          >
                            <Trash2 className="size-4 text-[var(--status-danger)]" />
                          </Button>
                        </div>
                      </div>
                      {roleRowErrors[row.rowKey] ? (
                        <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                          {roleRowErrors[row.rowKey]}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </fieldset>
        ) : null}

        <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending
              ? isEdit
                ? 'Saving User...'
                : 'Creating User...'
              : isEdit
                ? 'Save User Changes'
                : 'Create User'}
          </Button>
        </div>
      </form>
    </SideDrawer>
  );
}
