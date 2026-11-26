import { ReactNode, useEffect, useRef, useState } from 'react';
import { attachSwipeToDismiss } from '../motion/InteractionHandler';
import { prefersReducedMotion } from '../motion/AnimationEngine';

interface AnimatedModalProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  maxWidthClass?: string;
  panelClassName?: string;
  children: ReactNode;
}

export function AnimatedModal({
  isOpen,
  onClose,
  ariaLabelledBy,
  maxWidthClass = 'max-w-lg',
  panelClassName = 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--modal-shadow)]',
  children,
}: AnimatedModalProps) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
      return;
    }

    if (!shouldRender) return;
    if (prefersReducedMotion()) {
      setShouldRender(false);
      setIsClosing(false);
      return;
    }

    setIsClosing(true);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
      setIsClosing(false);
    }, 170);
    return () => window.clearTimeout(timer);
  }, [isOpen, shouldRender]);

  // ESC key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Mobile swipe-down-to-dismiss gesture
  useEffect(() => {
    if (!shouldRender || !isOpen) return;
    const panel = panelRef.current;
    if (!panel) return;
    return attachSwipeToDismiss(panel, backdropRef.current, onClose);
  }, [shouldRender, isOpen, onClose]);

  if (!shouldRender) return null;

  return (
    <div
      ref={backdropRef}
      onClick={(e) => {
        if (e.target === backdropRef.current) onClose();
      }}
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--overlay-backdrop)] backdrop-blur-sm ${
        isClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
    >
      <div
        ref={panelRef}
        className={`w-full ${maxWidthClass} ${panelClassName} max-sm:!rounded-b-none max-sm:!rounded-t-3xl max-sm:border-b-0 max-sm:max-h-[90dvh] max-sm:pb-[env(safe-area-inset-bottom)] ${
          isClosing ? 'modal-panel-exit' : 'modal-panel-enter'
        }`}
      >
        {/* Mobile bottom-sheet drag handle for swipe-down dismissal */}
        <div
          data-swipe-handle="true"
          className="sm:hidden flex justify-center pt-3 pb-1.5 cursor-grab active:cursor-grabbing shrink-0 touch-none"
          aria-hidden="true"
        >
          <span className="w-12 h-1.5 rounded-full bg-[var(--text-secondary)]/25" />
        </div>
        {children}
      </div>
    </div>
  );
}
