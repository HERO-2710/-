import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { ManagedToast, ToastManager } from '../motion/ToastManager';

export type ToastMessage = ManagedToast;

export function Toast() {
  const [toasts, setToasts] = useState<ManagedToast[]>([]);

  useEffect(() => {
    return ToastManager.subscribe(setToasts);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 left-4 right-4 md:left-auto md:right-6 z-50 max-w-md flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const isError = toast.tone === 'error';

        return (
          <div
            key={toast.id}
            onMouseEnter={() => ToastManager.pause(toast.id)}
            onMouseLeave={() => ToastManager.resume(toast.id)}
            onTouchStart={() => ToastManager.pause(toast.id)}
            onTouchEnd={() => ToastManager.resume(toast.id)}
            className={`pointer-events-auto toast-enter relative overflow-hidden rounded-xl border shadow-[var(--modal-shadow)] backdrop-blur-md bg-[var(--surface-glass)] text-[var(--text-primary)] ${
              isError ? 'border-[var(--urgent-border)]' : 'border-[var(--border-subtle)]'
            }`}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm">
                {isError ? (
                  <AlertTriangle className="w-4 h-4 text-[var(--urgent)] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                )}
                <span>{toast.text}</span>
              </div>
              <button
                type="button"
                onClick={() => ToastManager.dismiss(toast.id)}
                aria-label="إغلاق التنبيه"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live GPU countdown progress bar */}
            <div
              aria-hidden="true"
              className="h-[2.5px] w-full bg-[var(--border-subtle)]/50"
            >
              <div
                className={`h-full w-full toast-countdown-bar ${
                  isError ? 'bg-[var(--urgent)]' : 'bg-[var(--accent)]'
                }`}
                style={{
                  animationDuration: `${toast.durationMs}ms`,
                  animationPlayState: toast.paused ? 'paused' : 'running',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
