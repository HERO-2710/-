import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Timer,
  BookOpen,
  FlaskConical,
  User,
  CalendarClock,
  Download,
  CalendarPlus,
  CalendarDays,
  LayoutGrid,
} from 'lucide-react';
import { ExamEntry, ScheduleEntry, WeekDay } from '../types/hub';
import {
  downloadSingleExamIcs,
  downloadWeeklyScheduleIcs,
  formatArabicDate,
  formatRelativeTime,
  formatTime12Ar,
} from '../services/dataService';
import { IllustratedBanner } from './IllustratedBanner';
import { SlidingTabs } from './SlidingTabs';
import { EmptyStateIllustration } from './illustrations/VisualIllustrations';
import { ExamCalendarView, classifyExamProximity } from './ExamCalendarView';
import { observeScrollReveals } from '../motion/AnimationEngine';

interface ScheduleViewProps {
  schedule: ScheduleEntry[];
  exams: ExamEntry[];
  cohortTitle?: string;
  scheduleUpdatedAt?: string;
  onNotify?: (text: string, tone?: 'success' | 'error') => void;
}

const WEEK_DAYS: { id: WeekDay; label: string; jsDay: number }[] = [
  { id: 'sunday', label: 'الأحد', jsDay: 0 },
  { id: 'monday', label: 'الإثنين', jsDay: 1 },
  { id: 'tuesday', label: 'الثلاثاء', jsDay: 2 },
  { id: 'wednesday', label: 'الأربعاء', jsDay: 3 },
  { id: 'thursday', label: 'الخميس', jsDay: 4 },
];

const DAY_FILTER_OPTIONS: { id: 'all' | WeekDay; label: string }[] = [
  { id: 'all', label: 'كل الأسبوع' },
  ...WEEK_DAYS.map((d) => ({ id: d.id, label: d.label })),
];

