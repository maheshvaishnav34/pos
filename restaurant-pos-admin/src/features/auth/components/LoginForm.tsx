import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { AppApiError, parseApiError } from '@/lib/api-error.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Clock } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { authApi } from '../api/auth.api.js';
import { loginSchema, type LoginFormValues } from '../schemas/auth.schema.js';
import { getDefaultLandingRoute } from '../utils/landing-route.js';
import { PasswordInput } from './PasswordInput.js';

interface RedirectState {
  from?: { pathname?: string; search?: string };
}

export function LoginForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const syncWithUser = useTenantStore((s) => s.syncWithUser);

  const [serverError, setServerError] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  const identifierErrorId = useId();
  const passwordErrorId = useId();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  useEffect(() => {
    if (rateLimitSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRateLimitSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitSeconds]);

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const result = await authApi.login({
        identifier: values.identifier,
        password: values.password,
      });
      setSession({
        accessToken: result.accessToken,
        user: result.user,
      });
      syncWithUser(result.user);
      toast.success(`Welcome back, ${result.user.name}`);

      const state = location.state as RedirectState | null;
      const fromPath = state?.from?.pathname
        ? `${state.from.pathname}${state.from.search ?? ''}`
        : null;
      const destination =
        fromPath && fromPath !== '/login' ? fromPath : getDefaultLandingRoute(result.user);

      navigate(destination, { replace: true });
    } catch (error) {
      const apiErr = parseApiError(error);
      if (apiErr.statusCode === 429) {
        setRateLimitSeconds(60);
        setServerError('Too many login attempts. Please wait a moment before trying again.');
        return;
      }

      if (apiErr instanceof AppApiError) {
        const fieldErrors = apiErr.getFieldErrors();
        if (fieldErrors.identifier) {
          setError('identifier', { message: fieldErrors.identifier });
        }
        if (fieldErrors.password) {
          setError('password', { message: fieldErrors.password });
        }
      }

      setServerError(apiErr.message);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate className="space-y-4">
      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-300/60 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--status-danger)]"
        >
          {rateLimitSeconds > 0 ? (
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <div>
            <p className="font-medium">{serverError}</p>
            {rateLimitSeconds > 0 ? (
              <p className="mt-0.5 text-xs">Retry available in {rateLimitSeconds}s.</p>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="login-identifier" className="block text-sm font-medium">
          Email or Username <span aria-hidden="true">*</span>
        </label>
        <Input
          id="login-identifier"
          type="text"
          autoComplete="username"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          required
          aria-invalid={errors.identifier ? 'true' : 'false'}
          aria-describedby={errors.identifier ? identifierErrorId : undefined}
          placeholder="owner@restaurant.com"
          className={errors.identifier ? 'border-[var(--status-danger)]' : undefined}
          {...register('identifier')}
        />
        {errors.identifier ? (
          <p id={identifierErrorId} className="text-xs font-medium text-[var(--status-danger)]">
            {errors.identifier.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="login-password" className="block text-sm font-medium">
            Password <span aria-hidden="true">*</span>
          </label>
          <Link
            to="/forgot-password"
            className="text-xs font-medium text-[var(--brand-primary)] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <PasswordInput
          id="login-password"
          autoComplete="current-password"
          enterKeyHint="done"
          required
          hasError={Boolean(errors.password)}
          aria-describedby={errors.password ? passwordErrorId : undefined}
          placeholder="Enter your password"
          {...register('password')}
        />
        {errors.password ? (
          <p id={passwordErrorId} className="text-xs font-medium text-[var(--status-danger)]">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting || rateLimitSeconds > 0}>
        {isSubmitting ? 'Signing In...' : 'Sign In'}
      </Button>
    </form>
  );
}
