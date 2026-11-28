import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
} from 'lucide-react';
import { ExamEntry } from '../types/hub';
import {
  downloadSingleExamIcs,
  formatArabicDate,
  formatTime12Ar,
  getDaysRemaining,
} from '../services/dataService';

export type ExamProximityFilter = 'all' | 'near' | 'far';
export type ExamProximityState = 'near' | 'far' | 'past';

interface ExamCalendarViewProps {
  exams: ExamEntry[];
  cohortTitle?: string;
  onNotify?: (text: string, tone?: 'success' | 'error') => void;
}

const WEEKDAY_HEADERS: { short: string; full: string }[] = [
  { short: 'أحد', full: 'الأحد' },
  { short: 'إثن', full: 'الإثنين' },
  { short: 'ثلا', full: 'الثلاثاء' },
  { short: 'أرب', full: 'الأربعاء' },
  { short: 'خمي', full: 'الخميس' },
  { short: 'جمع', full: 'الجمعة' },
  { short: 'سبت', full: 'السبت' },
];

const NEAR_EXAM_DAYS_THRESHOLD = 7;

export function classifyExamProximity(dateStr: string): {
  state: ExamProximityState;
  days: number;
  label: string;
} {
  const days = getDaysRemaining(dateStr);
  if (days < 0) {
    return { state: 'past', days, label: 'منتهٍ' };
  }
  if (days <= NEAR_EXAM_DAYS_THRESHOLD) {
    const detail =
      days === 0 ? 'اليوم' : days === 1 ? 'غداً' : `بعد ${days} أيام`;
    return { state: 'near', days, label: `قريب · ${detail}` };
  }
  return { state: 'far', days, label: `بعيد · بعد ${days} يوماً` };
}

function toIsoDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function parseIsoMonth(dateStr: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  if (Number.isNaN(year) || Number.isNaN(month) || month < 0 || month > 11) return null;
  return { year, month };
}