export function ScheduleView({
  schedule,
  exams,
  cohortTitle,
  scheduleUpdatedAt,
  onNotify,
}: ScheduleViewProps) {
  const todayJsDay = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState<'all' | WeekDay>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      const todayEntry = WEEK_DAYS.find((d) => d.jsDay === todayJsDay);
      if (todayEntry && schedule.some((s) => s.day === todayEntry.id)) {
        return todayEntry.id;
      }
    }
    return 'all';
  });
  const [examViewMode, setExamViewMode] = useState<'calendar' | 'cards'>('calendar');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    return observeScrollReveals(containerRef.current);
  }, [selectedDay, examViewMode, schedule.length, exams.length]);

  const visibleDays =
    selectedDay === 'all' ? WEEK_DAYS : WEEK_DAYS.filter((d) => d.id === selectedDay);

  const sortedExams = [...exams].sort(
    (a, b) => new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime()
  );

  const nearestExam = sortedExams.find((item) => {
    if (item.kind !== 'exam') return false;
    const target = new Date(`${item.date}T${item.time}`).getTime();
    return !Number.isNaN(target) && target > nowMs;
  });

  const nearestCountdown = nearestExam
    ? (() => {
        const target = new Date(`${nearestExam.date}T${nearestExam.time}`).getTime();
        const diffMs = Math.max(0, target - nowMs);
        const totalSeconds = Math.floor(diffMs / 1000);
        const totalMinutes = Math.floor(totalSeconds / 60);
        const totalHours = Math.floor(totalMinutes / 60);
        const days = Math.floor(totalHours / 24);
        const hours = totalHours % 24;
        const minutes = totalMinutes % 60;
        const seconds = totalSeconds % 60;
        return { days, hours, minutes, seconds };
      })()
    : null;

  function renderDaysCountdown(dateStr: string) {
    const prox = classifyExamProximity(dateStr);
    if (prox.state === 'past') {
      return (
        <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] tabular-nums">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>منتهٍ</span>
        </span>
      );
    }
    if (prox.state === 'near') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--urgent)] tabular-nums">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{prox.label}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] tabular-nums">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{prox.label}</span>
      </span>
    );
  }

  const EXAM_VIEW_TABS: { id: 'calendar' | 'cards'; label: string; icon: typeof CalendarDays }[] = [
    { id: 'calendar', label: 'تقويم الامتحانات', icon: CalendarDays },
    { id: 'cards', label: 'قائمة المواعيد', icon: LayoutGrid },
  ];

  return (
    <div ref={containerRef} className="space-y-8">
      {/* Top Visual Section Banner */}
      <IllustratedBanner
        title="الجدول الأسبوعي وتقويم الامتحانات"
        description="استعرض محاضراتك النظرية والعملية موزعة على أيام الأسبوع، وتابع مواعيد الامتحانات عبر التقويم الشهري التفاعلي مع تمييز الامتحانات القريبة والبعيدة."
        svgVariant="schedule"
        icon={CalendarClock}
        tips={[
          { icon: BookOpen, label: 'محاضرات نظرية وعملية' },
          { icon: CalendarDays, label: 'تقويم شهري تفاعلي للامتحانات' },
          { icon: Timer, label: 'تمييز القريب والبعيد' },
        ]}
      />

      {/* Nearest Upcoming Exam Countdown Spotlight */}
      {nearestExam && nearestCountdown && (
        <section
          data-reveal=""
          aria-label="العد التنازلي لأقرب امتحان"
          className="card-interactive bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
              <Timer className="w-4 h-4 shrink-0" />
              <span>أقرب امتحان قادم · استعد مبكراً</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-snug">
              {nearestExam.subjectName} — {nearestExam.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
              <span className="tabular-nums">{formatArabicDate(nearestExam.date)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatTime12Ar(nearestExam.time)}</span>
              <span aria-hidden="true">·</span>
              <span>{nearestExam.hall}</span>
            </div>
          </div>

          <div className="flex items-center gap-3.5 sm:gap-4 shrink-0 pt-4 sm:pt-0 border-t sm:border-t-0 sm:border-r border-[var(--border-subtle)] sm:pr-6" dir="ltr">
            {nearestCountdown.days > 0 && (
              <>
                <div className="text-center min-w-[46px]">
                  <div className="text-xl sm:text-2xl font-bold font-mono text-[var(--text-primary)] tabular-nums leading-none">
                    {String(nearestCountdown.days).padStart(2, '0')}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-1.5">
                    {nearestCountdown.days === 1 ? 'يوم' : 'أيام'}
                  </div>
                </div>
                <div className="h-8 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
              </>
            )}

            <div className="text-center min-w-[46px]">
              <div className="text-xl sm:text-2xl font-bold font-mono text-[var(--accent)] tabular-nums leading-none">
                {String(nearestCountdown.hours).padStart(2, '0')}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-1.5">
                {nearestCountdown.hours === 1 ? 'ساعة' : 'ساعات'}
              </div>
            </div>

            <div className="h-8 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

            <div className="text-center min-w-[46px]">
              <div className="text-xl sm:text-2xl font-bold font-mono text-[var(--text-primary)] tabular-nums leading-none">
                {String(nearestCountdown.minutes).padStart(2, '0')}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-1.5">دقيقة</div>
            </div>

            <div className="h-8 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

            <div className="text-center min-w-[46px]">
              <div className="text-xl sm:text-2xl font-bold font-mono text-[var(--urgent)] tabular-nums leading-none">
                {String(nearestCountdown.seconds).padStart(2, '0')}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-1.5">ثانية</div>
            </div>
          </div>
        </section>
      )}

      {/* Weekly Timetable Section */}
      <section aria-label="الجدول الأسبوعي للمحاضرات" className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                الجدول الأسبوعي للمحاضرات
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5 tabular-nums">
                {scheduleUpdatedAt
                  ? `آخر تحديث للجدول: ${formatRelativeTime(scheduleUpdatedAt)}`
                  : 'مواعيد المحاضرات النظرية والعملية المعتمدة لهذا الفصل'}
              </p>
            </div>

            <button
              type="button"
              disabled={schedule.length === 0}
              onClick={() => {
                downloadWeeklyScheduleIcs(schedule, cohortTitle);
                onNotify?.('تم تنزيل ملف التقويم (weekly-schedule.ics) للمزامنة مع هاتفك.');
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl bg-[var(--accent-soft)] hover:opacity-90 disabled:opacity-40 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] transition-opacity whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>مزامنة التقويم (.ics)</span>
            </button>
          </div>

          <SlidingTabs
            items={DAY_FILTER_OPTIONS}
            value={selectedDay}
            onChange={setSelectedDay}
            ariaLabel="تصفية الجدول حسب اليوم"
          />
        </div>

        <div className="space-y-4">
          {visibleDays.map((day) => {
            const entries = schedule
              .filter((item) => item.day === day.id)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            const isToday = day.jsDay === todayJsDay;

            return (
              <div
                key={day.id}
                data-reveal=""
                className={`card-interactive bg-[var(--bg-surface)] border shadow-[var(--card-shadow)] rounded-2xl overflow-hidden ${
                  isToday ? 'border-[var(--accent-border)]' : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                      {day.label}
                    </h3>
                    {isToday && (
                      <span className="text-xs font-semibold text-[var(--accent)]">
                        · محاضرات اليوم
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {entries.length} {entries.length === 1 ? 'محاضرة' : 'محاضرات'}
                  </span>
                </div>

                {entries.length === 0 ? (
                  <div className="px-5 py-6 text-sm text-[var(--text-secondary)]">
                    لا توجد محاضرات مجدولة في هذا اليوم.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {entries.map((item) => (
                      <div
                        key={item.id}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.sessionType === 'عملي' ? (
                              <FlaskConical className="w-4 h-4 text-[var(--accent)] shrink-0" />
                            ) : (
                              <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
                            )}
                            <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                              {item.subjectName}
                            </span>
                            <span className="text-xs text-[var(--text-secondary)]">
                              · {item.sessionType}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                              <span>{item.hall}</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                              <span>{item.instructor}</span>
                            </span>
                            {item.createdByName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[11px]">
                                  بواسطة: {item.createdByName} —{' '}
                                  {item.createdByRole === 'department_head'
                                    ? 'رئيس القسم'
                                    : 'ممثل الشعبة'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="text-xs sm:text-sm font-mono font-medium text-[var(--text-primary)] tabular-nums shrink-0 self-start sm:self-center">
                          {formatTime12Ar(item.startTime)} — {formatTime12Ar(item.endTime)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Upcoming Exams & Deadlines Section (Monthly Calendar + Cards View) */}
      <section aria-label="تقويم الامتحانات والمواعيد القادمة" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
              تقويم الامتحانات ومواعيد التسليم
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              استعرض المواعيد في تقويم شهري تفاعلي مع تمييز الامتحانات القريبة (≤ 7 أيام) والبعيدة
            </p>
          </div>

          <SlidingTabs
            items={EXAM_VIEW_TABS}
            value={examViewMode}
            onChange={setExamViewMode}
            ariaLabel="طريقة عرض الامتحانات"
            className="self-start sm:self-center shrink-0"
          />
        </div>

        {sortedExams.length === 0 ? (
          <EmptyStateIllustration
            variant="exams"
            title="لا توجد امتحانات أو مواعيد تسليم قادمة"
            description="الجدول صافٍ حالياً؛ سيظهر أي امتحان أو واجب يضيفه ممثل الغرفة هنا وفي التقويم الشهري."
          />
        ) : examViewMode === 'calendar' ? (
          <ExamCalendarView
            exams={sortedExams}
            cohortTitle={cohortTitle}
            onNotify={onNotify}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {sortedExams.map((exam) => (
              <article
                key={exam.id}
                data-reveal=""
                className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {exam.subjectName} · {exam.kind === 'exam' ? 'امتحان' : 'موعد تسليم'}
                    </span>
                    {renderDaysCountdown(exam.date)}
                  </div>

                  <h3 className="text-base font-bold text-[var(--text-primary)] leading-snug">
                    {exam.title}
                  </h3>

                  {exam.notes && (
                    <p className="text-sm text-[var(--text-secondary)] leading-[1.7]">
                      {exam.notes}
                    </p>
                  )}
                  {exam.createdByName && (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      بواسطة: {exam.createdByName} —{' '}
                      {exam.createdByRole === 'department_head' ? 'رئيس القسم' : 'ممثل الشعبة'}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span>{formatArabicDate(exam.date)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span>{formatTime12Ar(exam.time)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span>{exam.hall}</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      downloadSingleExamIcs(exam, cohortTitle);
                      onNotify?.('تم تنزيل الحدث (.ics) لإضافته إلى تقويم هاتفك.');
                    }}
                    className="inline-flex items-center gap-1 text-[var(--accent)] hover:opacity-80 font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>إضافة للتقويم</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
