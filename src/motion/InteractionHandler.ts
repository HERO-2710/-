import { prefersReducedMotion } from './AnimationEngine';

/**
 * Spawns a lightweight GPU-composited water ripple inside a clickable element.
 */
export function triggerRipple(
  target: HTMLElement,
  clientX?: number,
  clientY?: number
): void {
  if (prefersReducedMotion()) return;
  if (!target || target.hasAttribute('disabled')) return;

  const rect = target.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const computed = window.getComputedStyle(target);
  if (computed.position === 'static') {
    target.style.position = 'relative';
  }
  if (computed.overflow !== 'hidden') {
    target.style.overflow = 'hidden';
  }

  const size = Math.max(rect.width, rect.height) * 2.1;
  const x =
    typeof clientX === 'number' && clientX > 0
      ? clientX - rect.left - size / 2
      : rect.width / 2 - size / 2;
  const y =
    typeof clientY === 'number' && clientY > 0
      ? clientY - rect.top - size / 2
      : rect.height / 2 - size / 2;

  const ripple = document.createElement('span');
  ripple.className = 'ui-ripple-wave';
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;

  target.appendChild(ripple);

  window.setTimeout(() => {
    ripple.remove();
  }, 550);
}

/**
 * Installs a single delegated pointer listener for tactile water ripples on interactive controls.
 */
export function installGlobalRippleHandler(): () => void {
  if (typeof document === 'undefined') return () => {};

  const handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const origin = e.target as HTMLElement | null;
    if (!origin) return;
    const host = origin.closest<HTMLElement>('button, a[data-ripple], [data-ripple]');
    if (!host) return;
    if (host.dataset.noRipple === 'true') return;
    if ((host as HTMLButtonElement).disabled) return;
    // Skip oversized card buttons to keep ripple tactile on compact controls
    const rect = host.getBoundingClientRect();
    if (rect.height > 110 && host.dataset.ripple !== 'true') return;

    triggerRipple(host, e.clientX, e.clientY);
  };

  document.addEventListener('pointerdown', handlePointerDown, { passive: true });
  return () => {
    document.removeEventListener('pointerdown', handlePointerDown);
  };
}

/**
 * Spawns a tiny 60fps micro-confetti burst around an anchor element (e.g., "تم العلم ✅").
 */
export function spawnMicroConfetti(anchor: HTMLElement | null): void {
  if (!anchor || prefersReducedMotion() || typeof document === 'undefined') return;

  const rect = anchor.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;

  const burstLayer = document.createElement('div');
  burstLayer.setAttribute('aria-hidden', 'true');
  burstLayer.style.cssText =
    'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;';

  const colors = ['var(--accent)', 'var(--urgent)', '#10B981', '#38BDF8'];
  const particleCount = 12;

  for (let i = 0; i < particleCount; i += 1) {
    const dot = document.createElement('span');
    const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.35;
    const distance = 28 + Math.random() * 26;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance - 10;
    const size = 4 + Math.round(Math.random() * 3);
    const color = colors[i % colors.length];

    dot.style.cssText = `
      position:fixed;
      left:${originX}px;
      top:${originY}px;
      width:${size}px;
      height:${size}px;
      border-radius:${i % 2 === 0 ? '9999px' : '2px'};
      background:${color};
      will-change:transform,opacity;
    `;

    burstLayer.appendChild(dot);

    if (typeof dot.animate === 'function') {
      dot.animate(
        [
          { transform: 'translate3d(-50%, -50%, 0) scale(0.4) rotate(0deg)', opacity: 1 },
          {
            transform: `translate3d(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(
              1
            )}px), 0) scale(1) rotate(${Math.round(Math.random() * 180)}deg)`,
            opacity: 0,
          },
        ],
        {
          duration: 520 + Math.round(Math.random() * 140),
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          fill: 'forwards',
        }
      );
    }
  }

  document.body.appendChild(burstLayer);
  window.setTimeout(() => {
    burstLayer.remove();
  }, 720);
}

export interface SwipeDismissOptions {
  thresholdPx?: number;
  scrollableSelector?: string;
}

/**
 * Enables smooth mobile swipe-down-to-dismiss gesture on modals and bottom sheets.
 */
export function attachSwipeToDismiss(
  panel: HTMLElement,
  backdrop: HTMLElement | null,
  onDismiss: () => void,
  options: SwipeDismissOptions = {}
): () => void {
  const threshold = options.thresholdPx ?? 90;
  let startY = 0;
  let startTime = 0;
  let currentDy = 0;
  let dragging = false;

  const canStartDrag = (target: EventTarget | null): boolean => {
    const el = target as HTMLElement | null;
    if (!el) return false;
    // Always allow dragging from the explicit drag handle
    if (el.closest('[data-swipe-handle]')) return true;
    // Otherwise allow when panel (and any scrollable child) is scrolled to top
    const scrollHost = el.closest<HTMLElement>('.overflow-y-auto') ?? panel;
    return scrollHost.scrollTop <= 2;
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    if (!canStartDrag(e.target)) return;
    startY = e.touches[0].clientY;
    startTime = performance.now();
    currentDy = 0;
    dragging = true;
    panel.style.transition = 'none';
    if (backdrop) backdrop.style.transition = 'none';
  };

  const onTouchMove = (e: TouchEvent) => {
    if (!dragging || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0) {
      currentDy = 0;
      panel.style.transform = '';
      if (backdrop) backdrop.style.opacity = '';
      return;
    }
    currentDy = dy;
    panel.style.transform = `translate3d(0, ${dy}px, 0)`;
    if (backdrop) {
      const fade = Math.max(0.2, 1 - dy / 340);
      backdrop.style.opacity = String(fade);
    }
  };

  const onTouchEnd = () => {
    if (!dragging) return;
    dragging = false;
    const elapsed = Math.max(1, performance.now() - startTime);
    const velocity = currentDy / elapsed;

    panel.style.transition = 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)';
    if (backdrop) backdrop.style.transition = 'opacity 220ms ease';

    if (currentDy > threshold || (currentDy > 40 && velocity > 0.45)) {
      panel.style.transform = 'translate3d(0, 120px, 0)';
      if (backdrop) backdrop.style.opacity = '0';
      window.setTimeout(() => {
        onDismiss();
      }, 160);
    } else {
      panel.style.transform = 'translate3d(0, 0, 0)';
      if (backdrop) backdrop.style.opacity = '1';
      window.setTimeout(() => {
        panel.style.transform = '';
        panel.style.transition = '';
        if (backdrop) {
          backdrop.style.opacity = '';
          backdrop.style.transition = '';
        }
      }, 230);
    }
  };

  panel.addEventListener('touchstart', onTouchStart, { passive: true });
  panel.addEventListener('touchmove', onTouchMove, { passive: true });
  panel.addEventListener('touchend', onTouchEnd, { passive: true });
  panel.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
    panel.removeEventListener('touchstart', onTouchStart);
    panel.removeEventListener('touchmove', onTouchMove);
    panel.removeEventListener('touchend', onTouchEnd);
    panel.removeEventListener('touchcancel', onTouchEnd);
  };
}
