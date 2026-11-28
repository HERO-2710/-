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
  Clock,
  ClipboardList,
  Building2,
  Users,
} from 'lucide-react';
import {
  ActivityLogEntry,
  Announcement,
  AnnouncementCategory,
  AuthenticatedRoomSession,
  ContributorBadgeType,
  ContributorHonor,
  ExamEntry,
  HubData,
  MaterialType,
  RepRole,
  RoomInfo,
  RoomMember,
  RoomRole,
  ScheduleEntry,
  SemesterTerm,
  StudyMaterial,
  Subject,
  WeekDay,
} from '../types/hub';
import {
  buildAnnouncementShareMessage,
  buildMaterialShareMessage,
  CONTRIBUTOR_BADGE_META,
  fetchRoomActivityLogs,
  fetchRoomMembers,
  formatArabicDate,
  formatRelativeTime,
  formatRoomExpiration,
  formatTime12Ar,
  getProgramLabel,
  getSemesterLabel,
  MATERIAL_CATEGORY_META,
  normalizeMemberName,
  resolveSubjectSemester,
} from '../services/dataService';
import { SlidingTabs } from './SlidingTabs';
import { CohortRosterView } from './CohortRosterView';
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
  roomSession?: AuthenticatedRoomSession | null;
  members?: RoomMember[];
  memberCount?: number;
  initialSection?: AdminSection;
  isDark: boolean;
  onToggleTheme: () => void;
  onVerifyPasscode: (
    code: string,
    role?: RoomRole,
    displayName?: string
  ) => Promise<boolean>;
  onLock: () => void;
  onAddAnnouncement: (ann: Omit<Announcement, 'id' | 'roomId' | 'createdAt' | 'questions'>) => void;
  onTogglePin: (id: string) => void;
  onDeleteAnnouncement: (id: string) => void;
  onAddSubject: (subj: Omit<Subject, 'id' | 'roomId' | 'updatedAt'>) => void;
  onDeleteSubject: (id: string) => void;
  onAddMaterial: (mat: Omit<StudyMaterial, 'id' | 'roomId' | 'uploadedAt'>) => void;
  onAddMaterialWithSubject?: (payload: {
    semester: SemesterTerm;
    subjectName: string;
    material: Omit<StudyMaterial, 'id' | 'roomId' | 'uploadedAt' | 'subjectId'>;
  }) => void;
  onDeleteMaterial: (id: string) => void;
  onSaveScheduleEntry: (entry: Omit<ScheduleEntry, 'id' | 'roomId'>, existingId?: string) => void;
  onDeleteScheduleEntry: (id: string) => void;
  onSaveExamEntry: (entry: Omit<ExamEntry, 'id' | 'roomId'>, existingId?: string) => void;
  onDeleteExamEntry: (id: string) => void;
  onAddContributor: (c: Omit<ContributorHonor, 'id' | 'roomId' | 'awardedAt'>) => void;
  onDeleteContributor: (id: string) => void;
  onRemoveMember?: (memberId: string) => Promise<void> | void;
  onRefreshMembers?: () => Promise<void> | void;
  onRegenerateStudentCode: () => Promise<void>;
  onGenerateAssistantPasscode: () => Promise<void>;
  onRevokeAssistantPasscode: () => Promise<void>;
  onOpenShareModal: () => void;
  onResetDemoData: () => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

