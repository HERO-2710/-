import { useEffect, useState } from 'react';
import { attachReadingProgress } from '../motion/AnimationEngine';

export function ReadingProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    return attachReadingProgress(setProgress);
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`fixed top-0 inset-x-0 z-50 h-[2.5px] pointer-events-none transition-opacity duration-200 ${
        progress > 0.01 ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        className="h-full w-full bg-[var(--accent)] origin-right will-change-transform"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}
