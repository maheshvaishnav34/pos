import { FieldError } from '@/components/shared/FieldError.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { Switch } from '@/components/ui/switch.js';
import { parseApiError } from '@/lib/api-error.js';
import { cn } from '@/lib/cn.js';
import { applyServerFieldErrors } from '@/lib/form-utils.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { Role } from '@/types/rbac.types.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Lock } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { rbacApi } from '../api/rbac.api.js';
import {
  buildRoleFormSchema,
  type RoleFormValues,
  toCreateRolePayload,
  toUpdateRolePayload,
} from '../schemas/rbac.schema.js';

export interface RoleFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roleToEdit?: Role | null;
  onSuccess?: (role: Role) => void;
}

export function RoleFormDrawer({ open, onOpenChange, roleToEdit, onSuccess }: RoleFormDrawerProps) {
  const isEdit = Boolean(roleToEdit);
  const isSystem = Boolean(roleToEdit?.isSystem);
  const isSuperAdminRole = roleToEdit?.code === 'SUPER_ADMIN';
  const actor = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const baseId = useId();
  const [serverError, setServerError] = useState<string | null>(null);

  const schema = useMemo(() => buildRoleFormSchema(isEdit), [isEdit]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<RoleFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      code: '',
      name: '',
      description: '',
      scope: 'OUTLET',
      hierarchyLevel: 50,
      isActive: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    if (roleToEdit) {
      reset({
        code: roleToEdit.code,
        name: roleToEdit.name,
        description: roleToEdit.description ?? '',
        scope: roleToEdit.scope,
        hierarchyLevel: roleToEdit.hierarchyLevel,
        isActive: roleToEdit.isActive,
      });
    } else {
      reset({
        code: '',
        name: '',
        description: '',
        scope: 'OUTLET',
        hierarchyLevel: Math.max(50, (actor?.highestHierarchyLevel ?? 10) + 10),
        isActive: true,
      });
    }
  }, [open, roleToEdit, actor, reset]);

  const mutation = useMutation({
    mutationFn: async (values: RoleFormValues) => {
      if (roleToEdit) {
        return rbacApi.updateRole(roleToEdit.id, toUpdateRolePayload(values, isSystem));
      }
      return rbacApi.createRole(toCreateRolePayload(values));
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
      toast.success(isEdit ? `Updated role ${saved.name}` : `Created role ${saved.name}`);
      onOpenChange(false);
      onSuccess?.(saved);
    },
    onError: (err) => {
      const apiErr = parseApiError(err);
      setServerError(
        applyServerFieldErrors(apiErr, setError, [
          'code',
          'name',
          'description',
          'scope',
          'hierarchyLevel',
        ]),
      );
    },
  });

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={isEdit ? `Edit ${roleToEdit?.name ?? 'Role'}` : 'Create Custom Role'}
      description={
        isEdit
          ? 'Update display metadata or status for this RBAC role.'
          : 'Define a reusable business or outlet role and configure its privilege hierarchy.'
      }
      isBusy={mutation.isPending}
    >
      <form
        noValidate
        onSubmit={handleSubmit((values) => {
          setServerError(null);
          mutation.mutate(values);
        })}
        className="space-y-5"
      >
        {isSystem ? (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--status-info)]/30 bg-[var(--status-info-bg)] px-3.5 py-2.5 text-xs text-[var(--status-info)]">
            <Lock className="size-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>System Role Protected:</strong> Identifier code, scope, and hierarchy level
              cannot be altered on built-in roles.
            </span>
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-code`}
                className="mb-1.5 flex items-center gap-2 text-sm font-medium text-[var(--ink-primary)]"
              >
                <span>Role Code</span>
                {isEdit ? <Badge variant="secondary">Locked</Badge> : null}
              </label>
              <Input
                id={`${baseId}-code`}
                disabled={isEdit}
                placeholder="FLOOR_SUPERVISOR"
                className="uppercase"
                aria-invalid={errors.code ? 'true' : undefined}
                aria-describedby={errors.code ? `${baseId}-code-err` : undefined}
                {...register('code', {
                  onChange: (event) => {
                    event.target.value = String(event.target.value).toUpperCase();
                  },
                })}
              />
              <FieldError id={`${baseId}-code-err`} message={errors.code?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-name`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Role Name <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-name`}
                autoFocus
                required
                placeholder="Floor Supervisor"
                aria-invalid={errors.name ? 'true' : undefined}
                aria-describedby={errors.name ? `${baseId}-name-err` : undefined}
                {...register('name')}
              />
              <FieldError id={`${baseId}-name-err`} message={errors.name?.message} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-scope`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Authorization Scope
              </label>
              <Controller
                control={control}
                name="scope"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isEdit || mutation.isPending}
                  >
                    <SelectTrigger id={`${baseId}-scope`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {actor?.isSuperAdmin || field.value === 'PLATFORM' ? (
                        <SelectItem value="PLATFORM">PLATFORM</SelectItem>
                      ) : null}
                      <SelectItem value="BUSINESS">BUSINESS</SelectItem>
                      <SelectItem value="OUTLET">OUTLET</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-hierarchy`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Hierarchy Level (lower = higher authority)
              </label>
              <Input
                id={`${baseId}-hierarchy`}
                type="number"
                min={2}
                max={1000}
                disabled={isSystem}
                aria-invalid={errors.hierarchyLevel ? 'true' : undefined}
                aria-describedby={errors.hierarchyLevel ? `${baseId}-hierarchy-err` : undefined}
                {...register('hierarchyLevel', { valueAsNumber: true })}
              />
              <FieldError id={`${baseId}-hierarchy-err`} message={errors.hierarchyLevel?.message} />
            </div>
          </div>

          <div>
            <label
              htmlFor={`${baseId}-desc`}
              className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
            >
              Description
            </label>
            <textarea
              id={`${baseId}-desc`}
              rows={3}
              placeholder="Describe what responsibilities and restrictions belong to this role."
              aria-invalid={errors.description ? 'true' : undefined}
              aria-describedby={errors.description ? `${baseId}-desc-err` : undefined}
              className={cn(
                'flex w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--ink-primary)] shadow-2xs transition-colors placeholder:text-[var(--ink-muted)] disabled:cursor-not-allowed disabled:opacity-50',
              )}
              {...register('description')}
            />
            <FieldError id={`${baseId}-desc-err`} message={errors.description?.message} />
          </div>

          {isEdit ? (
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-4 py-3">
              <div>
                <div className="text-sm font-medium text-[var(--ink-primary)]">Role Active</div>
                <div className="text-xs text-[var(--ink-muted)]">
                  {isSuperAdminRole
                    ? 'SUPER_ADMIN cannot be deactivated.'
                    : 'Inactive roles cannot be granted to new users.'}
                </div>
              </div>
              <Controller
                control={control}
                name="isActive"
                render={({ field }) => (
                  <Switch
                    aria-label="Toggle role active status"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isSuperAdminRole || mutation.isPending}
                  />
                )}
              />
            </div>
          ) : null}
        </fieldset>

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
                ? 'Saving Role...'
                : 'Creating Role...'
              : isEdit
                ? 'Save Role Changes'
                : 'Create Role'}
          </Button>
        </div>
      </form>
    </SideDrawer>
  );
}
