export type ToastTone = 'success' | 'error';

export interface ManagedToast {
  id: number;
  text: string;
  tone: ToastTone;
  durationMs: number;
  createdAt: number;
  paused: boolean;
}

type ToastListener = (toasts: ManagedToast[]) => void;

class ToastManagerClass {
  private toasts: ManagedToast[] = [];
  private listeners = new Set<ToastListener>();
  private timers = new Map<number, { timeoutId: number; remaining: number; startedAt: number }>();

  subscribe(listener: ToastListener): () => void {
    this.listeners.add(listener);
    listener(this.toasts);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snapshot = [...this.toasts];
    this.listeners.forEach((fn) => fn(snapshot));
  }

  show(text: string, tone: ToastTone = 'success', durationMs = 3600): number {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    const toast: ManagedToast = {
      id,
      text,
      tone,
      durationMs,
      createdAt: Date.now(),
      paused: false,
    };

    // Keep at most 3 simultaneous notifications for clean mobile viewport presence
    if (this.toasts.length >= 3) {
      const oldest = this.toasts[0];
      if (oldest) this.dismiss(oldest.id);
    }

    this.toasts = [...this.toasts, toast];
    this.scheduleDismiss(id, durationMs);
    this.emit();
    return id;
  }

  private scheduleDismiss(id: number, delayMs: number) {
    const existing = this.timers.get(id);
    if (existing) window.clearTimeout(existing.timeoutId);
    const timeoutId = window.setTimeout(() => {
      this.dismiss(id);
    }, delayMs);
    this.timers.set(id, { timeoutId, remaining: delayMs, startedAt: Date.now() });
  }

  pause(id: number) {
    const timer = this.timers.get(id);
    if (!timer) return;
    window.clearTimeout(timer.timeoutId);
    const elapsed = Date.now() - timer.startedAt;
    timer.remaining = Math.max(200, timer.remaining - elapsed);
    this.toasts = this.toasts.map((t) => (t.id === id ? { ...t, paused: true } : t));
    this.emit();
  }

  resume(id: number) {
    const timer = this.timers.get(id);
    if (!timer) return;
    this.toasts = this.toasts.map((t) => (t.id === id ? { ...t, paused: false } : t));
    this.scheduleDismiss(id, timer.remaining);
    this.emit();
  }

  dismiss(id: number) {
    const timer = this.timers.get(id);
    if (timer) {
      window.clearTimeout(timer.timeoutId);
      this.timers.delete(id);
    }
    if (!this.toasts.some((t) => t.id === id)) return;
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.emit();
  }

  clearAll() {
    this.timers.forEach((t) => window.clearTimeout(t.timeoutId));
    this.timers.clear();
    this.toasts = [];
    this.emit();
  }
}

export const ToastManager = new ToastManagerClass();
