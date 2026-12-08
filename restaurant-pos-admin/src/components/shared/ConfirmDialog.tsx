import { Button } from '@/components/ui/button.js';
import { cn } from '@/lib/cn.js';
import { AlertTriangle, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive';
  isLoading?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'default',
  isLoading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onOpenChange(false);
    };

    const handleCancel = (event: Event) => {
      if (isLoading) {
        event.preventDefault();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [isLoading, onOpenChange]);

  const isOutsideRect = (clientX: number, clientY: number, rect: DOMRect) =>
    clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onPointerDown={(e) => {
        if (!dialogRef.current) return;
        pressedOutsideRef.current = isOutsideRect(
          e.clientX,
          e.clientY,
          dialogRef.current.getBoundingClientRect(),
        );
      }}
      onPointerUp={(e) => {
        if (!dialogRef.current || isLoading) return;
        if (
          pressedOutsideRef.current &&
          isOutsideRect(e.clientX, e.clientY, dialogRef.current.getBoundingClientRect())
        ) {
          onOpenChange(false);
        }
      }}
      className={cn(
        'm-auto w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 text-[var(--ink-primary)] shadow-2xl',
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {variant === 'destructive' ? (
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--status-danger-bg)] text-[var(--status-danger)]">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
          ) : null}
          <div>
            <h1 id={titleId} className="text-lg font-semibold leading-6">
              {title}
            </h1>
            <p id={descId} className="mt-2 text-sm text-[var(--ink-secondary)]">
              {description}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close dialog"
          disabled={isLoading}
          onClick={() => onOpenChange(false)}
          className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)] disabled:opacity-50"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          autoFocus={variant === 'destructive'}
          disabled={isLoading}
          onClick={() => onOpenChange(false)}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={variant === 'destructive' ? 'destructive' : 'default'}
          autoFocus={variant !== 'destructive'}
          disabled={isLoading}
          onClick={() => void onConfirm()}
        >
          {isLoading ? 'Please wait...' : confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
