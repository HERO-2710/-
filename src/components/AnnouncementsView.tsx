import { useState, useEffect, useRef, FormEvent } from 'react';
import {
  AlertTriangle,
  Search,
  Pin,
  FileText,
  ExternalLink,
  Download,
  Eye,
  MessageSquare,
  Send,
  Trash2,
  ChevronDown,
  ChevronUp,
  BellRing,
  BellOff,
  Megaphone,
  BookOpen,
  FileCheck2,
  CheckCircle2,
  Check,
  BarChart3,
  Timer,
  CalendarPlus,
  Share2,
  Building2,
} from 'lucide-react';
import {
  Announcement,
  AnnouncementCategory,
  ContributorHonor,
  ExamEntry,
  RepRole,
  RoomInfo,
  StudyMaterial,
  Subject,
} from '../types/hub';
import {
  buildAnnouncementShareMessage,
  downloadSingleExamIcs,
  findContributorByName,
  formatArabicDate,
  formatRelativeTime,
  formatTime12Ar,
  triggerMaterialDownload,
  WebNotificationState,
} from '../services/dataService';
import { PreviewTarget } from './PreviewModal';
import { IllustratedBanner } from './IllustratedBanner';
import { SlidingTabs } from './SlidingTabs';
import { AnimatedCounter } from './AnimatedCounter';
import { ContributorBadgePill, ContributorsHonorBoard } from './ContributorsHonorBoard';
import {
  classifyAnnouncementVisual,
  ContextualAnnouncementSvg,
  EmptyStateIllustration,
} from './illustrations/VisualIllustrations';
import { observeScrollReveals } from '../motion/AnimationEngine';
import { spawnMicroConfetti } from '../motion/InteractionHandler';

interface AnnouncementsViewProps {
  announcements: Announcement[];
  subjects: Subject[];
  materials: StudyMaterial[];
  exams: ExamEntry[];
  contributors?: ContributorHonor[];
  activeRoom: RoomInfo;
  repRole: RepRole | null;
  acknowledgedIds: string[];
  pollVotes: Record<string, string>;
  notificationPermission: WebNotificationState;
  onRequestNotifications: () => void;
  onAcknowledgeUrgent: (announcementId: string) => void;
  onVotePoll: (announcementId: string, optionId: string) => void;
  onAddQuestion: (announcementId: string, author: string, text: string) => void;
  onReplyQuestion: (announcementId: string, questionId: string, answer: string) => void;
  onTogglePin: (announcementId: string) => void;
  onDeleteAnnouncement: (announcementId: string) => void;
  onPreview: (target: PreviewTarget) => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

const CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  official: 'توجيه رسمي',
  urgent: 'عاجل',
  lecture: 'محاضرات',
  exam: 'امتحانات',
  general: 'عام',
};

const FILTER_OPTIONS: {
  id: 'all' | AnnouncementCategory;
  label: string;
  icon?: typeof AlertTriangle;
}[] = [
  { id: 'all', label: 'الكل' },
  { id: 'official', label: 'توجيهات القسم', icon: Building2 },
  { id: 'urgent', label: 'عاجل', icon: AlertTriangle },
  { id: 'lecture', label: 'محاضرات', icon: BookOpen },
  { id: 'exam', label: 'امتحانات', icon: FileCheck2 },
  { id: 'general', label: 'عام', icon: Megaphone },
];

