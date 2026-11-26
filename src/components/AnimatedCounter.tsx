import { useEffect, useRef, useState } from 'react';
import { animateCountUp } from '../motion/AnimationEngine';

interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  resetKey?: string | number | null;
  padZero?: boolean;
  className?: string;
}

export function AnimatedCounter({
  value,
  durationMs = 560,
  resetKey,
  padZero = false,
  className = '',
}: AnimatedCounterProps) {
  const [display, setDisplay] = useState<number>(0);
  const prevValueRef = useRef<number>(0);
  const prevResetKeyRef = useRef<string | number | null | undefined>(resetKey);

  useEffect(() => {
    const startFrom =
      prevResetKeyRef.current !== resetKey ? 0 : prevValueRef.current;
    prevResetKeyRef.current = resetKey;
    prevValueRef.current = value;

    const cancel = animateCountUp(startFrom, value, durationMs, (val) => {
      setDisplay(val);
    });
    return cancel;
  }, [value, durationMs, resetKey]);

  const formatted = padZero ? String(display).padStart(2, '0') : String(display);

  return <span className={`tabular-nums ${className}`}>{formatted}</span>;
}