export type AdminSection =
  | 'announcements'
  | 'materials'
  | 'schedule'
  | 'roster'
  | 'honors'
  | 'oversight'
  | 'settings';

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
  roomSession,
  members,
  memberCount,
  initialSection,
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
  onAddMaterialWithSubject,
  onDeleteMaterial,
  onSaveScheduleEntry,
  onDeleteScheduleEntry,
  onSaveExamEntry,
  onDeleteExamEntry,
  onAddContributor,
  onDeleteContributor,
  onRemoveMember,
  onRefreshMembers,
  onRegenerateStudentCode,
  onGenerateAssistantPasscode,
  onRevokeAssistantPasscode,
  onOpenShareModal,
  onResetDemoData,
  onNotify,
}: RepPortalViewProps) {
  const isUnlocked = repRole !== null;
  const isDepartmentHead = repRole === 'department_head';
  const isPrimaryRep = repRole === 'representative' || repRole === 'department_head';
  const isAssistant = repRole === 'assistant';
  const actorRole: RoomRole = isDepartmentHead ? 'department_head' : 'representative';
  const actorName =
    roomSession?.displayName?.trim() ||
    (isDepartmentHead
      ? activeRoom.headName || 'رئيس القسم'
      : data.meta.repName || 'ممثل الشعبة');

  const [unlockRole, setUnlockRole] = useState<'representative' | 'department_head'>('representative');
  const [unlockName, setUnlockName] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [section, setSection] = useState<AdminSection>(() =>
    initialSection ?? (repRole === 'assistant' ? 'materials' : 'announcements')
  );
  const [remoteMembers, setRemoteMembers] = useState<RoomMember[] | null>(null);
  const [remoteMemberCount, setRemoteMemberCount] = useState<number | null>(null);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRegenerateStudent, setConfirmRegenerateStudent] = useState(false);
  const [regeneratingStudentCode, setRegeneratingStudentCode] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lastShareMessage, setLastShareMessage] = useState<string | null>(null);
  const [remoteActivityLogs, setRemoteActivityLogs] = useState<ActivityLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const portalContainerRef = useRef<HTMLDivElement>(null);

  // Announcement form state
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>(() =>
    isDepartmentHead ? 'official' : 'general'
  );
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
  const [subjSemester, setSubjSemester] = useState<SemesterTerm>('first');
  const [subjDesc, setSubjDesc] = useState('');

  // Material form state (hierarchical: Semester + Subject Name/Auto-create + Category)
  const [matSemester, setMatSemester] = useState<SemesterTerm>(() =>
    data.subjects[0] ? resolveSubjectSemester(data.subjects[0]) : 'first'
  );
  const [matSubjectName, setMatSubjectName] = useState(data.subjects[0]?.name ?? '');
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
    if (unlockName.trim().length < 2) {
      setPinError('يرجى إدخال الاسم الكامل للمتابعة.');
      return;
    }
    if (!pinInput.trim()) {
      setPinError('يرجى إدخال رمز الدخول الخاص بالدور.');
      return;
    }
    setVerifying(true);
    setPinError('');
    try {
      const ok = await onVerifyPasscode(pinInput.trim(), unlockRole, unlockName.trim());
      if (ok) {
        setPinInput('');
        setUnlockName('');
        setPinError('');
      } else {
        setPinError('رمز الدخول غير صحيح أو لا يطابق الدور المختار لهذه الغرفة.');
      }
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'تعذر التحقق من رمز الدخول.');
    } finally {
      setVerifying(false);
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
      author: `${actorName} (${isDepartmentHead ? 'رئيس القسم' : 'ممثل الشعبة'})`,
      createdByName: actorName,
      createdByRole: actorRole,
      subjectId: annSubjectId || undefined,
      attachment: attachmentObj,
      acknowledgedCount: annCategory === 'urgent' || annCategory === 'official' ? 0 : undefined,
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
      term: getSemesterLabel(subjSemester),
      semester: subjSemester,
      description: subjDesc.trim() || 'مادة دراسية معتمدة ضمن منهاج الدفعة.',
      createdByName: actorName,
      createdByRole: actorRole,
    });
    setSubjName('');
    setSubjCode('');
    setSubjInstructor('');
    setSubjDesc('');
  }

  function handleMaterialSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanedSubjectName = matSubjectName.trim().replace(/\s+/g, ' ');
    if (!cleanedSubjectName) {
      onNotify('يرجى اختيار اسم المادة أو كتابة اسم مادة جديدة.', 'error');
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

    const matchedSubject = data.subjects.find(
      (s) =>
        resolveSubjectSemester(s) === matSemester &&
        normalizeMemberName(s.name) === normalizeMemberName(cleanedSubjectName)
    );

    const basePayload = {
      semester: matSemester,
      subjectName: matchedSubject?.name ?? cleanedSubjectName,
      materialCategory: matType,
      title: matTitle.trim(),
      type: matType,
      authorName: matAuthorName.trim() || undefined,
      createdByName: actorName,
      createdByRole: actorRole,
      sizeLabel: matSizeLabel.trim() || (matUrl.trim() ? 'رابط خارجي' : '1.0 MB'),
      fileFormat: (matDataUrl || !matUrl.trim() ? 'PDF' : 'LINK') as 'PDF' | 'LINK',
      url: matUrl.trim() || undefined,
      dataUrl: matDataUrl,
      previewSections: sections.length > 0 ? sections : undefined,
    };

    if (onAddMaterialWithSubject) {
      onAddMaterialWithSubject({
        semester: matSemester,
        subjectName: matchedSubject?.name ?? cleanedSubjectName,
        material: basePayload,
      });
    } else if (matchedSubject) {
      onAddMaterial({
        ...basePayload,
        subjectId: matchedSubject.id,
      });
    } else {
      onNotify('تعذر ربط الملف بالمادة المحددة.', 'error');
      return;
    }

    setLastShareMessage(
      buildMaterialShareMessage(
        {
          ...basePayload,
          id: 'preview',
          subjectId: matchedSubject?.id ?? 'new-subject',
          roomId: activeRoom.roomId,
          uploadedAt: new Date().toISOString().slice(0, 10),
        },
        activeRoom,
        matchedSubject?.name ?? cleanedSubjectName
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
        createdByName: actorName,
        createdByRole: actorRole,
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
        createdByName: actorName,
        createdByRole: actorRole,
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
      createdByName: actorName,
      createdByRole: actorRole,
    });
    const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
    if (submitBtn instanceof HTMLElement) {
      spawnMicroConfetti(submitBtn);
    }
    setHonorStudentName('');
    setHonorReason('');
  }

  useEffect(() => {
    if (initialSection) {
      setSection(initialSection);
    }
  }, [initialSection]);

  useEffect(() => {
    if (!isDepartmentHead || section !== 'oversight') return;
    let active = true;
    setLoadingLogs(true);
    fetchRoomActivityLogs(activeRoom.roomId)
      .then((logs) => {
        if (active && logs.length > 0) {
          setRemoteActivityLogs(logs);
        }
      })
      .finally(() => {
        if (active) setLoadingLogs(false);
      });
    return () => {
      active = false;
    };
  }, [isDepartmentHead, section, activeRoom.roomId, data.announcements.length, data.materials.length]);

  useEffect(() => {
    if (!isPrimaryRep || section !== 'roster') return;
    let active = true;
    setLoadingMembers(true);
    fetchRoomMembers(activeRoom.roomId)
      .then((res) => {
        if (!active) return;
        setRemoteMembers(res.members);
        setRemoteMemberCount(res.totalCount);
      })
      .catch(() => {
        // Fallback to data.members when offline
      })
      .finally(() => {
        if (active) setLoadingMembers(false);
      });
    return () => {
      active = false;
    };
  }, [isPrimaryRep, section, activeRoom.roomId]);

  const studentRoomCode = activeRoom.studentCode || activeRoom.roomCode;
  const expiresMeta = formatRoomExpiration(activeRoom.expiresAt);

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
                <h2 className="text-lg font-bold text-[var(--text-primary)]">بوابة الإدارة والرقابة</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {activeRoom.roomName} ({studentRoomCode})
                </p>
              </div>
            </div>

            {roomSession?.role === 'student' && (
              <div className="text-xs text-[var(--text-secondary)] bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 leading-relaxed">
                أنت مسجل حالياً بصفة <strong className="text-[var(--text-primary)]">طالب (قراءة فقط)</strong>. للدخول إلى لوحة الإدارة، اختر دورك الإداري وأدخل اسمك الكامل والرمز السري الخاص بالدور.
              </div>
            )}

            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    setUnlockRole('representative');
                    if (pinError) setPinError('');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    unlockRole === 'representative'
                      ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm border border-[var(--accent-border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>ممثل الشعبة</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlockRole('department_head');
                    if (pinError) setPinError('');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    unlockRole === 'department_head'
                      ? 'bg-[var(--bg-surface)] text-[var(--urgent)] shadow-sm border border-[var(--urgent-border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>رئيس القسم</span>
                </button>
              </div>

              <div>
                <label htmlFor="portal-name" className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  {unlockRole === 'department_head'
                    ? 'الاسم واللقب العلمي لرئيس القسم'
                    : 'الاسم الكامل لممثل الشعبة'}
                </label>
                <input
                  id="portal-name"
                  type="text"
                  value={unlockName}
                  onChange={(e) => {
                    setUnlockName(e.target.value);
                    if (pinError) setPinError('');
                  }}
                  placeholder={
                    unlockRole === 'department_head'
                      ? 'مثال: أ.د. أحمد كريم'
                      : 'مثال: علي حسين كاظم'
                  }
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label htmlFor="portal-pin" className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  {unlockRole === 'department_head'
                    ? 'رمز رئيس القسم (HEAD Code)'
                    : 'رمز ممثل الشعبة (REP Code) أو رمز المساعد'}
                </label>
                <input
                  id="portal-pin"
                  type="password"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (pinError) setPinError('');
                  }}
                  placeholder={unlockRole === 'department_head' ? 'HEAD-••••' : 'REP-••••'}
                  dir="ltr"
                  className="w-full h-11 px-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-center text-base font-mono tracking-[0.2em] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/50 focus:outline-none focus:border-[var(--accent)]"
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
                  رمز الدخول التجريبي لهذا الدور:{' '}
                  <span className="font-mono font-semibold text-[var(--accent)] tabular-nums" dir="ltr">
                    {unlockRole === 'department_head'
                      ? activeRoom.headCode || 'HEAD-9026'
                      : activeRoom.repCode || activeRoom.repPasscode}
                  </span>
                </p>
              )}

              <button
                type="submit"
                disabled={verifying}
                className="w-full h-11 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
              >
                {verifying ? 'جارٍ التحقق...' : 'فتح لوحة التحكم'}
              </button>
            </form>
          </div>

          <div className="md:col-span-6 bg-[var(--bg-inset)] border-t md:border-t-0 md:border-r border-[var(--border-subtle)] p-6 flex flex-col items-center justify-center gap-2 min-h-[210px]">
            <SectionHeroIllustration
              variant="rep"
              className="w-full h-full max-w-[260px] max-h-[176px]"
            />
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              إدارة محمية بصلاحيات الأدوار وعزل الغرف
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

  const availableTabs: { id: AdminSection; label: string; icon: typeof Megaphone }[] = isDepartmentHead
    ? [
        { id: 'announcements', label: 'توجيهات وتبليغات', icon: Megaphone },
        { id: 'materials', label: 'المواد والملازم', icon: FolderPlus },
        { id: 'schedule', label: 'الجدول والامتحانات', icon: CalendarPlus },
        { id: 'roster', label: 'طلبة الشعبة', icon: Users },
        { id: 'honors', label: 'لوحة الشرف', icon: Award },
        { id: 'oversight', label: 'الرقابة وسجل النشاط', icon: ClipboardList },
        { id: 'settings', label: 'الرموز والصلاحية', icon: UserPlus },
      ]
    : isPrimaryRep
    ? [
        { id: 'announcements', label: 'نشر تبليغ', icon: Megaphone },
        { id: 'materials', label: 'المواد والملازم', icon: FolderPlus },
        { id: 'schedule', label: 'الجدول والامتحانات', icon: CalendarPlus },
        { id: 'roster', label: 'طلبة الشعبة', icon: Users },
        { id: 'honors', label: 'لوحة الشرف', icon: Award },
        { id: 'settings', label: 'المساعدون والمظهر', icon: UserPlus },
      ]
    : [
        { id: 'materials', label: 'المواد والملازم', icon: FolderPlus },
        { id: 'schedule', label: 'الجدول والامتحانات', icon: CalendarPlus },
      ];

  const effectiveSection: AdminSection =
    isAssistant &&
    (section === 'announcements' ||
      section === 'roster' ||
      section === 'honors' ||
      section === 'oversight' ||
      section === 'settings')
      ? 'materials'
      : !isDepartmentHead && section === 'oversight'
      ? 'announcements'
      : section;

  const rosterMembers = members ?? remoteMembers ?? data.members ?? [];
  const rosterTotalCount =
    memberCount ?? remoteMemberCount ?? data.memberCount ?? rosterMembers.length;

  useEffect(() => {
    if (!portalContainerRef.current) return;
    return observeScrollReveals(portalContainerRef.current);
  }, [isUnlocked, effectiveSection]);

  const combinedLogs: ActivityLogEntry[] = (() => {
    const map = new Map<string, ActivityLogEntry>();
    for (const item of [...remoteActivityLogs, ...(data.activityLogs ?? [])]) {
      map.set(item.id, item);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  })();

  return (
    <div ref={portalContainerRef} className="space-y-6">
      {/* Rep / Head Header & Sub-Navigation */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isDepartmentHead
                  ? 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--urgent)]'
                  : isPrimaryRep
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                  : 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--urgent)]'
              }`}
            >
              {isDepartmentHead ? (
                <Building2 className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {isDepartmentHead
                    ? 'لوحة إشراف ورقابة رئيس القسم'
                    : isPrimaryRep
                    ? 'لوحة إدارة ممثل الشعبة'
                    : 'لوحة مساعد ممثل الشعبة'}
                </h2>
                <span
                  className={`text-[11px] font-semibold ${
                    isDepartmentHead
                      ? 'text-[var(--urgent)]'
                      : isPrimaryRep
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--urgent)]'
                  }`}
                >
                  {isDepartmentHead
                    ? '· إشراف كامل وتوجيهات رسمية محمية'
                    : isPrimaryRep
                    ? '· إدارة محتوى الغرفة'
                    : '· صلاحيات محدودة (الملازم والجدول فقط)'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5">
                <span className="font-medium text-[var(--text-primary)]">{actorName}</span>
                <span aria-hidden="true">·</span>
                <span>{activeRoom.roomName}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    copyWithFeedback(
                      studentRoomCode,
                      'header-code',
                      'تم نسخ رمز دخول الطالب لمشاركته مع الطلبة.'
                    )
                  }
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:opacity-80 font-mono font-semibold cursor-pointer"
                  dir="ltr"
                  title="نسخ رمز الطالب"
                >
                  {copiedKey === 'header-code' ? (
                    <Check className="w-3 h-3 text-[var(--success)]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{studentRoomCode}</span>
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLock}
            className="px-3.5 py-2 min-h-[38px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl transition-colors whitespace-nowrap self-start sm:self-center cursor-pointer"
          >
            قفل الجلسة الإدارية
          </button>
        </div>

        <SlidingTabs
          items={availableTabs}
          value={effectiveSection}
          onChange={setSection}
          ariaLabel="أقسام إدارة الغرفة"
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
                  {isDepartmentHead && (
                    <option value="official">توجيه رسمي (رئيس القسم)</option>
                  )}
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
                const isProtectedOfficial =
                  ann.category === 'official' || ann.createdByRole === 'department_head';
                const canDeleteThisAnn = isDepartmentHead || !isProtectedOfficial;
                return (
                  <div key={ann.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-[var(--text-primary)] line-clamp-1">
                          {ann.title}
                        </p>
                        {isProtectedOfficial && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--urgent-soft)] border border-[var(--urgent-border)] text-[var(--urgent)]">
                            توجيه رسمي
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {ann.createdByName ? `${ann.createdByName} · ` : ''}
                        {ann.isPinned ? 'مثبت · ' : ''}
                        {formatArabicDate(ann.createdAt)} · {ann.questions.length} استفسار
                        {ann.category === 'urgent' || ann.category === 'official'
                          ? ` · ${ann.acknowledgedCount ?? 0} تأكيد وصول`
                          : ''}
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
                      {canDeleteThisAnn ? (
                        <button
                          type="button"
                          onClick={() => onDeleteAnnouncement(ann.id)}
                          title="حذف"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span
                          title="التوجيهات الرسمية محمية ولا يمكن لممثل الشعبة حذفها"
                          className="min-h-[36px] px-2 flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)] opacity-75"
                        >
                          محمي
                        </span>
                      )}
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  الكورس الدراسي *
                </label>
                <select
                  value={matSemester}
                  onChange={(e) => setMatSemester(e.target.value as SemesterTerm)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="first">الكورس الأول</option>
                  <option value="second">الكورس الثاني</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  اسم المادة (اختر أو اكتب مادة جديدة) *
                </label>
                <input
                  type="text"
                  list="room-subjects-datalist"
                  value={matSubjectName}
                  onChange={(e) => setMatSubjectName(e.target.value)}
                  placeholder="اختر مادة أو اكتب اسماً جديداً..."
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
                <datalist id="room-subjects-datalist">
                  {data.subjects
                    .filter((s) => resolveSubjectSemester(s) === matSemester)
                    .map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  تصنيف الملف *
                </label>
                <select
                  value={matType}
                  onChange={(e) => setMatType(e.target.value as MaterialType)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="lecture">ملزمة أساسية</option>
                  <option value="summary">ملخص</option>
                  <option value="lab">عملي</option>
                  <option value="exam_bank">أسئلة</option>
                </select>
              </div>
            </div>

            {data.subjects.filter((s) => resolveSubjectSemester(s) === matSemester).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[var(--text-secondary)]">
                  مواد {getSemesterLabel(matSemester)}:
                </span>
                {data.subjects
                  .filter((s) => resolveSubjectSemester(s) === matSemester)
                  .map((s) => {
                    const isSelected =
                      normalizeMemberName(matSubjectName) === normalizeMemberName(s.name);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setMatSubjectName(s.name)}
                        className={`px-2.5 py-1 rounded-lg border text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-semibold'
                            : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
              </div>
            )}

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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  الكورس الدراسي
                </label>
                <select
                  value={subjSemester}
                  onChange={(e) => setSubjSemester(e.target.value as SemesterTerm)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="first">الكورس الأول</option>
                  <option value="second">الكورس الثاني</option>
                </select>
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
                        <span className="text-[var(--accent)] mr-2">
                          ({getSemesterLabel(resolveSubjectSemester(s))})
                        </span>
                        <span className="text-[var(--text-secondary)] mr-2 tabular-nums">· {count} ملف</span>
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
                const subj = data.subjects.find((s) => s.id === m.subjectId);
                const subjName = m.subjectName || subj?.name || '';
                const semLabel = getSemesterLabel(
                  m.semester ?? resolveSubjectSemester(subj)
                );
                const catLabel = MATERIAL_CATEGORY_META[m.materialCategory ?? m.type].shortLabel;
                return (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">{m.title}</p>
                      <p className="text-[var(--text-secondary)] tabular-nums">
                        {semLabel} · {subjName} · {catLabel} · {formatArabicDate(m.uploadedAt)} · {m.sizeLabel}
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

      {/* SECTION 4: Cohort Student Roster (Representative & Department Head) */}
      {effectiveSection === 'roster' && isPrimaryRep && (
        <CohortRosterView
          members={rosterMembers}
          totalCount={rosterTotalCount}
          loading={loadingMembers}
          canManage={isPrimaryRep}
          onRemoveMember={async (memberId) => {
            if (onRemoveMember) {
              await onRemoveMember(memberId);
            }
          }}
          onRefresh={async () => {
            setLoadingMembers(true);
            try {
              const res = await fetchRoomMembers(activeRoom.roomId);
              setRemoteMembers(res.members);
              setRemoteMemberCount(res.totalCount);
              if (onRefreshMembers) {
                await onRefreshMembers();
              }
            } finally {
              setLoadingMembers(false);
            }
          }}
        />
      )}

      {/* SECTION 5: Contributors Honor Board Manager (Primary Rep Only) */}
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

      {/* SECTION 5: Department Head Oversight & Activity Logs */}
      {effectiveSection === 'oversight' && isDepartmentHead && (
        <div className="space-y-6">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--urgent-soft)] border border-[var(--urgent-border)] flex items-center justify-center text-[var(--urgent)] shrink-0">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    لوحة رقابة القسم ومؤشرات الغرفة
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    متابعة مباشرة لنشاط ممثل الشعبة والتوجيهات الرسمية وحالة التزام الغرفة بالخطة الدراسية.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] whitespace-nowrap">
                {getProgramLabel(activeRoom.programType)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-1">
                <span className="text-[11px] text-[var(--text-secondary)]">إجمالي التبليغات</span>
                <p className="text-lg font-bold text-[var(--text-primary)] tabular-nums">
                  {data.announcements.length}
                </p>
              </div>
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-1">
                <span className="text-[11px] text-[var(--text-secondary)]">الملازم والملفات</span>
                <p className="text-lg font-bold text-[var(--text-primary)] tabular-nums">
                  {data.materials.length}
                </p>
              </div>
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-1">
                <span className="text-[11px] text-[var(--text-secondary)]">الحصص والامتحانات</span>
                <p className="text-lg font-bold text-[var(--text-primary)] tabular-nums">
                  {data.schedule.length + data.exams.length}
                </p>
              </div>
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-1">
                <span className="text-[11px] text-[var(--text-secondary)]">انتهاء الصلاحية</span>
                <p className="text-xs font-bold text-[var(--accent)] tabular-nums">
                  {expiresMeta.remainingLabel}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                سجل النشاط والتوثيق ({combinedLogs.length})
              </h3>
              {loadingLogs && (
                <span className="text-xs text-[var(--text-secondary)]">جارٍ التحديث...</span>
              )}
            </div>

            {combinedLogs.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-4">
                لم تُسجل عمليات إدارية إضافية في هذه الغرفة بعد. سيظهر هنا اسم وصفة كل مسؤول عند نشر تبليغ أو رفع ملف أو تعديل الجدول.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] max-h-[420px] overflow-y-auto">
                {combinedLogs.map((log) => (
                  <div key={log.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[var(--text-primary)]">{log.actorName}</span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                            log.actorRole === 'department_head'
                              ? 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--urgent)]'
                              : 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                          }`}
                        >
                          {log.actorRole === 'department_head' ? 'رئيس القسم' : 'ممثل الشعبة'}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)] leading-relaxed">
                        {log.targetTitle || log.actionType}
                      </p>
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)] whitespace-nowrap shrink-0 tabular-nums">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 6: Assistants, 3 Role Codes, Lifecycle TTL & Theme Settings (Primary Rep / Head) */}
      {effectiveSection === 'settings' && isPrimaryRep && (
        <div className="space-y-6">
          {/* Program Duration & Automatic Lifecycle Expiration Card */}
          <div data-reveal="" className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    المدة الدراسية وانتهاء صلاحية الغرفة
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    تُغلق الغرفة وتُحذف بياناتها تلقائياً فور انتهاء المدة الدراسية المحددة لضمان الخصوصية وتنظيف السحابة.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] whitespace-nowrap">
                {getProgramLabel(activeRoom.programType)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] text-[var(--text-secondary)]">تاريخ الانتهاء المجدول</span>
                <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {expiresMeta.dateLabel}
                </p>
              </div>
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] text-[var(--text-secondary)]">المدة المتبقية</span>
                <p className="text-sm font-bold text-[var(--accent)] tabular-nums">
                  {expiresMeta.remainingLabel}
                </p>
              </div>
            </div>
          </div>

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

          {/* Room 3-Role Codes & QR Share Card */}
          <div data-reveal="" className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">رموز الأدوار المنفصلة والمشاركة</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  شارك رمز الطالب فقط مع طلبة الشعبة، واحتفظ برموز الإدارة (الممثل ورئيس القسم) بسرية تامة.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3.5 space-y-2.5 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                  <span>كود الطلاب (قراءة وتصويت فقط)</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback(studentRoomCode, 'settings-code', 'تم نسخ كود الطلاب.')
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--accent)] font-semibold hover:opacity-80 cursor-pointer"
                    >
                      {copiedKey === 'settings-code' ? (
                        <Check className="w-3 h-3 text-[var(--success)]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'settings-code' ? 'نُسخ' : 'نسخ'}</span>
                    </button>
                    {!confirmRegenerateStudent && (
                      <button
                        type="button"
                        onClick={() => setConfirmRegenerateStudent(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--urgent-soft)] border border-[var(--urgent-border)] text-[var(--urgent)] font-semibold hover:opacity-90 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>تجديد كود الطلاب</span>
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-lg font-bold font-mono text-[var(--accent)] tabular-nums select-all" dir="ltr">
                  {studentRoomCode}
                </p>

                {confirmRegenerateStudent ? (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <p className="text-[11px] text-[var(--urgent)] font-medium leading-relaxed">
                      سيتوقف الكود القديم ({studentRoomCode}) فوراً ويصدر كود STD جديد، مع بقاء أكواد الممثل ورئيس القسم دون تغيير.
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={regeneratingStudentCode}
                        onClick={async () => {
                          setRegeneratingStudentCode(true);
                          try {
                            await onRegenerateStudentCode();
                            setConfirmRegenerateStudent(false);
                          } finally {
                            setRegeneratingStudentCode(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
                      >
                        {regeneratingStudentCode ? 'جارٍ التجديد...' : 'تأكيد التجديد'}
                      </button>
                      <button
                        type="button"
                        disabled={regeneratingStudentCode}
                        onClick={() => setConfirmRegenerateStudent(false)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    إذا تسرب كود الطلاب خارج الدفعة يمكنك تجديده فوراً لإبطال الكود السابق.
                  </p>
                )}
              </div>

              {(activeRoom.repCode || activeRoom.repPasscode) && (
                <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span>رمز ممثل الشعبة (سري)</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback(
                          activeRoom.repCode || activeRoom.repPasscode,
                          'settings-rep-pass',
                          'تم نسخ رمز ممثل الشعبة.'
                        )
                      }
                      className="text-[var(--accent)] font-semibold hover:opacity-80 cursor-pointer"
                    >
                      {copiedKey === 'settings-rep-pass' ? 'نُسخ' : 'نسخ'}
                    </button>
                  </div>
                  <p className="text-base font-bold font-mono text-[var(--text-primary)] tabular-nums" dir="ltr">
                    {activeRoom.repCode || activeRoom.repPasscode}
                  </p>
                </div>
              )}

              {isDepartmentHead && activeRoom.headCode && (
                <div className="sm:col-span-2 bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--urgent)]">
                    <span className="font-semibold">رمز رئيس القسم (سري للغاية)</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback(
                          activeRoom.headCode || '',
                          'settings-head-pass',
                          'تم نسخ رمز رئيس القسم.'
                        )
                      }
                      className="font-semibold hover:opacity-80 cursor-pointer"
                    >
                      {copiedKey === 'settings-head-pass' ? 'نُسخ' : 'نسخ'}
                    </button>
                  </div>
                  <p className="text-base font-bold font-mono text-[var(--urgent)] tabular-nums" dir="ltr">
                    {activeRoom.headCode}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenShareModal}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] transition-opacity cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>فتح نافذة رمز QR والرابط المباشر للطلبة</span>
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