export function ExamCalendarView({
  exams,
  cohortTitle,
  onNotify,
}: ExamCalendarViewProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(
    () => toIsoDateKey(today.getFullYear(), today.getMonth(), today.getDate()),
    [today]
  );

  const sortedExams = useMemo(
    () =>
      [...exams].sort(
        (a, b) => new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime()
      ),
    [exams]
  );

  // Pick nearest upcoming exam (or latest exam) to orient the initial month sensibly
  const defaultFocusExam = useMemo(() => {
    const upcoming = sortedExams.find((ex) => getDaysRemaining(ex.date) >= 0);
    return upcoming ?? sortedExams[0] ?? null;
  }, [sortedExams]);

  const initialCursor = useMemo(() => {
    const currentMonthHasExam = sortedExams.some((ex) => {
      const parsed = parseIsoMonth(ex.date);
      return parsed && parsed.year === today.getFullYear() && parsed.month === today.getMonth();
    });
    if (!currentMonthHasExam && defaultFocusExam) {
      const parsed = parseIsoMonth(defaultFocusExam.date);
      if (parsed) return parsed;
    }
    return { year: today.getFullYear(), month: today.getMonth() };
  }, [sortedExams, defaultFocusExam, today]);

  const [cursor, setCursor] = useState<{ year: number; month: number }>(initialCursor);
  const [proximityFilter, setProximityFilter] = useState<ExamProximityFilter>('all');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(
    () => defaultFocusExam?.date ?? todayKey
  );

  const filteredExams = useMemo(() => {
    return sortedExams.filter((ex) => {
      if (proximityFilter === 'all') return true;
      const { state } = classifyExamProximity(ex.date);
      return state === proximityFilter;
    });
  }, [sortedExams, proximityFilter]);

  const examsByDate = useMemo(() => {
    const map = new Map<string, ExamEntry[]>();
    for (const ex of filteredExams) {
      const list = map.get(ex.date) ?? [];
      list.push(ex);
      map.set(ex.date, list);
    }
    return map;
  }, [filteredExams]);

  const proximityCounts = useMemo(() => {
    let near = 0;
    let far = 0;
    for (const ex of sortedExams) {
      const { state } = classifyExamProximity(ex.date);
      if (state === 'near') near += 1;
      else if (state === 'far') far += 1;
    }
    return { all: sortedExams.length, near, far };
  }, [sortedExams]);

  const monthTitle = useMemo(() => {
    const refDate = new Date(cursor.year, cursor.month, 1);
    return new Intl.DateTimeFormat('ar-IQ', {
      month: 'long',
      year: 'numeric',
    }).format(refDate);
  }, [cursor.year, cursor.month]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(cursor.year, cursor.month, 1);
    const startOffset = firstDayOfMonth.getDay(); // 0 = Sunday matches WEEKDAY_HEADERS[0]
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const cells: {
      key: string;
      dayNumber: number | null;
      dateKey: string | null;
      exams: ExamEntry[];
    }[] = [];

    for (let i = 0; i < startOffset; i += 1) {
      cells.push({
        key: `empty-start-${i}`,
        dayNumber: null,
        dateKey: null,
        exams: [],
      });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = toIsoDateKey(cursor.year, cursor.month, day);
      cells.push({
        key: dateKey,
        dayNumber: day,
        dateKey,
        exams: examsByDate.get(dateKey) ?? [],
      });
    }

    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const trailing = 7 - remainder;
      for (let i = 0; i < trailing; i += 1) {
        cells.push({
          key: `empty-end-${i}`,
          dayNumber: null,
          dateKey: null,
          exams: [],
        });
      }
    }

    return cells;
  }, [cursor.year, cursor.month, examsByDate]);

  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-`;
  const monthExams = useMemo(
    () => filteredExams.filter((ex) => ex.date.startsWith(monthPrefix)),
    [filteredExams, monthPrefix]
  );

  const selectedDayExams = useMemo(
    () => examsByDate.get(selectedDateKey) ?? [],
    [examsByDate, selectedDateKey]
  );

  function goToPrevMonth() {
    setCursor((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  }

  function goToNextMonth() {
    setCursor((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  }

  function goToToday() {
    setCursor({ year: today.getFullYear(), month: today.getMonth() });
    setSelectedDateKey(todayKey);
  }

  function focusExamDate(exam: ExamEntry) {
    const parsed = parseIsoMonth(exam.date);
    if (parsed) {
      setCursor(parsed);
    }
    setSelectedDateKey(exam.date);
  }

  const isViewingCurrentMonth =
    cursor.year === today.getFullYear() && cursor.month === today.getMonth();

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl overflow-hidden">
      {/* Calendar Header & Month Navigation */}
      <div className="p-4 sm:p-5 space-y-4 border-b border-[var(--border-subtle)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {monthTitle}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
              {monthExams.length === 0
                ? 'لا توجد مواعيد مسجلة في هذا الشهر'
                : `${monthExams.length} ${monthExams.length === 1 ? 'موعد مسجل' : 'مواعيد مسجلة'} في هذا الشهر`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={goToPrevMonth}
              aria-label="الشهر السابق"
              title="الشهر السابق"
              className="btn-tactile min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={goToToday}
              disabled={isViewingCurrentMonth && selectedDateKey === todayKey}
              className="btn-tactile px-3.5 min-h-[40px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] disabled:opacity-50 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
            >
              اليوم
            </button>

            <button
              type="button"
              onClick={goToNextMonth}
              aria-label="الشهر التالي"
              title="الشهر التالي"
              className="btn-tactile min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Proximity Filter Controls & Dual-Coded Legend */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div
            role="group"
            aria-label="تصفية الامتحانات حسب القرب الزمني"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] self-start overflow-x-auto max-w-full"
          >
            <button
              type="button"
              onClick={() => setProximityFilter('all')}
              className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                proximityFilter === 'all'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-subtle)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              الكل ({proximityCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setProximityFilter('near')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                proximityFilter === 'near'
                  ? 'bg-[var(--urgent-soft)] text-[var(--urgent)] border border-[var(--urgent-border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>القريبة · ≤ 7 أيام ({proximityCounts.near})</span>
            </button>
            <button
              type="button"
              onClick={() => setProximityFilter('far')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                proximityFilter === 'far'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>البعيدة · &gt; 7 أيام ({proximityCounts.far})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 text-[var(--urgent)] font-medium">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>قريب (≤ 7 أيام)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--accent)] font-medium">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>بعيد (&gt; 7 أيام)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>منتهٍ</span>
            </span>
          </div>
        </div>
      </div>

      {/* 7-Column Interactive Monthly Grid */}
      <div className="p-3 sm:p-5">
        <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2 text-center">
          {WEEKDAY_HEADERS.map((day) => (
            <div
              key={day.full}
              className="py-1.5 text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)]"
            >
              <span className="sm:hidden">{day.short}</span>
              <span className="hidden sm:inline">{day.full}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {calendarCells.map((cell) => {
            if (!cell.dayNumber || !cell.dateKey) {
              return (
                <div
                  key={cell.key}
                  aria-hidden="true"
                  className="min-h-[54px] sm:min-h-[84px] rounded-xl bg-[var(--bg-inset)]/45"
                />
              );
            }

            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDateKey;
            const hasExams = cell.exams.length > 0;

            const proximities = cell.exams.map((ex) => classifyExamProximity(ex.date).state);
            const hasNear = proximities.includes('near');
            const hasFar = proximities.includes('far');
            const primaryState: ExamProximityState | null = hasNear
              ? 'near'
              : hasFar
              ? 'far'
              : hasExams
              ? 'past'
              : null;

            const cellToneClass = isSelected
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/25'
              : primaryState === 'near'
              ? 'border-[var(--urgent-border)] bg-[var(--urgent-soft)] hover:border-[var(--urgent)]'
              : primaryState === 'far'
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/55 hover:border-[var(--accent)]'
              : hasExams
              ? 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--text-secondary)]/40'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]';

            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setSelectedDateKey(cell.dateKey!)}
                aria-label={`${formatArabicDate(cell.dateKey)}${
                  hasExams ? ` — ${cell.exams.length} مواعيد` : ''
                }`}
                aria-pressed={isSelected}
                className={`min-h-[54px] sm:min-h-[84px] rounded-xl border p-1.5 sm:p-2 flex flex-col justify-between text-right transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${cellToneClass}`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={`text-xs sm:text-sm font-mono tabular-nums leading-none ${
                      isToday
                        ? 'inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                        : isSelected
                        ? 'font-bold text-[var(--accent)]'
                        : 'font-semibold text-[var(--text-primary)]'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {primaryState === 'near' && (
                    <AlertTriangle
                      className="w-3.5 h-3.5 text-[var(--urgent)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {primaryState === 'far' && (
                    <Clock
                      className="w-3.5 h-3.5 text-[var(--accent)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {primaryState === 'past' && (
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </div>

                {hasExams && (
                  <div className="mt-1 space-y-0.5 w-full overflow-hidden">
                    <p
                      className={`hidden sm:block text-[11px] font-semibold truncate ${
                        primaryState === 'near'
                          ? 'text-[var(--urgent)]'
                          : primaryState === 'far'
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {cell.exams[0].subjectName}
                    </p>
                    <p className="text-[10px] font-medium text-[var(--text-secondary)] tabular-nums truncate">
                      {cell.exams.length === 1
                        ? primaryState === 'near'
                          ? 'قريب'
                          : primaryState === 'far'
                          ? 'بعيد'
                          : 'منتهٍ'
                        : `${cell.exams.length} مواعيد`}
                    </p>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Details & Upcoming Month List */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-inset)]/55 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--text-primary)]">
            <Calendar className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span className="tabular-nums">تفاصيل يوم {formatArabicDate(selectedDateKey)}</span>
          </div>
          {selectedDayExams.length > 0 && (
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              {selectedDayExams.length}{' '}
              {selectedDayExams.length === 1 ? 'موعد' : 'مواعيد'}
            </span>
          )}
        </div>

        {selectedDayExams.length === 0 ? (
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            لا توجد امتحانات أو مواعيد تسليم في هذا اليوم. اختر يوماً مميزاً من التقويم أعلاه أو اختر من مواعيد الشهر أدناه.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {selectedDayExams.map((exam) => {
              const prox = classifyExamProximity(exam.date);
              return (
                <div
                  key={exam.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          prox.state === 'near'
                            ? 'text-[var(--urgent)]'
                            : prox.state === 'far'
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {prox.state === 'near' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ) : prox.state === 'far' ? (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{prox.label}</span>
                      </span>
                      <span aria-hidden="true" className="text-[var(--text-secondary)]">·</span>
                      <span className="text-[var(--text-secondary)]">
                        {exam.subjectName} · {exam.kind === 'exam' ? 'امتحان' : 'موعد تسليم'}
                      </span>
                    </div>

                    <h4 className="text-[15px] font-bold text-[var(--text-primary)] leading-snug">
                      {exam.title}
                    </h4>

                    {exam.notes && (
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                        {exam.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span>{formatTime12Ar(exam.time)}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span>{exam.hall}</span>
                      </span>
                      {exam.createdByName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            بواسطة: {exam.createdByName} —{' '}
                            {exam.createdByRole === 'department_head' ? 'رئيس القسم' : 'ممثل الشعبة'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      downloadSingleExamIcs(exam, cohortTitle);
                      onNotify?.('تم تنزيل الحدث (.ics) لإضافته إلى تقويم هاتفك.');
                    }}
                    className="btn-tactile inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>إضافة للتقويم</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Quick Jump List of All Matching Exams Across Months */}
        {filteredExams.length > 0 && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              جميع المواعيد ({filteredExams.length}) — اضغط للانتقال إلى يوم الامتحان في التقويم:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredExams.map((exam) => {
                const prox = classifyExamProximity(exam.date);
                const active = selectedDateKey === exam.date;
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => focusExamDate(exam)}
                    className={`text-right rounded-xl border px-3 py-2.5 min-h-[44px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] border-[var(--accent)]'
                        : 'bg-[var(--bg-surface)]/80 border-[var(--border-subtle)] hover:border-[var(--accent-border)]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {exam.subjectName} — {exam.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
                        {formatArabicDate(exam.date)} · {formatTime12Ar(exam.time)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        prox.state === 'near'
                          ? 'text-[var(--urgent)]'
                          : prox.state === 'far'
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {prox.state === 'near' ? (
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                      ) : prox.state === 'far' ? (
                        <Clock className="w-3 h-3 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      )}
                      <span>
                        {prox.state === 'near'
                          ? 'قريب'
                          : prox.state === 'far'
                          ? 'بعيد'
                          : 'منتهٍ'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
