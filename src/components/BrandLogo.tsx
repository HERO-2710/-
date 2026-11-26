import { useId } from 'react';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  framed?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-6 h-6',
  sm: 'w-7 h-7 sm:w-8 sm:h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
  xl: 'w-14 h-14',
};

/**
 * Official geometric brand mark for "منصة الدفعة" (Graduation Cap + Room/Daa Arch + Open Book).
 * Automatically adapts colors between Warm Paper Light Mode (#0F766E) and Dark Mode (#06B6D4).
 */
export function BrandLogo({
  size = 'sm',
  framed = false,
  className = '',
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const gradPrimary = `brand-grad-primary-${uid}`;
  const gradSecondary = `brand-grad-secondary-${uid}`;

  const svgMark = (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${SIZE_CLASSES[size]} shrink-0 transition-transform duration-200 ${className}`}
      aria-hidden="true"
    >
      <defs>
        {/* Main sweeping "د" arch + cap gradient (switches cleanly via CSS variables) */}
        <linearGradient id={gradPrimary} x1="20" y1="14" x2="104" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-grad-start, #14B8A6)" />
          <stop offset="52%" stopColor="var(--brand-grad-mid, #0F766E)" />
          <stop offset="100%" stopColor="var(--brand-grad-end, #115E59)" />
        </linearGradient>

        {/* Secondary accent for inner book pages & cap highlight */}
        <linearGradient id={gradSecondary} x1="18" y1="54" x2="88" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-grad-start, #14B8A6)" />
          <stop offset="100%" stopColor="var(--brand-grad-mid, #0F766E)" />
        </linearGradient>
      </defs>

      {/* 1. Graduation Mortarboard Cap Diamond */}
      <path
        d="M60 11L94 23.5L60 36L26 23.5L60 11Z"
        fill={`url(#${gradPrimary})`}
      />

      {/* Cap Hanging Tassel (Right Side) */}
      <path
        d="M86.5 26.5V41.5"
        stroke={`url(#${gradPrimary})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M86.5 41.2L83.4 48.2C83.1 48.9 83.6 49.7 84.4 49.7H88.6C89.4 49.7 89.9 48.9 89.6 48.2L86.5 41.2Z"
        fill={`url(#${gradPrimary})`}
      />

      {/* Curved Cap Crown Band */}
      <path
        d="M41 34.5C47.5 39 72.5 39 79 34.5V42.2C71.5 46.8 48.5 46.8 41 42.2V34.5Z"
        fill={`url(#${gradPrimary})`}
      />

      {/* 2. Sweeping Arabic "د" / Cohort Room Frame */}
      <path
        d="M42.5 49.5H68.5C87 49.5 98.5 60.8 98.5 78.2C98.5 95.8 86.2 106.5 66.5 106.5H27.5C24.5 106.5 22.5 104.3 22.5 101.4C22.5 98.5 24.5 96.4 27.5 96.4H65.5C78.8 96.4 86.2 89.4 86.2 78.1C86.2 66.8 78.8 59.8 66.5 59.8H42.5C39.6 59.8 37.5 57.6 37.5 54.6C37.5 51.7 39.6 49.5 42.5 49.5Z"
        fill={`url(#${gradPrimary})`}
      />

      {/* 3. Open Layered Study Book inside Left Opening */}
      {/* Outer left book cover */}
      <path
        d="M21 63.5C21 61.6 22.8 60.4 24.6 61.1C34.2 64.9 42.2 71.2 47.4 79.4C48.3 80.8 47.4 82.6 45.8 82.8C36.6 83.8 28.4 86.5 22.3 90.2C21.4 90.7 20.5 90.1 20.5 89.1V63.5H21Z"
        fill="none"
        stroke={`url(#${gradSecondary})`}
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      {/* Crisp inner left & right open book wings */}
      <path
        d="M26.5 69.5C34.8 72.5 42.2 78.2 48.2 86.8C54.6 80.5 62.6 76.2 72.2 74.2"
        stroke={`url(#${gradSecondary})`}
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M25.5 87.8C33.8 84.4 41.6 84.6 48.2 87.8C55.2 84.4 63.4 83.2 72.8 84.2"
        stroke={`url(#${gradPrimary})`}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  if (!framed) {
    return svgMark;
  }

  return (
    <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-2 flex items-center justify-center shrink-0 shadow-[var(--card-shadow)]">
      {svgMark}
    </div>
  );
}
