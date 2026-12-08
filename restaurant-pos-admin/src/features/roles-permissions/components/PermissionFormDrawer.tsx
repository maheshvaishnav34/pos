import { FieldError } from '@/components/shared/FieldError.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { parseApiError } from '@/lib/api-error.js';
import { cn } from '@/lib/cn.js';
import { applyServerFieldErrors } from '@/lib/form-utils.js';
import { queryKeys } from '@/lib/query-keys.js';
import type { Permission } from '@/types/rbac.types.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { rbacApi } from '../api/rbac.api.js';
import {
  createPermissionSchema,
  type CreatePermissionFormValues,
  toCreatePermissionPayload,
} from '../schemas/rbac.schema.js';

export interface PermissionFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (permission: Permission) => void;
}

export function PermissionFormDrawer({ open, onOpenChange, onSuccess }: PermissionFormDrawerProps) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CreatePermissionFormValues>({
    resolver: zodResolver(createPermissionSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      code: '',
      name: '',
      module: '',
      description: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset({ code: '', name: '', module: '', description: '' });
  }, [open, reset]);

  const mutation = useMutation({
    mutationFn: (values: CreatePermissionFormValues) =>
      rbacApi.createPermission(toCreatePermissionPayload(values)),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.permissions.all });
      toast.success(`Created permission ${created.code}`);
      onOpenChange(false);
      onSuccess?.(created);
    },
    onError: (err) => {
      const apiErr = parseApiError(err);
      setServerError(
        applyServerFieldErrors(apiErr, setError, ['code', 'name', 'module', 'description']),
      );
    },
  });

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Create Custom Permission"
      description="Register a fine-grained <module>.<action> permission rule for custom roles."
      isBusy={mutation.isPending}
    >
      <form
        noValidate
        onSubmit={handleSubmit((values) => {
          setServerError(null);
          mutation.mutate(values);
        })}
        className="space-y-4"
      >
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
          <div>
            <label
              htmlFor={`${baseId}-code`}
              className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
            >
              Permission Code <span className="text-[var(--brand-primary)]">*</span>
            </label>
            <Input
              id={`${baseId}-code`}
              autoFocus
              required
              placeholder="reports.export"
              className="lowercase"
              aria-invalid={errors.code ? 'true' : undefined}
              aria-describedby={errors.code ? `${baseId}-code-err` : undefined}
              {...register('code', {
                onChange: (event) => {
                  event.target.value = String(event.target.value).toLowerCase();
                },
              })}
            />
            <FieldError id={`${baseId}-code-err`} message={errors.code?.message} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-name`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Display Name <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-name`}
                required
                placeholder="Export Reports"
                aria-invalid={errors.name ? 'true' : undefined}
                aria-describedby={errors.name ? `${baseId}-name-err` : undefined}
                {...register('name')}
              />
              <FieldError id={`${baseId}-name-err`} message={errors.name?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-module`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Module <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-module`}
                required
                placeholder="reports"
                className="lowercase"
                aria-invalid={errors.module ? 'true' : undefined}
                aria-describedby={errors.module ? `${baseId}-module-err` : undefined}
                {...register('module', {
                  onChange: (event) => {
                    event.target.value = String(event.target.value).toLowerCase();
                  },
                })}
              />
              <FieldError id={`${baseId}-module-err`} message={errors.module?.message} />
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
              placeholder="Explain what capability this permission unlocks."
              aria-invalid={errors.description ? 'true' : undefined}
              aria-describedby={errors.description ? `${baseId}-desc-err` : undefined}
              className={cn(
                'flex w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--ink-primary)] shadow-2xs transition-colors placeholder:text-[var(--ink-muted)] disabled:cursor-not-allowed disabled:opacity-50',
              )}
              {...register('description')}
            />
            <FieldError id={`${baseId}-desc-err`} message={errors.description?.message} />
          </div>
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
            {mutation.isPending ? 'Creating Permission...' : 'Create Permission'}
          </Button>
        </div>
      </form>
    </SideDrawer>
  );
}
