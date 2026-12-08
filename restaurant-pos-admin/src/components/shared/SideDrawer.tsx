import { cn } from '@/lib/cn.js';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

export interface SideDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  isBusy?: boolean;
  size?: 'md' | 'lg' | 'xl';
  children: ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<SideDrawerProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-3xl',
};

/**
 * Accessible slide-over drawer implemented with native top-layer `<dialog>`.
 * Prevents background scroll via `overscroll-behavior: contain` and resets returnValue on close.
 */
export function SideDrawer({
  open,
  onOpenChange,
  title,
  description,
  isBusy = false,
  size = 'lg',
  children,
}: SideDrawerProps) {
  const titleId = useId();
  const descriptionId = useId();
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
      if (isBusy) {
        event.preventDefault();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [isBusy, onOpenChange]);

  const isOutsideRect = (clientX: number, clientY: number, rect: DOMRect) =>
    clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onPointerDown={(e) => {
        if (!dialogRef.current) return;
        pressedOutsideRef.current = isOutsideRect(
          e.clientX,
          e.clientY,
          dialogRef.current.getBoundingClientRect(),
        );
      }}
      onPointerUp={(e) => {
        if (!dialogRef.current || isBusy) return;
        if (
          pressedOutsideRef.current &&
          isOutsideRect(e.clientX, e.clientY, dialogRef.current.getBoundingClientRect())
        ) {
          onOpenChange(false);
        }
      }}
      className={cn(
        'my-0 mr-0 ml-auto h-dvh max-h-dvh w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 text-[var(--ink-primary)] shadow-2xl open:flex sm:rounded-l-2xl',
        SIZE_CLASSES[size],
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
        <div>
          <h1 id={titleId} className="text-lg font-semibold leading-6 text-[var(--ink-primary)]">
            {title}
          </h1>
          {description ? (
            <p id={descriptionId} className="mt-1 text-sm text-[var(--ink-secondary)]">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Close drawer"
          disabled={isBusy}
          onClick={() => onOpenChange(false)}
          className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)] disabled:opacity-50"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
    </dialog>
  );
}
