import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface EditorialDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  lightDismiss?: boolean;
  footer?: React.ReactNode;
}

export function EditorialDialog({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-3xl',
  lightDismiss = true,
  footer,
}: EditorialDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (openRef.current) {
        onClose();
      }
    };

    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onClose]);

  const isOutside = (event: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] ${maxWidthClass} max-h-[92dvh] rounded-xl overflow-hidden`}
      {...({ closedby: lightDismiss ? 'any' : 'closerequest' } as Record<string, string>)}
      onPointerDown={(e) => {
        if (lightDismiss) pressedOutsideRef.current = isOutside(e);
      }}
      onPointerUp={(e) => {
        if (lightDismiss && pressedOutsideRef.current && isOutside(e)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
    >
      <div className="flex flex-col max-h-[92dvh] bg-[var(--bg-studio-pure)]">
        <header className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-hairline)] shrink-0">
          <div className="min-w-0">
            <h1 id={titleId} className="font-editorial text-lg sm:text-2xl font-medium leading-snug text-[var(--ink-primary)] line-clamp-2 break-words">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-0.5 text-xs sm:text-sm text-[var(--ink-muted)] line-clamp-2">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[#F3F1EC] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>

        {footer && (
          <footer className="px-5 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] shrink-0 safe-bottom">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  );
}
