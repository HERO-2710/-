import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Calculator,
  Calendar,
  Check,
  Clock,
  Copy,
  MapPin,
  QrCode,
  ShieldCheck,
  Timer,
  Users,
} from 'lucide-react';
import {
  AuthenticatedRoomSession,
  HubData,
  NavTab,
  RoomInfo,
  SavedRoomRecord,
} from '../types/hub';
import {
  formatArabicDate,
  formatRoomExpiration,
  formatTime12Ar,
  getProgramLabel,
} from '../services/dataService';
import { getInstitutionCategoryLabel, getStudyShiftLabel } from '../data/iraqHigherEd2026';
import { BrandLogo } from './BrandLogo';

interface DesktopSidebarProps {
  data: HubData;
  activeRoom: RoomInfo;
  roomSession?: AuthenticatedRoomSession | null;
  rooms: RoomInfo[];
  savedRooms: SavedRoomRecord[];
  onSelectRoom: (roomId: string) => void;
  onOpenRoomSelector: () => void;
  onOpenShareModal: () => void;
  onOpenGradeCalculator: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenRoster?: () => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

export function DesktopSidebar({
  data,
  activeRoom,
  roomSession,
  rooms,
  savedRooms,
  onSelectRoom,
  onOpenRoomSelector,
  onOpenShareModal,
  onOpenGradeCalculator,
  onNavigateTab,
  onOpenRoster,
  onNotify,
}: DesktopSidebarProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const nearestUpcoming = useMemo(() => {
    return [...data.exams]
      .sort(
        (a, b) =>
          new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime()
      )
      .find((item) => {
        const target = new Date(`${item.date}T${item.time}`).getTime();
        return !Number.isNaN(target) && target > nowMs;
      });
  }, [data.exams, nowMs]);

  const countdown = useMemo(() => {
    if (!nearestUpcoming) return null;
    const target = new Date(`${nearestUpcoming.date}T${nearestUpcoming.time}`).getTime();
    const diffMs = Math.max(0, target - nowMs);
    const totalSeconds = Math.floor(diffMs / 1000);
    const totalMinutes = Math.floor(totalSeconds / 60);
    const totalHours = Math.floor(totalMinutes / 60);
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    const minutes = totalMinutes % 60;
    return { days, hours, minutes };
  }, [nearestUpcoming, nowMs]);

  const savedRoomList = useMemo(() => {
    const roomMap = new Map(rooms.map((r) => [r.roomId, r]));
    return savedRooms
      .map((rec) => roomMap.get(rec.roomId))
      .filter((r): r is RoomInfo => Boolean(r))
      .slice(0, 5);
  }, [rooms, savedRooms]);

  const studentCode = activeRoom.studentCode || activeRoom.roomCode;
  const expMeta = formatRoomExpiration(activeRoom.expiresAt);
  const roleLabel =
    roomSession?.role === 'department_head'
      ? 'رئيس القسم'
      : roomSession?.role === 'representative'
      ? 'ممثل الشعبة'
      : 'طالب (قراءة فقط)';

  async function handleCopyRoomCode() {
    try {
      await navigator.clipboard.writeText(studentCode);
      setCopiedCode(true);
      onNotify(`تم نسخ رمز دخول الطالب: ${studentCode}`);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي.', 'error');
    }
  }

  return (
    <aside
      aria-label="ملخص الغرفة والأدوات السريعة"
      className="hidden lg:flex flex-col gap-4 w-full sticky top-20 self-start"
    >
      {/* Card 1: Active Room Summary */}
      <section className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 space-y-3.5">
        <div className="flex items-start gap-3">
          <BrandLogo size="md" framed />
          <div className="min-w-0 space-y-0.5">
            <span className="text-[11px] font-semibold text-[var(--accent)] block">
              الغرفة النشطة الآن
            </span>
            <h2 className="text-sm font-bold text-[var(--text-primary)] leading-snug line-clamp-2">
              {data.meta.roomName}
            </h2>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3 space-y-1.5 text-xs">
          <p className="font-medium text-[var(--text-primary)] truncate">
            {data.meta.universityName} · {data.meta.collegeName}
          </p>
          {(data.meta.institutionCategory || activeRoom.institutionCategory) && (
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {getInstitutionCategoryLabel(
                data.meta.institutionCategory ?? activeRoom.institutionCategory
              )}
            </p>
          )}
          <p className="text-[var(--text-secondary)] truncate">
            {data.meta.departmentName} — {data.meta.stageLabel} ({data.meta.sectionLabel} ·{' '}
            {getStudyShiftLabel(data.meta.studyShift ?? activeRoom.studyShift)})
          </p>

          {roomSession && (
            <div className="pt-1.5 mt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>الصفة:</span>
              </span>
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {roleLabel} · {roomSession.displayName}
              </span>
            </div>
          )}

          <div className="pt-1.5 mt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-secondary)]">رمز الطالب:</span>
            <button
              type="button"
              onClick={handleCopyRoomCode}
              title="نسخ رمز دخول الطالب"
              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[var(--accent)] hover:opacity-80 cursor-pointer tabular-nums"
              dir="ltr"
            >
              <span>{studentCode}</span>
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-[var(--success)]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div className="pt-1.5 mt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3 h-3 text-[var(--accent)] shrink-0" />
              <span>إجمالي الطلبة:</span>
            </span>
            {onOpenRoster &&
            (roomSession?.role === 'representative' ||
              roomSession?.role === 'department_head') ? (
              <button
                type="button"
                onClick={onOpenRoster}
                className="tabular-nums font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                {data.memberCount ?? data.members?.length ?? 0} طالب
              </button>
            ) : (
              <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                {data.memberCount ?? data.members?.length ?? 0} طالب
              </span>
            )}
          </div>

          <div className="pt-1.5 mt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-[var(--accent)] shrink-0" />
              <span>{getProgramLabel(activeRoom.programType)}</span>
            </span>
            <span className="tabular-nums font-medium text-[var(--text-primary)]">
              {expMeta.remainingLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenGradeCalculator}
            className="btn-tactile inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-xl bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>حاسبة السعي</span>
          </button>
          <button
            type="button"
            onClick={onOpenShareModal}
            className="btn-tactile inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-xl bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span>مشاركة و QR</span>
          </button>
        </div>
      </section>

      {/* Card 2: Nearest Exam / Deadline Countdown */}
      <section className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
            <Timer className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>أقرب امتحان / موعد</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('schedule')}
            className="text-[11px] font-semibold text-[var(--accent)] hover:opacity-80 cursor-pointer"
          >
            عرض الجدول
          </button>
        </div>

        {nearestUpcoming && countdown ? (
          <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3 space-y-2.5">
            <div className="space-y-0.5">
              <span className="text-[11px] font-semibold text-[var(--urgent)]">
                {nearestUpcoming.kind === 'exam' ? 'امتحان قادم' : 'موعد تسليم'}
              </span>
              <p className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                {nearestUpcoming.subjectName} — {nearestUpcoming.title}
              </p>
            </div>

            <div
              className="grid grid-cols-3 gap-1.5 text-center pt-1 tabular-nums"
              dir="ltr"
            >
              <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5">
                <div className="text-sm font-bold font-mono text-[var(--text-primary)]">
                  {String(countdown.days).padStart(2, '0')}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">يوم</div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5">
                <div className="text-sm font-bold font-mono text-[var(--accent)]">
                  {String(countdown.hours).padStart(2, '0')}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">ساعة</div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-1.5">
                <div className="text-sm font-bold font-mono text-[var(--urgent)]">
                  {String(countdown.minutes).padStart(2, '0')}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">دقيقة</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)] pt-0.5">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="w-3 h-3 text-[var(--accent)] shrink-0" />
                {formatArabicDate(nearestUpcoming.date)} · {formatTime12Ar(nearestUpcoming.time)}
              </span>
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 text-[var(--accent)] shrink-0" />
                {nearestUpcoming.hall}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3">
            لا توجد امتحانات أو مواعيد تسليم قادمة مسجلة حالياً لهذه الغرفة.
          </p>
        )}
      </section>

      {/* Card 3: Saved Rooms Quick Switcher */}
      <section className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
            <Bookmark className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>غرفك المحفوظة</span>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            {savedRoomList.length}
          </span>
        </div>

        {savedRoomList.length > 0 && (
          <div className="space-y-1.5">
            {savedRoomList.map((room) => {
              const isCurrent = room.roomId === activeRoom.roomId;
              return (
                <button
                  key={room.roomId}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => onSelectRoom(room.roomId)}
                  className={`btn-tactile w-full text-right rounded-xl px-3 py-2 border transition-colors flex items-center justify-between gap-2 ${
                    isCurrent
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] cursor-default'
                      : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-hover)] cursor-pointer'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold truncate ${
                        isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {room.roomName}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {room.stage} · {room.section}
                    </p>
                  </div>
                  <span
                    className="font-mono text-[10px] font-semibold text-[var(--accent)] shrink-0 tabular-nums"
                    dir="ltr"
                  >
                    {room.studentCode || room.roomCode}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onOpenRoomSelector}
          className="btn-tactile w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span>تبديل الدور أو الغرفة</span>
        </button>
      </section>
    </aside>
  );
}
