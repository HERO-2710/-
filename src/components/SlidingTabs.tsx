import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface SlidingTabItem<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
}

interface SlidingTabsProps<T extends string> {
  items: SlidingTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  surfaceClassName?: string;
  className?: string;
}

export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  surfaceClassName = 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)]',
  className = '',
}: SlidingTabsProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const activeEl = tabRefs.current[value];
    const trackEl = trackRef.current;
    if (!activeEl || !trackEl) return;
    setPill({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: activeEl.offsetWidth > 0,
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();
  }, [measure, items]);

  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl) return;

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => measure());
      ro.observe(trackEl);
    }

    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(() => measure());
    }

    window.addEventListener('resize', measure, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  return (
    <div
      className={`p-1 rounded-xl overflow-x-auto ${surfaceClassName} ${className}`}
    >
      <div
        ref={trackRef}
        role="tablist"
        aria-label={ariaLabel}
        className="relative flex items-center gap-1 min-w-max"
      >
        {/* Sliding GPU Pill Indicator */}
        <span
          aria-hidden="true"
          style={{
            width: `${pill.width}px`,
            transform: `translate3d(${pill.left}px, 0, 0)`,
          }}
          className={`pointer-events-none absolute inset-y-0 left-0 rounded-lg bg-[var(--accent)] transition-[transform,width,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            pill.ready ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {items.map((item) => {
          const active = value === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[item.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={`relative z-10 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg transition-colors duration-200 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                active
                  ? 'text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
