import { useState, useEffect, useRef, FormEvent, ChangeEvent } from 'react';
import {
  ShieldCheck,
  Plus,
  Trash2,
  Pin,
  Upload,
  RotateCcw,
  AlertCircle,
  Edit3,
  KeyRound,
  Megaphone,
  FolderPlus,
  CalendarPlus,
  Copy,
  Check,
  BarChart3,
  UserPlus,
  Share2,
  QrCode,
  RefreshCw,
  X,
  Sun,
  Moon,
  Award,
} from 'lucide-react';
import {
  Announcement,
  AnnouncementCategory,
  ContributorBadgeType,
  ContributorHonor,
  ExamEntry,
  HubData,
  MaterialType,
  RepRole,
  RoomInfo,
  ScheduleEntry,
  StudyMaterial,
  Subject,
  WeekDay,
} from '../types/hub';
import {
  buildAnnouncementShareMessage,
  buildMaterialShareMessage,
  CONTRIBUTOR_BADGE_META,
  formatArabicDate,
  formatTime12Ar,
} from '../services/dataService';
import { SlidingTabs } from './SlidingTabs';
import {
  EmptyStateIllustration,
  SectionHeroIllustration,
} from './illustrations/VisualIllustrations';
import { observeScrollReveals } from '../motion/AnimationEngine';
import { spawnMicroConfetti } from '../motion/InteractionHandler';

interface RepPortalViewProps {
  data: HubData;
  activeRoom: RoomInfo;
  repRole: RepRole | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onVerifyPasscode: (code: string) => Promise<boolean>;
  onLock: () => void;
  onAddAnnouncement: (ann: Omit<Announcement, 'id' | 'roomId' | 'createdAt' | 'questions'>) => void;
  onTogglePin: (id: string) => void;
  onDeleteAnnouncement: (id: string) => void;
  onAddSubject: (subj: Omit<Subject, 'id' | 'roomId' | 'updatedAt'>) => void;
  onDeleteSubject: (id: string) => void;
  onAddMaterial: (mat: Omit<StudyMaterial, 'id' | 'roomId' | 'uploadedAt'>) => void;
  onDeleteMaterial: (id: string) => void;
  onSaveScheduleEntry: (entry: Omit<ScheduleEntry, 'id' | 'roomId'>, existingId?: string) => void;
  onDeleteScheduleEntry: (id: string) => void;
  onSaveExamEntry: (entry: Omit<ExamEntry, 'id' | 'roomId'>, existingId?: string) => void;
  onDeleteExamEntry: (id: string) => void;
  onAddContributor: (c: Omit<ContributorHonor, 'id' | 'roomId' | 'awardedAt'>) => void;
  onDeleteContributor: (id: string) => void;
  onGenerateAssistantPasscode: () => Promise<void>;
  onRevokeAssistantPasscode: () => Promise<void>;
  onOpenShareModal: () => void;
  onResetDemoData: () => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

type AdminSection = 'announcements' | 'materials' | 'schedule' | 'honors' | 'settings';

const WEEK_DAY_LABELS: Record<WeekDay, string> = {
  sunday: 'الأحد',
  monday: 'الإثنين',
  tuesday: 'الثلاثاء',
  wednesday: 'الأربعاء',
  thursday: 'الخميس',
};

const MAX_LOCAL_FILE_BYTES = 1.5 * 1024 * 1024; // 1.5 MB safe localStorage cap

export function RepPortalView({
  data,
  activeRoom,
  repRole,
  isDark,
  onToggleTheme,
  onVerifyPasscode,
  onLock,
  onAddAnnouncement,
  onTogglePin,
  onDeleteAnnouncement,
  onAddSubject,
  onDeleteSubject,
  onAddMaterial,
  onDeleteMaterial,
  onSaveScheduleEntry,
  onDeleteScheduleEntry,
  onSaveExamEntry,
  onDeleteExamEntry,
  onAddContributor,
  onDeleteContributor,
  onGenerateAssistantPasscode,
  onRevokeAssistantPasscode,
  onOpenShareModal,
  onResetDemoData,
  onNotify,
}: RepPortalViewProps) {
  const isUnlocked = repRole !== null;
  const isPrimaryRep = repRole === 'rep';
  const isAssistant = repRole === 'assistant';

  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [section, setSection] = useState<AdminSection>(() =>
    repRole === 'assistant' ? 'materials' : 'announcements'
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lastShareMessage, setLastShareMessage] = useState<string | null>(null);
  const portalContainerRef = useRef<HTMLDivElement>(null);

  // Announcement form state
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('general');
  const [annSubjectId, setAnnSubjectId] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(false);
  const [annAttachmentTitle, setAnnAttachmentTitle] = useState('');
  const [annAttachmentUrl, setAnnAttachmentUrl] = useState('');
  const [annAttachmentDataUrl, setAnnAttachmentDataUrl] = useState<string | undefined>(undefined);
  const [annAttachmentSize, setAnnAttachmentSize] = useState<string | undefined>(undefined);

  // Quick Poll builder state
  const [includePoll, setIncludePoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  // Subject form state
  const [subjName, setSubjName] = useState('');
  const [subjCode, setSubjCode] = useState('');
  const [subjInstructor, setSubjInstructor] = useState('');
  const [subjDesc, setSubjDesc] = useState('');

  // Material form state
  const [matSubjectId, setMatSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [matTitle, setMatTitle] = useState('');
  const [matType, setMatType] = useState<MaterialType>('lecture');
  const [matAuthorName, setMatAuthorName] = useState('');
  const [matUrl, setMatUrl] = useState('');
  const [matDataUrl, setMatDataUrl] = useState<string | undefined>(undefined);
  const [matSizeLabel, setMatSizeLabel] = useState('');
  const [matSummaryText, setMatSummaryText] = useState('');

  // Schedule form state
  const [editingSchId, setEditingSchId] = useState<string | undefined>(undefined);
  const [schDay, setSchDay] = useState<WeekDay>('sunday');
  const [schSubjectId, setSchSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [schStart, setSchStart] = useState('09:00');
  const [schEnd, setSchEnd] = useState('11:00');
  const [schHall, setSchHall] = useState('');
  const [schInstructor, setSchInstructor] = useState('');
  const [schType, setSchType] = useState<'نظري' | 'عملي'>('نظري');

  // Exam form state
  const [editingExamId, setEditingExamId] = useState<string | undefined>(undefined);
  const [examSubjectId, setExamSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [examKind, setExamKind] = useState<'exam' | 'deadline'>('exam');
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState('2026-12-01');
  const [examTime, setExamTime] = useState('10:00');
  const [examHall, setExamHall] = useState('');
  const [examNotes, setExamNotes] = useState('');

  // Contributors Honor Board form state
  const [honorStudentName, setHonorStudentName] = useState('');
  const [honorBadgeType, setHonorBadgeType] = useState<ContributorBadgeType>('summaries');
  const [honorReason, setHonorReason] = useState('');

  async function handleUnlockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!pinInput.trim()) {
      setPinError('يرجى إدخال رمز الدخول.');
      return;
    }
    const ok = await onVerifyPasscode(pinInput);
    if (ok) {
      setPinInput('');
      setPinError('');
    } else {
      setPinError('رمز المرور غير صحيح.');
    }
  }

  function handlePdfFilePick(
    e: ChangeEvent<HTMLInputElement>,
    target: 'announcement' | 'material'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_LOCAL_FILE_BYTES) {
      onNotify(
        'حجم الملف يتجاوز 1.5 ميغابايت للتخزين المحلي؛ يمكنك وضع رابط Google Drive أو Telegram بدلاً من ذلك.',
        'error'
      );
      e.target.value = '';
      return;
    }
    const sizeKb = Math.round(file.size / 1024);
    const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : undefined;
      if (!result) return;
      if (target === 'announcement') {
        setAnnAttachmentDataUrl(result);
        setAnnAttachmentSize(sizeLabel);
        if (!annAttachmentTitle) setAnnAttachmentTitle(file.name);
      } else {
        setMatDataUrl(result);
        setMatSizeLabel(sizeLabel);
        if (!matTitle) setMatTitle(file.name.replace(/\.pdf$/i, ''));
      }
      onNotify('تم تجهيز ملف PDF للرفع بنجاح.');
    };
    reader.readAsDataURL(file);
  }

  function handleAnnouncementSubmit(e: FormEvent) {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) {
      onNotify('يرجى كتابة عنوان التبليغ وتفاصيله.', 'error');
      return;
    }

    let builtPoll: Announcement['poll'] | undefined = undefined;
    if (includePoll) {
      const cleanedOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!pollQuestion.trim() || cleanedOptions.length < 2) {
        onNotify('يرجى كتابة سؤال الاستبيان وخيارين على الأقل.', 'error');
        return;
      }
      builtPoll = {
        question: pollQuestion.trim(),
        options: cleanedOptions.map((text, idx) => ({
          id: `opt-${Date.now()}-${idx}`,
          text,
          votes: 0,
        })),
      };
    }