export function AnnouncementsView({
  announcements,
  subjects,
  materials,
  exams,
  contributors = [],
  activeRoom,
  repRole,
  acknowledgedIds,
  pollVotes,
  notificationPermission,
  onRequestNotifications,
  onAcknowledgeUrgent,
  onVotePoll,
  onAddQuestion,
  onReplyQuestion,
  onTogglePin,
  onDeleteAnnouncement,
  onPreview,
  onNotify,
}: AnnouncementsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AnnouncementCategory>('all');
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>(() =>
    announcements[0]?.id ? { [announcements[0].id]: true } : {}
  );
  const [questionDrafts, setQuestionDrafts] = useState<Record<string, { author: string; text: string }>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [copiedAnnId, setCopiedAnnId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [pollsReady, setPollsReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setPollsReady(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const canManageAnnouncements =
    repRole === 'representative' || repRole === 'department_head';
  const isDepartmentHead = repRole === 'department_head';
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const ackSet = new Set(acknowledgedIds);

  const pinnedUrgent = announcements.filter((a) => a.isPinned);

  // Nearest upcoming exam OR deadline for mini countdown card
  const nearestUpcoming = [...exams]
    .sort((a, b) => new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime())
    .find((item) => {
      const target = new Date(`${item.date}T${item.time}`).getTime();
      return !Number.isNaN(target) && target > nowMs;
    });

  const nearestRemaining = nearestUpcoming
    ? (() => {
        const target = new Date(`${nearestUpcoming.date}T${nearestUpcoming.time}`).getTime();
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

  const filteredAnnouncements = announcements
    .filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      const subjName = a.subjectId ? subjectMap.get(a.subjectId)?.name ?? '' : '';
      return (
        a.title.toLowerCase().includes(q) ||
        a.body.toLowerCase().includes(q) ||
        subjName.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  useEffect(() => {
    if (!containerRef.current) return;
    return observeScrollReveals(containerRef.current);
  }, [filteredAnnouncements.length, categoryFilter, searchQuery, contributors.length]);

  function toggleThread(id: string) {
    setExpandedThreads((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function resolveLinkedMaterial(ann: Announcement): StudyMaterial | undefined {
    if (!ann.attachment?.url?.startsWith('#material-')) return undefined;
    const matId = ann.attachment.url.replace('#material-', '');
    return materials.find((m) => m.id === matId);
  }

  function handlePreviewAttachment(ann: Announcement) {
    if (!ann.attachment) return;
    const linked = resolveLinkedMaterial(ann);
    const subjName = ann.subjectId ? subjectMap.get(ann.subjectId)?.name : undefined;
    onPreview({
      title: ann.attachment.title,
      subjectName: subjName,
      uploadedAt: linked?.uploadedAt ?? ann.createdAt.slice(0, 10),
      sizeLabel: ann.attachment.sizeLabel ?? linked?.sizeLabel,
      fileFormat: ann.attachment.fileType === 'link' ? 'LINK' : 'PDF',
      url: ann.attachment.url,
      dataUrl: ann.attachment.dataUrl ?? linked?.dataUrl,
      previewSections: linked?.previewSections ?? [ann.body],
    });
  }

  function handleDownloadAttachment(ann: Announcement) {
    if (!ann.attachment) return;
    const linked = resolveLinkedMaterial(ann);
    triggerMaterialDownload(
      linked ?? {
        title: ann.attachment.title,
        url: ann.attachment.url,
        dataUrl: ann.attachment.dataUrl,
        sizeLabel: ann.attachment.sizeLabel ?? '',
        uploadedAt: ann.createdAt.slice(0, 10),
        previewSections: [ann.body],
      }
    );
    onNotify('بدأ تحميل الملف المرفق.');
  }

  async function handleCopyShareMessage(ann: Announcement) {
    const subjName = ann.subjectId ? subjectMap.get(ann.subjectId)?.name : undefined;
    const text = buildAnnouncementShareMessage(ann, activeRoom, subjName);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAnnId(ann.id);
      onNotify('تم نسخ رسالة التبليغ مع الرابط المباشر للغرفة.');
      window.setTimeout(() => {
        setCopiedAnnId((prev) => (prev === ann.id ? null : prev));
      }, 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي.', 'error');
    }
  }

  function handleQuestionSubmit(e: FormEvent, annId: string) {
    e.preventDefault();
    const draft = questionDrafts[annId];
    if (!draft?.text?.trim()) return;
    onAddQuestion(annId, draft.author?.trim() || 'طالب في الدفعة', draft.text.trim());
    setQuestionDrafts((prev) => ({ ...prev, [annId]: { author: draft.author ?? '', text: '' } }));
    setExpandedThreads((prev) => ({ ...prev, [annId]: true }));
  }

  function handleReplySubmit(e: FormEvent, annId: string, qId: string) {
    e.preventDefault();
    const text = replyDrafts[qId]?.trim();
    if (!text) return;
    onReplyQuestion(annId, qId, text);
    setReplyDrafts((prev) => ({ ...prev, [qId]: '' }));
  }

  return (
    <div ref={containerRef} className="space-y-5">
      <IllustratedBanner
        title="لوحة التبليغات والأخبار العاجلة"
        description="تابع آخر أخبار المحاضرات، تغييرات القاعات، ومواعيد الامتحانات بعيداً عن تشتت الرسائل المتراكمة، مع إمكانية التصويت وتأكيد الاطلاع وطرح استفسارك مباشرة."
        svgVariant="announcements"
        icon={Megaphone}
        tips={[
          { icon: AlertTriangle, label: 'تنبيهات عاجلة مع تأكيد الوصول' },
          { icon: BarChart3, label: 'استبيانات وتصويت سريع' },
          { icon: MessageSquare, label: 'استفسارات مباشرة للطلبة' },
        ]}
      />

      {/* Mini Nearest Exam / Deadline Countdown Card */}
      {nearestUpcoming && nearestRemaining && (
        <section
          data-reveal=""
          aria-label="العد التنازلي لأقرب امتحان أو تسليم"
          className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0 mt-0.5">
              <Timer className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--accent)] font-semibold">
                <span>
                  {nearestUpcoming.kind === 'exam' ? 'أقرب امتحان قادم' : 'أقرب موعد تسليم'}
                </span>
                <span aria-hidden="true" className="text-[var(--text-secondary)]">·</span>
                <span className="text-[var(--text-secondary)] font-normal tabular-nums">
                  {formatArabicDate(nearestUpcoming.date)} · {formatTime12Ar(nearestUpcoming.time)}
                </span>
              </div>
              <p className="text-[15px] font-bold text-[var(--text-primary)] truncate">
                {nearestUpcoming.subjectName} — {nearestUpcoming.title}
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">{nearestUpcoming.hall}</p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)]">
            <div className="flex items-center gap-2 text-center tabular-nums" dir="ltr">
              {nearestRemaining.days > 0 && (
                <>
                  <div>
                    <div className="text-base sm:text-lg font-bold font-mono text-[var(--text-primary)] leading-none">
                      {String(nearestRemaining.days).padStart(2, '0')}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] mt-1">
                      {nearestRemaining.days === 1 ? 'يوم' : 'أيام'}
                    </div>
                  </div>
                  <span className="text-[var(--text-secondary)] opacity-50 font-mono">:</span>
                </>
              )}
              <div>
                <div className="text-base sm:text-lg font-bold font-mono text-[var(--accent)] leading-none">
                  {String(nearestRemaining.hours).padStart(2, '0')}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)] mt-1">ساعة</div>
              </div>
              <span className="text-[var(--text-secondary)] opacity-50 font-mono">:</span>
              <div>
                <div className="text-base sm:text-lg font-bold font-mono text-[var(--text-primary)] leading-none">
                  {String(nearestRemaining.minutes).padStart(2, '0')}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)] mt-1">دقيقة</div>
              </div>
              <span className="text-[var(--text-secondary)] opacity-50 font-mono">:</span>
              <div>
                <div className="text-base sm:text-lg font-bold font-mono text-[var(--urgent)] leading-none">
                  {String(nearestRemaining.seconds).padStart(2, '0')}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)] mt-1">ثانية</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                downloadSingleExamIcs(nearestUpcoming, activeRoom.roomName);
                onNotify('تم تنزيل ملف الحدث (.ics) لإضافته إلى تقويم هاتفك.');
              }}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
              <span>أضف للتقويم (.ics)</span>
            </button>
          </div>
        </section>
      )}

      {/* Web Notifications Opt-in Row */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
          {notificationPermission === 'denied' || notificationPermission === 'unsupported' ? (
            <BellOff className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          ) : (
            <BellRing className="w-4 h-4 shrink-0 text-[var(--accent)]" />
          )}
          <span>
            {notificationPermission === 'granted'
              ? 'تنبيهات المتصفح مفعّلة — ستصلك إشعارات فورية عند نشر أي تبليغ عاجل.'
              : notificationPermission === 'denied'
              ? 'إشعارات المتصفح محظورة حالياً؛ يمكنك السماح بها من إعدادات المتصفح لهذا الموقع.'
              : notificationPermission === 'unsupported'
              ? 'إشعارات المتصفح غير مدعومة في هذا المتصفح أو نافذة المعاينة الحالية.'
              : 'فعّل إشعارات المتصفح ليصلك تنبيه فوري فور نشر أي تبليغ بصفة «عاجل».'}
          </span>
        </div>

        {notificationPermission === 'default' && (
          <button
            type="button"
            onClick={onRequestNotifications}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" />
            <span>تفعيل الإشعارات</span>
          </button>
        )}

        {notificationPermission === 'granted' && (
          <span className="text-xs font-semibold text-[var(--accent)] whitespace-nowrap shrink-0 self-start sm:self-center">
            مفعّلة
          </span>
        )}
      </div>

      {/* Pinned / Urgent Alerts Banner */}
      {pinnedUrgent.length > 0 && (
        <section
          data-reveal=""
          aria-label="التبليغات المثبتة والعاجلة"
          className="bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[var(--urgent)] text-xs font-bold">
              <AlertTriangle className="w-4 h-4 text-[var(--urgent)] shrink-0" />
              <span>تنبيهات مثبتة وهامة ({pinnedUrgent.length})</span>
            </div>
            <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">
              تُعرض في الأعلى لضمان وصولها لجميع الطلبة
            </span>
          </div>

          <div className="divide-y divide-[var(--urgent-border)]">
            {pinnedUrgent.map((item) => {
              const subj = item.subjectId ? subjectMap.get(item.subjectId) : undefined;
              return (
                <div
                  key={item.id}
                  className="pt-3 first:pt-0 pb-3 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="text-[var(--urgent)] font-semibold">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      {subj && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{subj.name}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatRelativeTime(item.createdAt)}</span>
                    </div>
                    <h3 className="text-[15px] sm:text-base font-bold text-[var(--text-primary)] leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-[1.75] line-clamp-2">
                      {item.body}
                    </p>
                  </div>

                  {item.attachment && (
                    <button
                      type="button"
                      onClick={() => handlePreviewAttachment(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--urgent-border)] text-xs font-semibold text-[var(--urgent)] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span>معاينة المرفق</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Search & Category Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث في التبليغات أو اسم المادة..."
            className="w-full h-11 pr-10 pl-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--accent)] transition-colors"
          />
        </div>

        <SlidingTabs
          items={FILTER_OPTIONS}
          value={categoryFilter}
          onChange={setCategoryFilter}
          ariaLabel="تصفية التبليغات حسب الفئة"
          className="shrink-0"
        />
      </div>

      {/* Announcements Feed */}
      {filteredAnnouncements.length === 0 ? (
        <EmptyStateIllustration
          variant="announcements"
          title={
            announcements.length === 0
              ? 'لا توجد تبليغات منشورة في هذه الغرفة بعد'
              : 'لا توجد تبليغات مطابقة لخيارات البحث'
          }
          description={
            announcements.length === 0
              ? 'بإمكان ممثل الغرفة نشر أول تبليغ أو تنبيه عاجل ليصل لجميع طلبة الشعبة فوراً.'
              : 'جرّب تغيير كلمات البحث أو إعادة عرض جميع فئات التبليغات.'
          }
          action={
            (searchQuery || categoryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                }}
                className="btn-tactile inline-flex items-center px-4 py-2 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold transition-colors cursor-pointer"
              >
                إعادة ضبط التصفية
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredAnnouncements.map((ann) => {
            const subj = ann.subjectId ? subjectMap.get(ann.subjectId) : undefined;
            const isThreadOpen = Boolean(expandedThreads[ann.id]);
            const draft = questionDrafts[ann.id] ?? { author: '', text: '' };
            const isUrgent = ann.category === 'urgent';
            const ctxVisual = classifyAnnouncementVisual(ann);
            const hasAcknowledged = ackSet.has(ann.id);
            const ackCount = ann.acknowledgedCount ?? 0;
            const userVotedOptionId = pollVotes[ann.id];
            const totalPollVotes = ann.poll
              ? ann.poll.options.reduce((sum, opt) => sum + opt.votes, 0)
              : 0;

            return (
              <article
                key={ann.id}
                data-reveal=""
                className={`card-interactive bg-[var(--bg-surface)] border shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 ${
                  ann.isPinned || isUrgent
                    ? 'border-[var(--urgent-border)]'
                    : 'border-[var(--border-subtle)] hover:border-[var(--accent-border)]'
                }`}
              >
                {/* Contextual Visual SVG + Metadata Row */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                        ctxVisual.tone === 'urgent'
                          ? 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--urgent)]'
                          : ctxVisual.tone === 'accent'
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                          : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                      }`}
                    >
                      <ContextualAnnouncementSvg type={ctxVisual.type} className="w-4 h-4 shrink-0" />
                      <span>{ctxVisual.label}</span>
                    </span>
                    {isUrgent && ctxVisual.label !== 'امتحان' && (
                      <span className="inline-flex items-center gap-1 text-[var(--urgent)] font-bold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>عاجل</span>
                      </span>
                    )}
                    {ann.isPinned && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[var(--urgent)] font-medium">
                          <Pin className="w-3 h-3 shrink-0" />
                          مثبت
                        </span>
                      </>
                    )}
                    {subj && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--text-primary)] font-medium">{subj.name}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatRelativeTime(ann.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      {ann.createdByRole === 'department_head' || ann.category === 'official' ? (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[11px] font-semibold text-[var(--accent)]">
                          توجيه رسمي من رئيس القسم: {ann.createdByName || ann.author}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)]">
                          بواسطة: {ann.createdByName || ann.author} — ممثل الشعبة
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyShareMessage(ann)}
                      title="نسخ كرسالة جاهزة للمشاركة"
                      className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      {copiedAnnId === ann.id ? (
                        <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      )}
                      <span className="hidden sm:inline">
                        {copiedAnnId === ann.id ? 'نُسخت' : 'مشاركة'}
                      </span>
                    </button>

                    {canManageAnnouncements && (
                      <>
                        <button
                          type="button"
                          onClick={() => onTogglePin(ann.id)}
                          title={ann.isPinned ? 'إلغاء التثبيت' : 'تثبيت في الأعلى'}
                          className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            ann.isPinned
                              ? 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--urgent)]'
                              : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        {(isDepartmentHead ||
                          (ann.category !== 'official' &&
                            ann.createdByRole !== 'department_head')) && (
                          <button
                            type="button"
                            onClick={() => onDeleteAnnouncement(ann.id)}
                            title="حذف التبليغ"
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] hover:border-[var(--danger-border)] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Reading-optimized Title & Body inside 720px Focus Column */}
                <h3 className="text-lg sm:text-[19px] font-bold text-[var(--text-primary)] mb-2.5 leading-[1.45]">
                  {ann.title}
                </h3>
                <p className="text-[15.5px] sm:text-base text-[var(--text-primary)]/90 leading-[1.85] whitespace-pre-line">
                  {ann.body}
                </p>

                {/* Interactive Quick Poll */}
                {ann.poll && (
                  <div className="mt-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                        <BarChart3 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span>{ann.poll.question}</span>
                      </div>
                      <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {totalPollVotes} صوت
                      </span>
                    </div>

                    <div className="space-y-2">
                      {ann.poll.options.map((opt) => {
                        const pct =
                          totalPollVotes > 0 ? Math.round((opt.votes / totalPollVotes) * 100) : 0;
                        const isChosen = userVotedOptionId === opt.id;
                        const hasVoted = Boolean(userVotedOptionId);

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={hasVoted}
                            onClick={() => onVotePoll(ann.id, opt.id)}
                            className={`btn-tactile relative w-full text-right rounded-xl border overflow-hidden transition-colors min-h-[42px] px-3.5 py-2 flex items-center justify-between gap-3 ${
                              isChosen
                                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                                : hasVoted
                                ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-default'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-border)] cursor-pointer'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              style={{ transform: `scaleX(${pollsReady ? pct / 100 : 0})` }}
                              className={`poll-fill-bar absolute inset-0 w-full ${
                                isChosen ? 'bg-[var(--accent-soft)]' : 'bg-[var(--poll-bar)]'
                              }`}
                            />
                            <span className="relative z-10 flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--text-primary)]">
                              {isChosen && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                              <span>{opt.text}</span>
                            </span>
                            <span className="relative z-10 text-xs font-mono text-[var(--text-secondary)] tabular-nums shrink-0" dir="ltr">
                              {pct}% ({opt.votes})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {userVotedOptionId && (
                      <p className="text-[11px] font-medium text-[var(--accent)]">
                        تم تسجيل صوتك في هذا الاستبيان.
                      </p>
                    )}
                  </div>
                )}

                {/* Attachment Action Bar */}
                {ann.attachment && (
                  <div className="mt-4 pt-3.5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ann.attachment.fileType === 'link' ? (
                        <ExternalLink className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      )}
                      <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {ann.attachment.title}
                      </span>
                      {ann.attachment.sizeLabel && (
                        <span className="text-xs font-mono text-[var(--text-secondary)] tabular-nums shrink-0" dir="ltr">
                          {ann.attachment.sizeLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePreviewAttachment(ann)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <span>معاينة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachment(ann)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] hover:opacity-90 text-xs font-semibold text-[var(--accent)] transition-opacity whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>تحميل</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Urgent Acknowledgment ("تم العلم") + Q&A Drawer Toggle */}
                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleThread(ann.id)}
                    className="inline-flex items-center gap-2 py-1.5 px-2 -mr-2 min-h-[38px] rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 text-[var(--accent)]" />
                    <span>استفسارات الطلبة ({ann.questions.length})</span>
                    {isThreadOpen ? (
                      <ChevronUp className="w-4 h-4 text-[var(--text-secondary)]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />
                    )}
                  </button>

                  {isUrgent && (
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                        <AnimatedCounter value={ackCount} className="font-semibold text-[var(--text-primary)]" /> تأكيد وصول
                      </span>
                      <button
                        type="button"
                        disabled={hasAcknowledged}
                        onClick={(e) => {
                          spawnMicroConfetti(e.currentTarget);
                          onAcknowledgeUrgent(ann.id);
                        }}
                        className={`btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap ${
                          hasAcknowledged
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] cursor-default'
                            : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] hover:text-[var(--accent)] cursor-pointer'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{hasAcknowledged ? 'تم العلم' : 'تم العلم ✅'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Expandable Q&A Thread */}
                {isThreadOpen && (
                  <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] space-y-3">
                    {ann.questions.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)]">
                        لا توجد استفسارات بعد. يمكنك طرح سؤال توضيحي مختصر أدناه.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {ann.questions.map((q) => {
                          const matchedContributor = findContributorByName(contributors, q.author);
                          return (
                          <div
                            key={q.id}
                            className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="font-semibold text-[var(--text-primary)]">{q.author}</span>
                                {matchedContributor && (
                                  <ContributorBadgePill contributor={matchedContributor} compact />
                                )}
                              </div>
                              <span className="tabular-nums">{formatRelativeTime(q.createdAt)}</span>
                            </div>
                            <p className="text-[14.5px] sm:text-[15px] text-[var(--text-primary)] leading-[1.75]">
                              {q.text}
                            </p>

                            {q.answer ? (
                              <div className="pt-2 mt-2 border-t border-[var(--border-subtle)] text-[14px] text-[var(--text-primary)] leading-[1.7]">
                                <span className="font-semibold text-[var(--accent)]">
                                  {q.answeredByRole === 'department_head'
                                    ? `رد رئيس القسم${q.answeredByName ? ` (${q.answeredByName})` : ''}: `
                                    : `رد الممثل${q.answeredByName ? ` (${q.answeredByName})` : ''}: `}
                                </span>
                                <span>{q.answer}</span>
                              </div>
                            ) : (
                              canManageAnnouncements && (
                                <form
                                  onSubmit={(e) => handleReplySubmit(e, ann.id, q.id)}
                                  className="pt-2 flex items-center gap-2"
                                >
                                  <input
                                    type="text"
                                    value={replyDrafts[q.id] ?? ''}
                                    onChange={(e) =>
                                      setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                                    }
                                    placeholder="اكتب رد ممثل الدفعة..."
                                    className="flex-1 h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--accent)]"
                                  />
                                  <button
                                    type="submit"
                                    className="px-3 h-9 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    إرسال الرد
                                  </button>
                                </form>
                              )
                            )}
                          </div>
                          );
                        })}
                      </div>
                    )}

                    {/* New Student Question Form */}
                    <form
                      onSubmit={(e) => handleQuestionSubmit(e, ann.id)}
                      className="flex flex-col sm:flex-row gap-2 pt-1"
                    >
                      <input
                        type="text"
                        value={draft.author}
                        onChange={(e) =>
                          setQuestionDrafts((prev) => ({
                            ...prev,
                            [ann.id]: { ...draft, author: e.target.value },
                          }))
                        }
                        placeholder="الاسم (اختياري)"
                        className="sm:w-40 h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--accent)]"
                      />
                      <input
                        type="text"
                        value={draft.text}
                        onChange={(e) =>
                          setQuestionDrafts((prev) => ({
                            ...prev,
                            [ann.id]: { ...draft, text: e.target.value },
                          }))
                        }
                        placeholder="اكتب استفساراً مختصراً حول هذا التبليغ..."
                        className="flex-1 h-10 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="submit"
                        disabled={!draft.text.trim()}
                        className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-xs font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>إرسال</span>
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Cohort Contributors Honor Board */}
      <ContributorsHonorBoard contributors={contributors} />
    </div>
  );
}
