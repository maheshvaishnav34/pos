import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { parseApiError } from '@/lib/api-error.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { authApi } from '../api/auth.api.js';
import { resetPasswordSchema, type ResetPasswordFormValues } from '../schemas/auth.schema.js';
import { PasswordInput } from './PasswordInput.js';

export function ResetPasswordForm() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const tokenErrorId = useId();
  const rulesId = useId();
  const passwordErrorId = useId();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      token: searchParams.get('token') ?? '',
      newPassword: '',
    },
  });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setServerError(null);
    try {
      await authApi.resetPassword(values);
      toast.success('Password reset successfully. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (error) {
      const parsed = parseApiError(error);
      setServerError(parsed.message);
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
        <label htmlFor="reset-token" className="block text-sm font-medium">
          Reset Token <span aria-hidden="true">*</span>
        </label>
        <Input
          id="reset-token"
          type="text"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
          enterKeyHint="next"
          required
          aria-invalid={errors.token ? 'true' : 'false'}
          aria-describedby={errors.token ? tokenErrorId : undefined}
          placeholder="Paste single-use reset token"
          className={errors.token ? 'border-[var(--status-danger)]' : undefined}
          {...register('token')}
        />
        {errors.token ? (
          <p id={tokenErrorId} className="text-xs font-medium text-[var(--status-danger)]">
            {errors.token.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="reset-new-password" className="block text-sm font-medium">
          New Password <span aria-hidden="true">*</span>
        </label>
        <p id={rulesId} className="text-xs text-[var(--ink-muted)]">
          Minimum 8 characters, including 1 uppercase letter, 1 lowercase letter, and 1 digit.
        </p>
        <PasswordInput
          id="reset-new-password"
          autoComplete="new-password"
          enterKeyHint="done"
          required
          hasError={Boolean(errors.newPassword)}
          aria-describedby={errors.newPassword ? `${rulesId} ${passwordErrorId}` : rulesId}
          placeholder="Enter a strong new password"
          {...register('newPassword')}
        />
        {errors.newPassword ? (
          <p id={passwordErrorId} className="text-xs font-medium text-[var(--status-danger)]">
            {errors.newPassword.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Resetting Password...' : 'Reset Password'}
      </Button>

      <div className="text-center text-xs">
        <Link to="/login" className="font-medium text-[var(--ink-secondary)] hover:underline">
          Back to Sign In
        </Link>
      </div>
    </form>
  );
}
