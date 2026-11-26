import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import {
  SectionHeroIllustration,
  VisualBannerType,
} from './illustrations/VisualIllustrations';

interface IllustratedBannerProps {
  title: string;
  description: string;
  svgVariant: VisualBannerType;
  icon: LucideIcon;
  eyebrow?: string;
  tips?: { icon: LucideIcon; label: string }[];
  action?: ReactNode;
  compact?: boolean;
}

export function IllustratedBanner({
  title,
  description,
  svgVariant,
  icon: Icon,
  eyebrow = 'دليل القسم',
  tips,
  action,
  compact = false,
}: IllustratedBannerProps) {
  return (
    <section
      data-reveal=""
      className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch"
    >
      <div
        className={`md:col-span-7 flex flex-col justify-center gap-2 sm:gap-2.5 ${
          compact ? 'p-4 sm:p-5' : 'p-4 sm:p-6'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
          <Icon className="w-4 h-4 shrink-0" />
          <span>{eyebrow}</span>
        </div>

        <h2
          className={`${
            compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
          } font-bold text-[var(--text-primary)] leading-snug [text-wrap:balance]`}
        >
          {title}
        </h2>

        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-[1.7] sm:leading-[1.75]">
          {description}
        </p>

        {tips && tips.length > 0 && (
          <div className="hidden sm:flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
            {tips.map((tip, idx) => {
              const TipIcon = tip.icon;
              return (
                <div
                  key={idx}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]"
                >
                  <TipIcon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span>{tip.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {action && <div className="pt-1">{action}</div>}
      </div>

      <div
        className={`md:col-span-5 bg-[var(--bg-inset)] border-t md:border-t-0 md:border-r border-[var(--border-subtle)] flex items-center justify-center overflow-hidden ${
          compact
            ? 'p-3 min-h-[120px] sm:min-h-[140px]'
            : 'p-3 sm:p-4 min-h-[126px] sm:min-h-[175px] md:min-h-[195px]'
        }`}
      >
        <SectionHeroIllustration
          variant={svgVariant}
          className={
            compact
              ? 'w-full h-full max-w-[190px] sm:max-w-[220px] max-h-[125px] sm:max-h-[145px]'
              : 'w-full h-full max-w-[210px] sm:max-w-[260px] max-h-[135px] sm:max-h-[176px]'
          }
        />
      </div>
    </section>
  );
}