    const hasAttachment = Boolean(annAttachmentTitle.trim() || annAttachmentUrl.trim() || annAttachmentDataUrl);
    const attachmentObj = hasAttachment
      ? {
          title: annAttachmentTitle.trim() || 'ملف مرفق',
          url: annAttachmentUrl.trim() || '#',
          fileType: (annAttachmentDataUrl
            ? 'pdf'
            : annAttachmentUrl.trim().toLowerCase().endsWith('.pdf')
            ? 'pdf'
            : 'link') as 'pdf' | 'link',
          sizeLabel: annAttachmentSize,
          dataUrl: annAttachmentDataUrl,
        }
      : undefined;

    const payload: Omit<Announcement, 'id' | 'roomId' | 'createdAt' | 'questions'> = {
      title: annTitle.trim(),
      body: annBody.trim(),
      category: annCategory,
      isPinned: annPinned,
      author: `${data.meta.repName} (ممثل الدفعة)`,
      subjectId: annSubjectId || undefined,
      attachment: attachmentObj,
      acknowledgedCount: annCategory === 'urgent' ? 0 : undefined,
      poll: builtPoll,
    };

    onAddAnnouncement(payload);

    const subjName = annSubjectId
      ? data.subjects.find((s) => s.id === annSubjectId)?.name
      : undefined;
    setLastShareMessage(
      buildAnnouncementShareMessage(
        {
          ...payload,
          id: 'preview',
          roomId: activeRoom.roomId,
          createdAt: new Date().toISOString(),
          questions: [],
        },
        activeRoom,
        subjName
      )
    );

