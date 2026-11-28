import { useMemo, useState } from 'react';
import {
  Users,
  Search,
  Star,
  Trash2,
  RefreshCw,
  ArrowUpDown,
  UserCheck,
} from 'lucide-react';
import { RoomMember } from '../types/hub';
import { formatArabicDate, formatRelativeTime } from '../services/dataService';
import { EmptyStateIllustration } from './illustrations/VisualIllustrations';

interface CohortRosterViewProps {
  members: RoomMember[];
  totalCount: number;
  loading?: boolean;
  canManage: boolean;
  onRemoveMember: (memberId: string) => Promise<void> | void;
  onRefresh?: () => void;
}

type SortMode = 'rep_first' | 'alphabetical' | 'newest';

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: 'rep_first', label: 'ممثل الشعبة أولاً' },
  { id: 'alphabetical', label: 'أبجدياً (أ - ي)' },
  { id: 'newest', label: 'الأحدث انضماماً' },
];

export function CohortRosterView({
  members,
  totalCount,
  loading = false,
  canManage,
  onRemoveMember,
  onRefresh,
}: CohortRosterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('rep_first');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const effectiveTotal = Math.max(totalCount, members.length);
  const repCount = useMemo(
    () => members.filter((m) => m.role === 'representative').length,
    [members]
  );

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = q
      ? members.filter((m) => m.fullName.toLowerCase().includes(q))
      : [...members];

    return pool.sort((a, b) => {
      if (sortMode === 'rep_first') {
        if (a.role !== b.role) {
          return a.role === 'representative' ? -1 : 1;
        }
        return a.fullName.localeCompare(b.fullName, 'ar');
      }
      if (sortMode === 'alphabetical') {
        return a.fullName.localeCompare(b.fullName, 'ar');
      }
      return new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime();
    });
  }, [members, searchQuery, sortMode]);

  async function handleConfirmDelete(memberId: string) {
    setDeletingId(memberId);
    try {
      await onRemoveMember(memberId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Prominent Cohort Counter Header */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                كشف أسماء طلبة الشعبة
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                سجل موثّق بالاسم الثلاثي لجميع الطلبة المنضمين للغرفة، مع تمييز ممثل الشعبة بوضوح.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)]">
              <UserCheck className="w-4 h-4 shrink-0" />
              <span className="text-xs sm:text-sm font-bold tabular-nums">
                إجمالي عدد الطلبة: {effectiveTotal} طالب
              </span>
            </div>

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                title="تحديث كشف الطلبة"
                aria-label="تحديث كشف الطلبة"
                className="btn-tactile min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-secondary)] hover:text-[var(--accent)] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Search & Sort Controls */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم الثلاثي للطالب..."
              className="w-full h-10 pr-10 pl-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
            <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 ml-1" />
            {SORT_OPTIONS.map((opt) => {
              const active = sortMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortMode(opt.id)}
                  className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                      : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)] tabular-nums">
          <span>عدد المعروضين: {filteredAndSorted.length}</span>
          {repCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                <span>ممثل الشعبة موثّق ضمن الإجمالي</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Roster List */}
      {loading && members.length === 0 ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-3 animate-pulse">
          <div className="h-12 rounded-xl bg-[var(--bg-inset)]" />
          <div className="h-12 rounded-xl bg-[var(--bg-inset)]" />
          <div className="h-12 rounded-xl bg-[var(--bg-inset)]" />
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <EmptyStateIllustration
          variant="rooms"
          title={searchQuery.trim() ? 'لا توجد أسماء مطابقة للبحث' : 'لم يُسجّل طلبة في الكشف بعد'}
          description={
            searchQuery.trim()
              ? 'جرب كتابة جزء آخر من الاسم الثلاثي أو امسح مربع البحث.'
              : 'عند دخول أي طالب برمز الشعبة وكتابة اسمه الثلاثي، سيظهر اسمه هنا تلقائياً دون تكرار.'
          }
        />
      ) : (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
          {filteredAndSorted.map((member, index) => {
            const isRep = member.role === 'representative';
            const isConfirming = confirmDeleteId === member.id;
            const isDeleting = deletingId === member.id;

            return (
              <div
                key={member.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isRep
                    ? 'bg-amber-500/[0.06] dark:bg-amber-400/[0.07]'
                    : 'hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold tabular-nums shrink-0 border ${
                      isRep
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400'
                        : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {isRep ? (
                      <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                    ) : (
                      index + 1
                    )}
                  </span>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-[15px] font-bold text-[var(--text-primary)]">
                        {member.fullName}
                      </span>
                      {isRep && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                          <span aria-hidden="true">⭐</span>
                          <span>ممثل الشعبة</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                      <span>تاريخ الانضمام: {formatArabicDate(member.joinedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>آخر ظهور: {formatRelativeTime(member.lastSeenAt)}</span>
                    </div>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleConfirmDelete(member.id)}
                          className="px-3 py-2 min-h-[38px] rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                        >
                          {isDeleting ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-2 min-h-[38px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(member.id)}
                        title="إزالة السجل من الكشف"
                        aria-label={`إزالة ${member.fullName} من الكشف`}
                        className="min-h-[40px] min-w-[40px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--danger-border)] text-xs text-[var(--text-secondary)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">إزالة</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
