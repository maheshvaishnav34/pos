import { Input } from '@/components/ui/input.js';
import { cn } from '@/lib/cn.js';
import { Eye, EyeOff } from 'lucide-react';
import { useId, useState, type ComponentProps } from 'react';

export interface PasswordInputProps extends Omit<ComponentProps<'input'>, 'type'> {
  hasError?: boolean;
}

export function PasswordInput({ className, hasError = false, ref, ...props }: PasswordInputProps) {
  const [revealed, setRevealed] = useState(false);
  const warningId = useId();

  return (
    <div className="relative">
      <Input
        ref={ref}
        type={revealed ? 'text' : 'password'}
        aria-invalid={hasError ? 'true' : 'false'}
        className={cn('pr-11', hasError && 'border-[var(--status-danger)]', className)}
        {...props}
      />
      <span id={warningId} className="sr-only">
        Warning: toggling visibility will display your password on screen.
      </span>
      <button
        type="button"
        aria-pressed={revealed}
        aria-label={revealed ? 'Hide password' : 'Show password'}
        aria-describedby={warningId}
        onClick={() => setRevealed((prev) => !prev)}
        className="absolute inset-y-0 right-1 my-auto inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]"
      >
        {revealed ? (
          <EyeOff className="size-4" aria-hidden="true" />
        ) : (
          <Eye className="size-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
