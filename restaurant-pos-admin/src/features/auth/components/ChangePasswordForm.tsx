import { Button } from '@/components/ui/button.js';
import { AppApiError, parseApiError } from '@/lib/api-error.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { authApi } from '../api/auth.api.js';
import { changePasswordSchema, type ChangePasswordFormValues } from '../schemas/auth.schema.js';
import { PasswordInput } from './PasswordInput.js';

export function ChangePasswordForm() {
  const clearSession = useAuthStore((s) => s.clearSession);
  const resetTenant = useTenantStore((s) => s.reset);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [serverError, setServerError] = useState<string | null>(null);
  const currentErrorId = useId();
  const rulesId = useId();
  const newErrorId = useId();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      currentPassword: '',
      newPassword: '',
    },
  });

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setServerError(null);
    try {
      await authApi.changePassword(values);
      // Backend revokes all active refresh tokens and sets passwordChangedAt on password change.
      clearSession();
      resetTenant();
      queryClient.clear();
      toast.success('Password updated. Please sign in again with your new password.');
      navigate('/login', { replace: true });
    } catch (error) {
      const apiErr = parseApiError(error);
      if (apiErr instanceof AppApiError) {
        const fields = apiErr.getFieldErrors();
        if (fields.currentPassword)
          setError('currentPassword', { message: fields.currentPassword });
        if (fields.newPassword) setError('newPassword', { message: fields.newPassword });
      }
      setServerError(apiErr.message);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="space-y-4">
      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-300/60 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--status-danger)]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="current-password" className="block text-sm font-medium">
          Current Password <span aria-hidden="true">*</span>
        </label>
        <PasswordInput
          id="current-password"
          autoComplete="current-password"
          enterKeyHint="next"
          required
          hasError={Boolean(errors.currentPassword)}
          aria-describedby={errors.currentPassword ? currentErrorId : undefined}
          placeholder="Enter current password"
          {...register('currentPassword')}
        />
        {errors.currentPassword ? (
          <p id={currentErrorId} className="text-xs font-medium text-[var(--status-danger)]">
            {errors.currentPassword.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="new-password" className="block text-sm font-medium">
          New Password <span aria-hidden="true">*</span>
        </label>
        <p id={rulesId} className="text-xs text-[var(--ink-muted)]">
          Minimum 8 characters with uppercase, lowercase, and numeric digit. Changing password
          revokes all active sessions.
        </p>
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          enterKeyHint="done"
          required
          hasError={Boolean(errors.newPassword)}
          aria-describedby={errors.newPassword ? `${rulesId} ${newErrorId}` : rulesId}
          placeholder="Enter new strong password"
          {...register('newPassword')}
        />
        {errors.newPassword ? (
          <p id={newErrorId} className="text-xs font-medium text-[var(--status-danger)]">
            {errors.newPassword.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Updating Password...' : 'Update Password'}
      </Button>
    </form>
  );
}
