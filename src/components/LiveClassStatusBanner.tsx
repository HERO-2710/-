import { useEffect, useMemo, useState } from 'react';
import { Radio, Clock, Coffee, MoonStar, MapPin, ArrowLeft } from 'lucide-react';
import { ScheduleEntry, WeekDay } from '../types/hub';
import { formatTime12Ar } from '../services/dataService';

interface LiveClassStatusBannerProps {
  schedule: ScheduleEntry[];
  onOpenSchedule?: () => void;
}

const JS_DAY_TO_WEEKDAY: Record<number, WeekDay | undefined> = {
  0: 'sunday',
  1: 'monday',
  2: 'tuesday',
  3: 'wednesday',
  4: 'thursday',
};

const WEEKDAY_LABELS: Record<WeekDay, string> = {
  sunday: 'الأحد',
  monday: 'الإثنين',
  tuesday: 'الثلاثاء',
  wednesday: 'الأربعاء',
  thursday: 'الخميس',
};

function parseTimeToSeconds(time24: string): number {
  const [hStr = '0', mStr = '0'] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 3600 + m * 60;
}

function formatDurationAr(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;

  if (hours > 0) {
    if (mins === 0) return hours === 1 ? 'ساعة واحدة' : `${hours} ساعات`;
    return `${hours === 1 ? 'ساعة' : `${hours} ساعات`} و${mins} دقيقة`;
  }
  if (mins >= 1) {
    return mins === 1 ? 'دقيقة واحدة' : mins === 2 ? 'دقيقتين' : `${mins} دقيقة`;
  }
  return `${secs} ثانية`;
}

type LiveStatusState =
  | {
      kind: 'live';
      current: ScheduleEntry;
      remainingSeconds: number;
      elapsedRatio: number;
    }
  | {
      kind: 'upcoming_today';
      isBreak: boolean;
      next: ScheduleEntry;
      startsInSeconds: number;
    }
  | {
      kind: 'next_day';
      reason: 'after_hours' | 'weekend' | 'free_day';
      next: ScheduleEntry;
      dayLabel: string;
    }
  | {
      kind: 'empty';
    };

