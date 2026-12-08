import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { parseApiError } from '@/lib/api-error.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { authApi } from '../api/auth.api.js';
import { forgotPasswordSchema, type ForgotPasswordFormValues } from '../schemas/auth.schema.js';

export function ForgotPasswordForm() {
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const hintId = useId();
  const errorId = useId();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setServerError(null);
    try {
      const response = await authApi.forgotPassword(values.email);
      setSubmittedMessage(response.message);
    } catch (error) {
      const parsed = parseApiError(error);
      setServerError(
        parsed.statusCode === 429
          ? 'Too many password reset requests. Please wait a minute and try again.'
          : parsed.message,
      );
    }
  };

  if (submittedMessage) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-300/60 bg-[var(--status-success-bg)] px-4 py-3 text-sm text-[var(--status-success)]"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{submittedMessage}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <Link to="/reset-password" className="font-medium text-[var(--brand-primary)] underline">
            Already have a reset token?
          </Link>
          <Link to="/login" className="font-medium text-[var(--ink-secondary)] hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    );
  }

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
        <label htmlFor="forgot-email" className="block text-sm font-medium">
          Registered Email <span aria-hidden="true">*</span>
        </label>
        <p id={hintId} className="text-xs text-[var(--ink-muted)]">
          Format: name@restaurant.com
        </p>
        <Input
          id="forgot-email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          enterKeyHint="done"
          required
          aria-invalid={errors.email ? 'true' : 'false'}
          aria-describedby={errors.email ? `${hintId} ${errorId}` : hintId}
          placeholder="owner@restaurant.com"
          className={errors.email ? 'border-[var(--status-danger)]' : undefined}
          {...register('email')}
        />
        {errors.email ? (
          <p id={errorId} className="text-xs font-medium text-[var(--status-danger)]">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Sending Instructions...' : 'Send Reset Instructions'}
      </Button>

      <div className="text-center text-xs">
        <Link to="/login" className="font-medium text-[var(--ink-secondary)] hover:underline">
          Back to Sign In
        </Link>
      </div>
    </form>
  );
}