    setAnnTitle('');
    setAnnBody('');
    setAnnPinned(false);
    setAnnAttachmentTitle('');
    setAnnAttachmentUrl('');
    setAnnAttachmentDataUrl(undefined);
    setAnnAttachmentSize(undefined);
    setIncludePoll(false);
    setPollQuestion('');
    setPollOptions(['', '']);
  }

  function handleSubjectSubmit(e: FormEvent) {
    e.preventDefault();
    if (!subjName.trim() || !subjCode.trim() || !subjInstructor.trim()) {
      onNotify('يرجى إكمال اسم المادة، الرمز، واسم التدريسي.', 'error');
      return;
    }
    onAddSubject({
      name: subjName.trim(),
      code: subjCode.trim().toUpperCase(),
      instructor: subjInstructor.trim(),
      term: 'الفصل الأول',
      description: subjDesc.trim() || 'مادة دراسية معتمدة ضمن منهاج الدفعة.',
    });
    setSubjName('');
    setSubjCode('');
    setSubjInstructor('');
    setSubjDesc('');
  }

  function handleMaterialSubmit(e: FormEvent) {
    e.preventDefault();
    const chosenSubject = matSubjectId || data.subjects[0]?.id;
    if (!chosenSubject) {
      onNotify('أضف مادة دراسية أولاً قبل رفع الملازم.', 'error');
      return;
    }
    if (!matTitle.trim()) {
      onNotify('يرجى إدخال عنوان الملزمة أو الملف.', 'error');
      return;
    }
    const sections = matSummaryText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const matPayload: Omit<StudyMaterial, 'id' | 'roomId' | 'uploadedAt'> = {
      subjectId: chosenSubject,
      title: matTitle.trim(),
      type: matType,
      authorName: matAuthorName.trim() || undefined,
      sizeLabel: matSizeLabel.trim() || (matUrl.trim() ? 'رابط خارجي' : '1.0 MB'),
      fileFormat: matDataUrl || !matUrl.trim() ? 'PDF' : 'LINK',
      url: matUrl.trim() || undefined,
      dataUrl: matDataUrl,
      previewSections: sections.length > 0 ? sections : undefined,
    };

    onAddMaterial(matPayload);

    const subjName = data.subjects.find((s) => s.id === chosenSubject)?.name;
    setLastShareMessage(
      buildMaterialShareMessage(
        {
          ...matPayload,
          id: 'preview',
          roomId: activeRoom.roomId,
          uploadedAt: new Date().toISOString().slice(0, 10),
        },
        activeRoom,
        subjName
      )
    );

    setMatTitle('');
    setMatAuthorName('');
    setMatUrl('');
    setMatDataUrl(undefined);
    setMatSizeLabel('');
    setMatSummaryText('');
  }

  function handleScheduleSubmit(e: FormEvent) {
    e.preventDefault();
    const subj = data.subjects.find((s) => s.id === schSubjectId) ?? data.subjects[0];
    if (!subj || !schHall.trim()) {
      onNotify('يرجى تحديد المادة ورقم القاعة/المختبر.', 'error');
      return;
    }
    onSaveScheduleEntry(
      {
        day: schDay,
        subjectId: subj.id,
        subjectName: subj.name,
        startTime: schStart,
        endTime: schEnd,
        hall: schHall.trim(),
        instructor: schInstructor.trim() || subj.instructor,
        sessionType: schType,
      },
      editingSchId
    );
    setEditingSchId(undefined);
    setSchHall('');
    setSchInstructor('');
  }

  function startEditSchedule(entry: ScheduleEntry) {
    setEditingSchId(entry.id);
    setSchDay(entry.day);
    setSchSubjectId(entry.subjectId);
    setSchStart(entry.startTime);
    setSchEnd(entry.endTime);
    setSchHall(entry.hall);
    setSchInstructor(entry.instructor);
    setSchType(entry.sessionType);
  }

  function handleExamSubmit(e: FormEvent) {
    e.preventDefault();
    const subj = data.subjects.find((s) => s.id === examSubjectId) ?? data.subjects[0];
    if (!subj || !examTitle.trim() || !examHall.trim()) {
      onNotify('يرجى إدخال عنوان الامتحان/الموعد والمكان.', 'error');
      return;
    }
    onSaveExamEntry(
      {
        subjectId: subj.id,
        subjectName: subj.name,
        title: examTitle.trim(),
        date: examDate,
        time: examTime,
        hall: examHall.trim(),
        notes: examNotes.trim(),
        kind: examKind,
      },
      editingExamId
    );
    setEditingExamId(undefined);
    setExamTitle('');
    setExamHall('');
    setExamNotes('');
  }

  function startEditExam(exam: ExamEntry) {
    setEditingExamId(exam.id);
    setExamSubjectId(exam.subjectId);
    setExamKind(exam.kind);
    setExamTitle(exam.title);
    setExamDate(exam.date);
    setExamTime(exam.time);
    setExamHall(exam.hall);
    setExamNotes(exam.notes);
  }

  function handleHonorSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!honorStudentName.trim()) {
      onNotify('يرجى إدخال اسم الطالب المساهم.', 'error');
      return;
    }
    onAddContributor({
      studentName: honorStudentName.trim(),
      badgeType: honorBadgeType,
      reason: honorReason.trim() || CONTRIBUTOR_BADGE_META[honorBadgeType].label,
    });
    const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
    if (submitBtn instanceof HTMLElement) {
      spawnMicroConfetti(submitBtn);
    }
    setHonorStudentName('');
    setHonorReason('');
  }

  if (!isUnlocked) {
    return (
      <div className="py-4">
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-6 p-6 sm:p-7 space-y-5 flex flex-col justify-center">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">بوابة الممثل والمساعدين</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {activeRoom.roomName} ({activeRoom.roomCode})
                </p>
              </div>
            </div>

            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <div>
                <label htmlFor="portal-pin" className="block text-xs font-medium text-[var(--text-primary)] mb-2">
                  أدخل رمز الممثل أو رمز المساعد الخاص بهذه الغرفة
                </label>
                <input
                  id="portal-pin"
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (pinError) setPinError('');
                  }}
                  placeholder="••••"
                  dir="ltr"
                  className="w-full h-12 px-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-center text-lg font-mono tracking-[0.35em] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/50 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              {pinError && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-primary)] bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 text-[var(--urgent)] shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}

              {activeRoom.isDemo && (
                <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5">
                  رمز الدخول التجريبي لهذه الغرفة:{' '}
                  <span className="font-mono font-semibold text-[var(--accent)] tabular-nums" dir="ltr">
                    {activeRoom.repPasscode}
                  </span>
                </p>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
              >
                فتح لوحة التحكم
              </button>
            </form>
          </div>

          <div className="md:col-span-6 bg-[var(--bg-inset)] border-t md:border-t-0 md:border-r border-[var(--border-subtle)] p-6 flex flex-col items-center justify-center gap-2 min-h-[210px]">
            <SectionHeroIllustration
              variant="rep"
              className="w-full h-full max-w-[260px] max-h-[176px]"
            />
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              إدارة آمنة ومعزولة لبيانات الغرفة
            </span>
          </div>
        </div>
      </div>
    );
  }

  async function copyWithFeedback(text: string, key: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(message);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي.', 'error');
    }
  }

  const availableTabs: { id: AdminSection; label: string; icon: typeof Megaphone }[] = isPrimaryRep
    ? [
        { id: 'announcements', label: 'نشر تبليغ', icon: Megaphone },
        { id: 'materials', label: 'المواد والملازم', icon: FolderPlus },
        { id: 'schedule', label: 'الجدول والامتحانات', icon: CalendarPlus },
        { id: 'honors', label: 'لوحة الشرف', icon: Award },
        { id: 'settings', label: 'المساعدون والمظهر', icon: UserPlus },
      ]
    : [
        { id: 'materials', label: 'المواد والملازم', icon: FolderPlus },
        { id: 'schedule', label: 'الجدول والامتحانات', icon: CalendarPlus },
      ];

  const effectiveSection: AdminSection =
    isAssistant &&
    (section === 'announcements' || section === 'honors' || section === 'settings')
      ? 'materials'
      : section;

  useEffect(() => {
    if (!portalContainerRef.current) return;
    return observeScrollReveals(portalContainerRef.current);
  }, [isUnlocked, effectiveSection]);

  return (
    <div ref={portalContainerRef} className="space-y-6">
      {/* Rep Header & Sub-Navigation */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isPrimaryRep
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                  : 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--urgent)]'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {isPrimaryRep ? 'لوحة إدارة ممثل الغرفة' : 'لوحة مساعد ممثل الغرفة'}
                </h2>
                <span
                  className={`text-[11px] font-semibold ${
                    isPrimaryRep ? 'text-[var(--accent)]' : 'text-[var(--urgent)]'
                  }`}
                >
                  {isPrimaryRep ? '· صلاحيات كاملة' : '· صلاحيات محدودة (الملازم والجدول فقط)'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5">
                <span>{data.meta.repName}</span>
                <span aria-hidden="true">·</span>
                <span>{activeRoom.roomName}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    copyWithFeedback(
                      activeRoom.roomCode,
                      'header-code',
                      'تم نسخ رمز الغرفة لمشاركته مع الطلبة.'
                    )
                  }
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:opacity-80 font-mono font-semibold cursor-pointer"
                  dir="ltr"
                  title="نسخ رمز الغرفة"
                >
                  {copiedKey === 'header-code' ? (
                    <Check className="w-3 h-3 text-[var(--success)]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{activeRoom.roomCode}</span>
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLock}
            className="px-3.5 py-2 min-h-[38px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl transition-colors whitespace-nowrap self-start sm:self-center cursor-pointer"
          >
            قفل الجلسة
          </button>
        </div>

        <SlidingTabs
          items={availableTabs}
          value={effectiveSection}
          onChange={setSection}
          ariaLabel="أقسام إدارة الممثل"
          surfaceClassName="bg-[var(--bg-inset)] border border-[var(--border-subtle)]"
        />
      </div>

      {/* Ready-to-Share Confirmation Banner right after publishing announcement or material */}
      {lastShareMessage && (
        <div className="bg-[var(--accent-soft)] border border-[var(--accent-border)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[var(--text-primary)]">
            <Share2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>جاهز للنشر في تيليكرام أو واتساب مع رابط الغرفة المباشر:</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                copyWithFeedback(
                  lastShareMessage,
                  'last-share',
                  'تم نسخ الرسالة المنسقة مع الرابط المباشر.'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
            >
              {copiedKey === 'last-share' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>نسخ كرسالة جاهزة للمشاركة</span>
            </button>
            <button
              type="button"
              onClick={() => setLastShareMessage(null)}
              aria-label="إخفاء"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 1: Announcements Publisher & Manager (Primary Rep Only) */}
      {effectiveSection === 'announcements' && isPrimaryRep && (
        <div className="space-y-6">
          <form
            data-reveal=""
            onSubmit={handleAnnouncementSubmit}
            className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--text-primary)]">نشر تبليغ جديد للدفعة</h3>

            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                عنوان التبليغ
              </label>
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="مثال: تغيير موعد محاضرة قواعد البيانات ليوم غد..."
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  التصنيف
                </label>
                <select
                  value={annCategory}
                  onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="urgent">عاجل</option>
                  <option value="lecture">محاضرات</option>
                  <option value="exam">امتحانات</option>
                  <option value="general">عام</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  المادة المرتبطة (اختياري)
                </label>
                <select
                  value={annSubjectId}
                  onChange={(e) => setAnnSubjectId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="">تبليغ عام للدفعة</option>
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                نص التبليغ
              </label>
              <textarea
                rows={4}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="اكتب كافة التفاصيل، القاعة، والتوقيت بوضوح..."
                className="w-full p-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)] leading-[1.75]"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[var(--text-primary)]">إرفاق PDF أو رابط (اختياري)</span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs text-[var(--text-primary)] cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>رفع ملف PDF</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => handlePdfFilePick(e, 'announcement')}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={annAttachmentTitle}
                  onChange={(e) => setAnnAttachmentTitle(e.target.value)}
                  placeholder="اسم المرفق (اختياري)"
                  className="h-10 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="url"
                  value={annAttachmentUrl}
                  onChange={(e) => setAnnAttachmentUrl(e.target.value)}
                  placeholder="أو رابط خارجي https://..."
                  dir="ltr"
                  className="h-10 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              {annAttachmentDataUrl && (
                <p className="text-xs text-[var(--accent)]">
                  تم إرفاق الملف: {annAttachmentTitle} ({annAttachmentSize})
                </p>
              )}
            </div>

            {/* Quick Poll Builder Toggle */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePoll}
                  onChange={(e) => setIncludePoll(e.target.checked)}
                  className="w-4 h-4 rounded accent-[var(--accent)]"
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <BarChart3 className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>إرفاق استبيان سريع (تصويت للطلبة)</span>
                </span>
              </label>

              {includePoll && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="سؤال التصويت (مثال: ما الوقت الأنسب لموعد الكويز؟)"
                    className="w-full h-10 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                  <div className="space-y-2">
                    {pollOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            setPollOptions((prev) =>
                              prev.map((item, i) => (i === idx ? e.target.value : item))
                            )
                          }
                          placeholder={`الخيار ${idx + 1}`}
                          className="flex-1 h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="حذف الخيار"
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {pollOptions.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => [...prev, ''])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:opacity-80 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة خيار آخر</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer py-1">
              <input
                type="checkbox"
                checked={annPinned}
                onChange={(e) => setAnnPinned(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--urgent)]"
              />
              <span className="text-sm text-[var(--text-primary)]">
                تثبيت التبليغ في شريط التنبيهات العاجلة أعلى الصفحة
              </span>
            </label>

            <button
              type="submit"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>نشر التبليغ</span>
            </button>
          </form>

          {/* Existing Announcements List */}
          <div data-reveal="" className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              التبليغات المنشورة ({data.announcements.length})
            </h3>
            <div className="divide-y divide-[var(--border-subtle)] max-h-[460px] overflow-y-auto">
              {data.announcements.map((ann) => {
                const subjName = ann.subjectId
                  ? data.subjects.find((s) => s.id === ann.subjectId)?.name
                  : undefined;
                return (
                  <div key={ann.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-[var(--text-primary)] line-clamp-1">{ann.title}</p>
                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {ann.isPinned ? 'مثبت · ' : ''}
                        {formatArabicDate(ann.createdAt)} · {ann.questions.length} استفسار
                        {ann.category === 'urgent' ? ` · ${ann.acknowledgedCount ?? 0} تأكيد وصول` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          copyWithFeedback(
                            buildAnnouncementShareMessage(ann, activeRoom, subjName),
                            `share-ann-${ann.id}`,
                            'تم نسخ التبليغ جاهزاً للمشاركة.'
                          )
                        }
                        title="نسخ للمشاركة"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {copiedKey === `share-ann-${ann.id}` ? (
                          <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePin(ann.id)}
                        title={ann.isPinned ? 'إلغاء التثبيت' : 'تثبيت'}
                        className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border cursor-pointer ${
                          ann.isPinned
                            ? 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--urgent)]'
                            : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnouncement(ann.id)}
                        title="حذف"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Subjects & Study Materials */}
      {effectiveSection === 'materials' && (
        <div className="space-y-6">
          {/* Upload / Link Material Form */}
          <form
            onSubmit={handleMaterialSubmit}
            className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--text-primary)]">إضافة ملزمة أو ملف PDF</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">المادة</label>
                <select
                  value={matSubjectId}
                  onChange={(e) => setMatSubjectId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                >
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">النوع</label>
                <select
                  value={matType}
                  onChange={(e) => setMatType(e.target.value as MaterialType)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="lecture">ملزمة محاضرة</option>
                  <option value="summary">ملخص</option>
                  <option value="exam_bank">بنك أسئلة</option>
                  <option value="lab">مختبر / واجب</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  عنوان الملف
                </label>
                <input
                  type="text"
                  value={matTitle}
                  onChange={(e) => setMatTitle(e.target.value)}
                  placeholder="مثال: المحاضرة 7 — الخوارزميات الجشعة"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  إعداد / مساهمة الطالب (اختياري)
                </label>
                <input
                  type="text"
                  value={matAuthorName}
                  onChange={(e) => setMatAuthorName(e.target.value)}
                  placeholder="مثال: زينب علي (لتظهر شارة الشرف تلقائياً)"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-secondary)]">اختر ملف PDF من جهازك أو أضف رابطاً</span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs text-[var(--text-primary)] cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>اختيار PDF</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => handlePdfFilePick(e, 'material')}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="url"
                  value={matUrl}
                  onChange={(e) => setMatUrl(e.target.value)}
                  placeholder="رابط الملف https://..."
                  dir="ltr"
                  className="sm:col-span-2 h-10 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="text"
                  value={matSizeLabel}
                  onChange={(e) => setMatSizeLabel(e.target.value)}
                  placeholder="الحجم (مثال 1.4 MB)"
                  dir="ltr"
                  className="h-10 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              {matDataUrl && (
                <p className="text-xs text-[var(--accent)]">ملف PDF جاهز للرفع ({matSizeLabel})</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                محاور الملف للمعاينة السريعة (سطر لكل محور — اختياري)
              </label>
              <textarea
                rows={3}
                value={matSummaryText}
                onChange={(e) => setMatSummaryText(e.target.value)}
                placeholder="مقدمة في المفهوم&#10;أمثلة تطبيقية محلولة"
                className="w-full p-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)] leading-relaxed"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة الملف للمادة</span>
            </button>
          </form>

          {/* Add New Subject Form */}
          <form
            onSubmit={handleSubjectSubmit}
            className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--text-primary)]">إضافة مادة دراسية جديدة</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  اسم المادة
                </label>
                <input
                  type="text"
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  placeholder="مثال: أمن المعلومات"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  رمز المادة
                </label>
                <input
                  type="text"
                  value={subjCode}
                  onChange={(e) => setSubjCode(e.target.value)}
                  placeholder="CS320"
                  dir="ltr"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                أستاذ المادة
              </label>
              <input
                type="text"
                value={subjInstructor}
                onChange={(e) => setSubjInstructor(e.target.value)}
                placeholder="مثال: د. مهند العزاوي"
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                وصف مختصر للمنهاج
              </label>
              <textarea
                rows={2}
                value={subjDesc}
                onChange={(e) => setSubjDesc(e.target.value)}
                placeholder="التشفير المتناظر، التوقيع الرقمي، وأمن الشبكات..."
                className="w-full p-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] text-sm font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة المادة</span>
            </button>

            {/* Existing Subjects & Materials Summary */}
            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
              <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                المواد المسجلة ({data.subjects.length}) والملفات ({data.materials.length})
              </h4>
              <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {data.subjects.map((s) => {
                  const count = data.materials.filter((m) => m.subjectId === s.id).length;
                  return (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--text-primary)]">{s.name}</span>
                        <span className="text-[var(--text-secondary)] mr-2 tabular-nums">({count} ملف)</span>
                      </div>
                      {isPrimaryRep && (
                        <button
                          type="button"
                          onClick={() => onDeleteSubject(s.id)}
                          title="حذف المادة وملفاتها"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </form>

          {/* Manage Individual Files */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              إدارة الملفات المرفوعة ({data.materials.length})
            </h3>
            <div className="divide-y divide-[var(--border-subtle)] max-h-72 overflow-y-auto">
              {data.materials.map((m) => {
                const subjName = data.subjects.find((s) => s.id === m.subjectId)?.name ?? '';
                return (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">{m.title}</p>
                      <p className="text-[var(--text-secondary)] tabular-nums">
                        {subjName} · {formatArabicDate(m.uploadedAt)} · {m.sizeLabel}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          copyWithFeedback(
                            buildMaterialShareMessage(m, activeRoom, subjName),
                            `share-mat-${m.id}`,
                            'تم نسخ رسالة مشاركة الملف.'
                          )
                        }
                        title="نسخ للمشاركة"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {copiedKey === `share-mat-${m.id}` ? (
                          <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {isPrimaryRep && (
                        <button
                          type="button"
                          onClick={() => onDeleteMaterial(m.id)}
                          title="حذف الملف"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Weekly Schedule & Exams */}
      {effectiveSection === 'schedule' && (
        <div className="space-y-6">
          {/* Schedule Form & List */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-5">
            <form onSubmit={handleScheduleSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {editingSchId ? 'تعديل حصة في الجدول' : 'إضافة حصة إلى الجدول الأسبوعي'}
                </h3>
                {editingSchId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSchId(undefined);
                      setSchHall('');
                      setSchInstructor('');
                    }}
                    className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">اليوم</label>
                  <select
                    value={schDay}
                    onChange={(e) => setSchDay(e.target.value as WeekDay)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {Object.entries(WEEK_DAY_LABELS).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">المادة</label>
                  <select
                    value={schSubjectId}
                    onChange={(e) => setSchSubjectId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {data.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">من</label>
                  <input
                    type="time"
                    value={schStart}
                    onChange={(e) => setSchStart(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">إلى</label>
                  <input
                    type="time"
                    value={schEnd}
                    onChange={(e) => setSchEnd(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">النوع</label>
                  <select
                    value={schType}
                    onChange={(e) => setSchType(e.target.value as 'نظري' | 'عملي')}
                    className="w-full h-10 px-2.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    <option value="نظري">نظري</option>
                    <option value="عملي">عملي</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={schHall}
                  onChange={(e) => setSchHall(e.target.value)}
                  placeholder="القاعة / المختبر (مثال: قاعة 104)"
                  className="h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="text"
                  value={schInstructor}
                  onChange={(e) => setSchInstructor(e.target.value)}
                  placeholder="التدريسي (اختياري)"
                  className="h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{editingSchId ? 'حفظ التعديلات' : 'إضافة للجدول'}</span>
              </button>
            </form>

            <div className="pt-4 border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] max-h-64 overflow-y-auto">
              {data.schedule.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text-primary)] truncate">
                      {WEEK_DAY_LABELS[item.day]} · {item.subjectName}
                    </p>
                    <p className="text-[var(--text-secondary)] tabular-nums">
                      {formatTime12Ar(item.startTime)} — {item.hall}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditSchedule(item)}
                      title="تعديل"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {isPrimaryRep && (
                      <button
                        type="button"
                        onClick={() => onDeleteScheduleEntry(item.id)}
                        title="حذف"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Exam / Deadline Form & List */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-5">
            <form onSubmit={handleExamSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {editingExamId ? 'تعديل موعد امتحان / تسليم' : 'إضافة امتحان أو موعد تسليم'}
                </h3>
                {editingExamId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExamId(undefined);
                      setExamTitle('');
                      setExamHall('');
                      setExamNotes('');
                    }}
                    className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">المادة</label>
                  <select
                    value={examSubjectId}
                    onChange={(e) => setExamSubjectId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {data.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">النوع</label>
                  <select
                    value={examKind}
                    onChange={(e) => setExamKind(e.target.value as 'exam' | 'deadline')}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    <option value="exam">امتحان</option>
                    <option value="deadline">موعد تسليم واجب / مشروع</option>
                  </select>
                </div>
              </div>

              <input
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="عنوان الامتحان (مثال: امتحان الشهر الأول)"
                className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="time"
                  value={examTime}
                  onChange={(e) => setExamTime(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="text"
                  value={examHall}
                  onChange={(e) => setExamHall(e.target.value)}
                  placeholder="القاعة / المكان"
                  className="h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <input
                type="text"
                value={examNotes}
                onChange={(e) => setExamNotes(e.target.value)}
                placeholder="ملاحظات أو المادة الداخلة في الامتحان (اختياري)"
                className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
              />

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{editingExamId ? 'حفظ التعديلات' : 'إضافة الموعد'}</span>
              </button>
            </form>

            <div className="pt-4 border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] max-h-64 overflow-y-auto">
              {data.exams.map((ex) => (
                <div key={ex.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text-primary)] truncate">
                      {ex.subjectName} · {ex.title}
                    </p>
                    <p className="text-[var(--text-secondary)] tabular-nums">
                      {formatArabicDate(ex.date)} · {formatTime12Ar(ex.time)} · {ex.hall}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditExam(ex)}
                      title="تعديل"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {isPrimaryRep && (
                      <button
                        type="button"
                        onClick={() => onDeleteExamEntry(ex.id)}
                        title="حذف"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Contributors Honor Board Manager (Primary Rep Only) */}
      {effectiveSection === 'honors' && isPrimaryRep && (
        <div className="space-y-6">
          <form
            data-reveal=""
            onSubmit={handleHonorSubmit}
            className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  تكريم طالب في لوحة شرف الشعبة
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  تظهر الشارة تلقائياً بجانب اسم الطالب عندما ينشر ملخصاً أو يشارك سؤالاً أو ملاحظة داخل هذه الغرفة.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  اسم الطالب المساهم
                </label>
                <input
                  type="text"
                  value={honorStudentName}
                  onChange={(e) => setHonorStudentName(e.target.value)}
                  placeholder="مثال: زينب علي"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  نوع شارة المساهمة
                </label>
                <select
                  value={honorBadgeType}
                  onChange={(e) => setHonorBadgeType(e.target.value as ContributorBadgeType)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                >
                  {(Object.keys(CONTRIBUTOR_BADGE_META) as ContributorBadgeType[]).map((key) => (
                    <option key={key} value={key}>
                      {CONTRIBUTOR_BADGE_META[key].emoji} {CONTRIBUTOR_BADGE_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                سبب التكريم أو المساهمة المميزة
              </label>
              <input
                type="text"
                value={honorReason}
                onChange={(e) => setHonorReason(e.target.value)}
                placeholder="مثال: إعداد ملخصات شاملة ومساعدة الطلبة قبل الامتحان"
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <button
              type="submit"
              className="btn-tactile inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>منح الشارة وإضافة للوحة الشرف</span>
            </button>
          </form>

          {/* Current Honored Contributors List */}
          <div
            data-reveal=""
            className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              المكرمون حالياً في الغرفة ({(data.contributors ?? []).length})
            </h3>
            {(data.contributors ?? []).length === 0 ? (
              <EmptyStateIllustration
                variant="honors"
                title="لم يتم تكريم أي طالب في هذه الغرفة بعد"
                description="استخدم النموذج أعلاه لمنح أول شارة تقدير لأحد الطلبة المتعاونين في الشعبة."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {(data.contributors ?? []).map((item) => {
                  const meta = CONTRIBUTOR_BADGE_META[item.badgeType];
                  return (
                    <div
                      key={item.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {item.studentName}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)]">
                            <span aria-hidden="true">{meta.emoji}</span>
                            <span>{meta.label}</span>
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">{item.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteContributor(item.id)}
                        title="إزالة من لوحة الشرف"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 5: Assistants, Room Codes & Theme Settings (Primary Rep Only) */}
      {effectiveSection === 'settings' && isPrimaryRep && (
        <div className="space-y-6">
          {/* Theme Mode Selector Card */}
          <div data-reveal="" className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                {isDark ? (
                  <Moon key="moon" className="w-5 h-5 theme-icon-pop" />
                ) : (
                  <Sun key="sun" className="w-5 h-5 theme-icon-pop" />
                )}
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">مظهر القراءة العام</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  {isDark
                    ? 'الوضع الليلي المريح مفعّل حالياً؛ يُحفظ اختيارك تلقائياً على هذا الجهاز.'
                    : 'الوضع الفاتح الورقي (#F8F7F4) مفعّل حالياً لقراءة طويلة مريحة للعين.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              className="btn-tactile inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
              <span>{isDark ? 'التبديل إلى الوضع الفاتح الورقي' : 'التبديل إلى الوضع الليلي'}</span>
            </button>
          </div>

          {/* Assistant Co-Admin Passcode Manager */}
          <div data-reveal="" className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--urgent-soft)] border border-[var(--urgent-border)] flex items-center justify-center text-[var(--urgent)] shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  نظام المساعدين (صلاحيات محدودة)
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  يسمح رمز المساعد بإضافة المواد والملازم وتحديث الجدول والامتحانات فقط، دون القدرة على حذف التبليغات أو تغيير رموز الغرفة.
                </p>
              </div>
            </div>

            {activeRoom.assistantPasscode ? (
              <div className="bg-[var(--bg-inset)] border border-[var(--urgent-border)] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--urgent)]">رمز المساعد النشط</span>
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback(
                        activeRoom.assistantPasscode ?? '',
                        'assistant-pass',
                        'تم نسخ رمز المساعد.'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--urgent-border)] text-xs text-[var(--text-primary)] cursor-pointer"
                  >
                    {copiedKey === 'assistant-pass' ? (
                      <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[var(--urgent)]" />
                    )}
                    <span>نسخ</span>
                  </button>
                </div>

                <p
                  className="text-2xl font-bold font-mono tracking-[0.25em] text-[var(--urgent)] tabular-nums select-all"
                  dir="ltr"
                >
                  {activeRoom.assistantPasscode}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={onGenerateAssistantPasscode}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>توليد رمز جديد</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRevokeAssistantPasscode}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs font-semibold text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إلغاء رمز المساعد</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-3">
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  لم يتم توليد رمز مساعد لهذه الغرفة بعد. يمكنك توليد رمز ومشاركته مع نائب ممثل الدفعة أو مسؤول الملازم.
                </p>
                <button
                  type="button"
                  onClick={onGenerateAssistantPasscode}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>توليد رمز مساعد للغرفة</span>
                </button>
              </div>
            )}
          </div>

          {/* Room Identity & QR Share Card */}
          <div data-reveal="" className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">رموز الغرفة والمشاركة السريعة</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  شارك رمز الغرفة أو رمز QR ليتمكن الطلبة من الدخول المباشر وحفظ الغرفة تلقائياً.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>رمز الغرفة للطلاب</span>
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback(activeRoom.roomCode, 'settings-code', 'تم نسخ رمز الغرفة.')
                    }
                    className="text-[var(--accent)] font-semibold hover:opacity-80 cursor-pointer"
                  >
                    {copiedKey === 'settings-code' ? 'نُسخ' : 'نسخ'}
                  </button>
                </div>
                <p className="text-base font-bold font-mono text-[var(--accent)] tabular-nums" dir="ltr">
                  {activeRoom.roomCode}
                </p>
              </div>

              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>الرمز السري للممثل</span>
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback(
                        activeRoom.repPasscode,
                        'settings-rep-pass',
                        'تم نسخ الرمز السري للممثل.'
                      )
                    }
                    className="text-[var(--accent)] font-semibold hover:opacity-80 cursor-pointer"
                  >
                    {copiedKey === 'settings-rep-pass' ? 'نُسخ' : 'نسخ'}
                  </button>
                </div>
                <p className="text-base font-bold font-mono text-[var(--text-primary)] tabular-nums" dir="ltr">
                  {activeRoom.repPasscode}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenShareModal}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] transition-opacity cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>فتح نافذة رمز QR والرابط المباشر</span>
            </button>
          </div>
        </div>
      )}

      {/* Local Data Reset Utility (Primary Rep Only) */}
      {isPrimaryRep && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[var(--text-secondary)]">
            تُحفظ بيانات الغرفة محلياً وتدعم التصفح دون إنترنت (PWA) مع عزل تام حسب معرّف الغرفة.
          </div>
          {confirmReset ? (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-[var(--urgent)]">تأكيد استعادة البيانات التجريبية؟</span>
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer"
              >
                نعم، استعادة
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0 self-start sm:self-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة البيانات الافتراضية</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