export function LiveClassStatusBanner({
  schedule,
  onOpenSchedule,
}: LiveClassStatusBannerProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const status: LiveStatusState = useMemo(() => {
    if (schedule.length === 0) {
      return { kind: 'empty' };
    }

    const jsDay = now.getDay();
    const todayKey = JS_DAY_TO_WEEKDAY[jsDay];
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    if (todayKey) {
      const todaysEntries = schedule
        .filter((e) => e.day === todayKey)
        .sort((a, b) => parseTimeToSeconds(a.startTime) - parseTimeToSeconds(b.startTime));

      if (todaysEntries.length > 0) {
        const liveEntry = todaysEntries.find((entry) => {
          const start = parseTimeToSeconds(entry.startTime);
          const end = parseTimeToSeconds(entry.endTime);
          return nowSec >= start && nowSec < end;
        });

        if (liveEntry) {
          const start = parseTimeToSeconds(liveEntry.startTime);
          const end = parseTimeToSeconds(liveEntry.endTime);
          const total = Math.max(1, end - start);
          const remainingSeconds = Math.max(0, end - nowSec);
          const elapsedRatio = Math.min(1, Math.max(0, (nowSec - start) / total));
          return {
            kind: 'live',
            current: liveEntry,
            remainingSeconds,
            elapsedRatio,
          };
        }

        const nextToday = todaysEntries.find(
          (entry) => parseTimeToSeconds(entry.startTime) > nowSec
        );
        if (nextToday) {
          const firstStart = parseTimeToSeconds(todaysEntries[0].startTime);
          const isBreak = nowSec >= firstStart;
          return {
            kind: 'upcoming_today',
            isBreak,
            next: nextToday,
            startsInSeconds: Math.max(0, parseTimeToSeconds(nextToday.startTime) - nowSec),
          };
        }
      }
    }

    // Search forward up to 7 days for the earliest upcoming lecture on the next academic day
    for (let offset = 1; offset <= 7; offset += 1) {
      const targetJsDay = (jsDay + offset) % 7;
      const targetKey = JS_DAY_TO_WEEKDAY[targetJsDay];
      if (!targetKey) continue;
      const dayEntries = schedule
        .filter((e) => e.day === targetKey)
        .sort((a, b) => parseTimeToSeconds(a.startTime) - parseTimeToSeconds(b.startTime));
      if (dayEntries.length > 0) {
        const reason: 'after_hours' | 'weekend' | 'free_day' = !todayKey
          ? 'weekend'
          : schedule.some((e) => e.day === todayKey)
          ? 'after_hours'
          : 'free_day';
        return {
          kind: 'next_day',
          reason,
          next: dayEntries[0],
          dayLabel: offset === 1 ? 'غداً' : WEEKDAY_LABELS[targetKey],
        };
      }
    }

    return { kind: 'empty' };
  }, [schedule, now]);

  if (status.kind === 'empty') {
    return null;
  }

  if (status.kind === 'live') {
    const pct = Math.round(status.elapsedRatio * 100);
    return (
      <section
        aria-label="حالة المحاضرة الحالية"
        className="card-interactive bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl px-4 py-3.5 space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0 mt-1.5 sm:mt-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[var(--accent)]" />
            </span>

            <div className="min-w-0 text-xs sm:text-sm leading-relaxed">
              <span className="font-bold text-[var(--accent)]">المحاضرة الحالية: </span>
              <span className="font-bold text-[var(--text-primary)]">
                {status.current.subjectName}
              </span>
              <span className="text-[var(--text-secondary)]"> — {status.current.hall}</span>
              <span className="text-[var(--text-secondary)] font-medium tabular-nums">
                {' '}
                (تنتهي بعد {formatDurationAr(status.remainingSeconds)})
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--accent)] tabular-nums">
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span>مباشر · {pct}%</span>
            </span>
            {onOpenSchedule && (
              <button
                type="button"
                onClick={onOpenSchedule}
                className="btn-tactile inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:opacity-80 cursor-pointer"
              >
                <span>الجدول</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* GPU Progress Bar showing elapsed class duration */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full rounded-full bg-[var(--bg-inset)] overflow-hidden"
        >
          <div
            className="poll-fill-bar h-full w-full rounded-full bg-[var(--accent)]"
            style={{ transform: `scaleX(${status.elapsedRatio})` }}
          />
        </div>
      </section>
    );
  }

  if (status.kind === 'upcoming_today') {
    const label = status.isBreak ? 'الاستراحة الحالية' : 'قبل بدء الدوام';
    return (
      <section
        aria-label="حالة المحاضرة القادمة"
        className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
            {status.isBreak ? <Coffee className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed min-w-0">
            <span className="font-bold text-[var(--accent)]">{label}</span>
            <span className="text-[var(--text-secondary)]"> • المحاضرة القادمة: </span>
            <span className="font-semibold text-[var(--text-primary)]">
              {status.next.subjectName}
            </span>
            <span className="text-[var(--text-secondary)]">
              {' '}
              تبدأ الساعة{' '}
              <span className="font-mono tabular-nums text-[var(--text-primary)]">
                {formatTime12Ar(status.next.startTime)}
              </span>{' '}
              في {status.next.hall}
            </span>
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--urgent)] tabular-nums">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>تبدأ بعد {formatDurationAr(status.startsInSeconds)}</span>
          </span>
          {onOpenSchedule && (
            <button
              type="button"
              onClick={onOpenSchedule}
              className="btn-tactile inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:opacity-80 cursor-pointer"
            >
              <span>الجدول</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          )}
        </div>
      </section>
    );
  }

  const calmHeading =
    status.reason === 'weekend'
      ? 'عطلة نهاية الأسبوع'
      : status.reason === 'after_hours'
      ? 'انتهى الدوام الدراسي لليوم'
      : 'لا توجد محاضرات مجدولة اليوم';

  return (
    <section
      aria-label="حالة الدوام الدراسي"
      className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
          <MoonStar className="w-4 h-4 text-[var(--accent)]" />
        </div>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed min-w-0">
          <span className="font-semibold text-[var(--text-primary)]">{calmHeading}</span>
          <span> • أول محاضرة قادمة ({status.dayLabel}): </span>
          <span className="font-semibold text-[var(--text-primary)]">{status.next.subjectName}</span>
          <span>
            {' '}
            الساعة{' '}
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              {formatTime12Ar(status.next.startTime)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 mr-1.5">
            <MapPin className="w-3 h-3 inline shrink-0 text-[var(--accent)]" />
            {status.next.hall}
          </span>
        </p>
      </div>

      {onOpenSchedule && (
        <button
          type="button"
          onClick={onOpenSchedule}
          className="btn-tactile inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:opacity-80 self-end sm:self-center shrink-0 cursor-pointer"
        >
          <span>عرض الجدول</span>
          <ArrowLeft className="w-3 h-3" />
        </button>
      )}
    </section>
  );
}
