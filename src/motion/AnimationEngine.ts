export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Animates a numeric value smoothly at 60fps using requestAnimationFrame.
 */
export function animateCountUp(
  from: number,
  to: number,
  durationMs: number,
  onFrame: (value: number) => void,
  onComplete?: () => void
): () => void {
  if (prefersReducedMotion() || from === to || durationMs <= 0) {
    onFrame(to);
    onComplete?.();
    return () => {};
  }

  let rafId = 0;
  const startTime = performance.now();

  const step = (now: number) => {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / durationMs);
    // Ease-out cubic
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(from + (to - from) * eased);
    onFrame(current);

    if (progress < 1) {
      rafId = window.requestAnimationFrame(step);
    } else {
      onFrame(to);
      onComplete?.();
    }
  };

  rafId = window.requestAnimationFrame(step);
  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

/**
 * Observes elements marked with [data-reveal] and reveals them with staggered GPU fade-up.
 * Elements already above or inside the initial viewport reveal promptly with subtle stagger.
 */
export function observeScrollReveals(
  container: HTMLElement | Document = document,
  selector = '[data-reveal]'
): () => void {
  const elements = Array.from(container.querySelectorAll<HTMLElement>(selector));
  if (elements.length === 0) return () => {};

  const reduced = prefersReducedMotion();
  if (reduced || typeof IntersectionObserver === 'undefined') {
    elements.forEach((el) => {
      el.dataset.revealed = 'true';
    });
    return () => {};
  }

  let batchIndex = 0;
  let batchResetTimer = 0;

  const revealElement = (el: HTMLElement, delayMs: number) => {
    if (el.dataset.revealed === 'true') return;
    el.style.setProperty('--reveal-delay', `${delayMs}ms`);
    // Wait a single frame so initial opacity/transform state commits before transitioning
    window.requestAnimationFrame(() => {
      el.dataset.revealed = 'true';
    });
  };

  const observer = new IntersectionObserver(
    (entries) => {
      let revealedInBatch = 0;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        const delay = Math.min((batchIndex + revealedInBatch) * 45, 220);
        revealedInBatch += 1;
        revealElement(el, delay);
        observer.unobserve(el);
      });

      if (revealedInBatch > 0) {
        batchIndex += revealedInBatch;
        window.clearTimeout(batchResetTimer);
        batchResetTimer = window.setTimeout(() => {
          batchIndex = 0;
        }, 180);
      }
    },
    {
      threshold: 0.06,
      rootMargin: '0px 0px -24px 0px',
    }
  );

  const viewportHeight = window.innerHeight || 800;
  let initialFoldIdx = 0;

  elements.forEach((el) => {
    if (el.dataset.revealed === 'true') return;
    const rect = el.getBoundingClientRect();
    if (rect.top < viewportHeight * 0.95) {
      const delay = Math.min(initialFoldIdx * 40, 200);
      initialFoldIdx += 1;
      revealElement(el, delay);
    } else {
      observer.observe(el);
    }
  });

  return () => {
    window.clearTimeout(batchResetTimer);
    observer.disconnect();
  };
}

/**
 * Tracks page scroll progress at 60fps via rAF and updates a GPU transform (scaleX).
 */
export function attachReadingProgress(
  onProgress: (ratio: number) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let ticking = false;

  const compute = () => {
    ticking = false;
    const doc = document.documentElement;
    const scrollTop = window.scrollY || doc.scrollTop || 0;
    const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
    if (maxScroll <= 12) {
      onProgress(0);
      return;
    }
    const ratio = Math.min(1, Math.max(0, scrollTop / maxScroll));
    onProgress(ratio);
  };

  const handleScroll = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(compute);
  };

  compute();
  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('resize', handleScroll, { passive: true });

  return () => {
    window.removeEventListener('scroll', handleScroll);
    window.removeEventListener('resize', handleScroll);
  };
}
