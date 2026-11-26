import { Award, Sparkles } from 'lucide-react';
import { ContributorHonor } from '../types/hub';
import { CONTRIBUTOR_BADGE_META, formatRelativeTime } from '../services/dataService';
import { AnimatedCounter } from './AnimatedCounter';
import {
  EmptyStateIllustration,
  SectionHeroIllustration,
} from './illustrations/VisualIllustrations';

interface ContributorBadgePillProps {
  contributor: ContributorHonor;
  compact?: boolean;
}

export function ContributorBadgePill({ contributor, compact = false }: ContributorBadgePillProps) {
  const meta = CONTRIBUTOR_BADGE_META[contributor.badgeType];
  return (
    <span
      title={`${meta.label} — ${contributor.reason}`}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[11px] font-semibold text-[var(--accent)] whitespace-nowrap shrink-0"
    >
      <span aria-hidden="true">{meta.emoji}</span>
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

interface ContributorsHonorBoardProps {
  contributors: ContributorHonor[];
}

export function ContributorsHonorBoard({ contributors }: ContributorsHonorBoardProps) {
  return (
    <section
      data-reveal=""
      aria-label="لوحة شرف الشعبة والمساهمين"
      className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl overflow-hidden"
    >
      {/* Visual Section Header with Trophy & Stars SVG Illustration */}
      <div className="grid grid-cols-1 md:grid-cols-12 items-stretch border-b border-[var(--border-subtle)]">
        <div className="md:col-span-7 p-4 sm:p-5 flex flex-col justify-center gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--urgent)]">
              <Award className="w-4 h-4 shrink-0" />
              <span>تقدير وتعاون الطلبة</span>
            </div>
            {contributors.length > 0 && (
              <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                <AnimatedCounter
                  value={contributors.length}
                  className="font-bold text-[var(--accent)]"
                />{' '}
                {contributors.length === 1 ? 'مساهم مكرّم' : 'مساهمين مكرّمين'}
              </span>
            )}
          </div>

          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            <span>لوحة شرف الشعبة والمساهمين</span>
            <Sparkles className="w-4 h-4 text-[var(--urgent)] shrink-0" />
          </h2>

          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-[1.7]">
            تكريم الطلبة المبادرين في إعداد الملخصات، تنبيه الزملاء للمواعيد، ودعم الدفعة؛ وتظهر شاراتهم تلقائياً بجانب مساهماتهم.
          </p>
        </div>

        <div className="md:col-span-5 bg-[var(--bg-inset)] border-t md:border-t-0 md:border-r border-[var(--border-subtle)] p-3 flex items-center justify-center min-h-[135px]">
          <SectionHeroIllustration
            variant="honors"
            className="w-full h-full max-w-[220px] max-h-[140px]"
          />
        </div>
      </div>

      {/* Contributors Grid or Empty State */}
      <div className="p-4 sm:p-5">
        {contributors.length === 0 ? (
          <EmptyStateIllustration
            variant="honors"
            title="لوحة الشرف بانتظار أوائل المساهمين"
            description="يمكن لممثل الغرفة تكريم الطلبة المتعاونين ومنحهم شارات التميز لتظهر هنا وبجانب ملخصاتهم."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {contributors.map((item) => {
              const meta = CONTRIBUTOR_BADGE_META[item.badgeType];
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] p-3.5 flex flex-col justify-between gap-2 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {item.studentName}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] tabular-nums mt-0.5">
                        {formatRelativeTime(item.awardedAt)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--accent-border)] text-[11px] font-semibold text-[var(--accent)] whitespace-nowrap shrink-0">
                      <span aria-hidden="true">{meta.emoji}</span>
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {item.reason}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
