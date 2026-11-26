import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Announcement,
  ContributorHonor,
  CreateRoomInput,
  CreateRoomOutcome,
  ExamEntry,
  HubData,
  NavTab,
  RepRole,
  RoomInfo,
  SavedRoomRecord,
  ScheduleEntry,
  StudyMaterial,
  Subject,
} from './types/hub';
import {
  addSavedRoom,
  dataService,
  getAcknowledgedAnnouncementIds,
  getActiveRoomId,
  getNotificationPermission,
  getPollVotes,
  getRepSessionRole,
  getRoomDataStorageKey,
  getSavedRooms,
  getSyncStatus,
  markAnnouncementAcknowledged,
  recordPollVote,
  removeSavedRoom,
  requestUrgentNotificationPermission,
  sendUrgentBrowserNotification,
  setActiveRoomId,
  setRepSessionRole,
  WebNotificationState,
} from './services/dataService';
import {
  GraduationCap,
  Megaphone,
  BookOpen,
  Calendar,
  Copy,
  Check,
  QrCode,
  WifiOff,
  Calculator,
  Info,
} from 'lucide-react';
import { TopBar } from './components/TopBar';
import { AnnouncementsView } from './components/AnnouncementsView';
import { MaterialsView } from './components/MaterialsView';
import { ScheduleView } from './components/ScheduleView';
import { RepPortalView } from './components/RepPortalView';
import { PasscodeModal } from './components/PasscodeModal';
import { PreviewModal, PreviewTarget } from './components/PreviewModal';
import { RoomSelectorModal } from './components/RoomSelectorModal';
import { RoomShareModal } from './components/RoomShareModal';
import { LiveClassStatusBanner } from './components/LiveClassStatusBanner';
import { GradeCalculatorModal } from './components/GradeCalculatorModal';
import { DeveloperFooter, AboutDeveloperModal } from './components/DeveloperCredits';
import { DesktopSidebar } from './components/DesktopSidebar';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Toast } from './components/Toast';
import { AnimatedCounter } from './components/AnimatedCounter';
import { ReadingProgressBar } from './components/ReadingProgressBar';
import { installGlobalRippleHandler } from './motion/InteractionHandler';
import { ToastManager } from './motion/ToastManager';
import { useTheme } from './hooks/useTheme';

function syncRoomQueryUrl(roomCode: string | null) {
  try {
    const url = new URL(window.location.href);
    if (roomCode) {
      url.searchParams.set('room', roomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Ignore history API restrictions
  }
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [savedRooms, setSavedRooms] = useState<SavedRoomRecord[]>(() => getSavedRooms());
  const [activeRoomId, setActiveRoomIdState] = useState<string | null>(() => getActiveRoomId());
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showGradeCalculator, setShowGradeCalculator] = useState(false);
  const [showAboutDeveloper, setShowAboutDeveloper] = useState(false);

  const [data, setData] = useState<HubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('announcements');
  const [repRole, setRepRole] = useState<RepRole | null>(() =>
    getRepSessionRole(getActiveRoomId())
  );
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>(() => {
    const initialId = getActiveRoomId();
    return initialId ? getAcknowledgedAnnouncementIds(initialId) : [];
  });
  const [pollVotes, setPollVotes] = useState<Record<string, string>>(() => {
    const initialId = getActiveRoomId();
    return initialId ? getPollVotes(initialId) : {};
  });
  const [showPasscodeModal, setShowPasscodeModal] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSavedAt, setLastSavedAt] = useState<string | undefined>(undefined);
  const [notificationPermission, setNotificationPermission] = useState<WebNotificationState>(() =>
    getNotificationPermission()
  );

  const isRepUnlocked = repRole !== null;

  const activeRoom = useMemo(
    () => rooms.find((r) => r.roomId === activeRoomId) ?? null,
    [rooms, activeRoomId]
  );

  const notify = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    ToastManager.show(text, tone);
  }, []);

  useEffect(() => {
    return installGlobalRippleHandler();
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      notify('عاد الاتصال بالإنترنت.');
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify]);

  // Cross-tab sync strictly scoped to the active roomId storage key
  useEffect(() => {
    if (!activeRoomId) return;
    const expectedKey = getRoomDataStorageKey(activeRoomId);

    function handleStorageSync(e: StorageEvent) {
      if (e.key !== expectedKey || !e.newValue) return;
      try {
        const nextData = JSON.parse(e.newValue) as HubData;
        if (nextData.roomId !== activeRoomId) return;
        setData((prev) => {
          if (prev && Array.isArray(nextData.announcements)) {
            const existingIds = new Set(prev.announcements.map((a) => a.id));
            const newlyAddedUrgent = nextData.announcements.find(
              (a) => !existingIds.has(a.id) && a.category === 'urgent'
            );
            if (newlyAddedUrgent) {
              sendUrgentBrowserNotification(newlyAddedUrgent.title, newlyAddedUrgent.body);
              notify(`تبليغ عاجل جديد: ${newlyAddedUrgent.title}`);
            }
          }
          return nextData;
        });
        setLastSavedAt(new Date().toISOString());
      } catch {
        // Ignore malformed cross-tab updates
      }
    }
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, [activeRoomId, notify]);

  // Initial load of rooms registry + Deep Link (?room=CODE) auto-entry + active room data
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const allRooms = await dataService.listRooms();
        if (!active) return;
        setRooms(allRooms);

        const params = new URLSearchParams(window.location.search);
        const queryRoomCode = params.get('room')?.trim();

        let targetRoom: RoomInfo | undefined;
        let enteredViaDeepLink = false;

        if (queryRoomCode) {
          targetRoom = allRooms.find(
            (r) => r.roomCode.toUpperCase() === queryRoomCode.toUpperCase()
          );
          if (targetRoom) {
            enteredViaDeepLink = true;
          } else {
            notify(`لم يتم العثور على غرفة بالرمز «${queryRoomCode}».`, 'error');
            syncRoomQueryUrl(null);
          }
        }

        if (!targetRoom && !queryRoomCode) {
          const storedRoomId = getActiveRoomId();
          targetRoom = storedRoomId
            ? allRooms.find((r) => r.roomId === storedRoomId)
            : undefined;
        }

        if (targetRoom) {
          const loaded = await dataService.load(targetRoom.roomId);
          if (!active) return;
          setActiveRoomId(targetRoom.roomId);
          setActiveRoomIdState(targetRoom.roomId);
          setData(loaded);
          setSavedRooms(addSavedRoom(targetRoom.roomId));
          setRepRole(getRepSessionRole(targetRoom.roomId));
          setAcknowledgedIds(getAcknowledgedAnnouncementIds(targetRoom.roomId));
          setPollVotes(getPollVotes(targetRoom.roomId));
          setLastSavedAt(new Date().toISOString());
          syncRoomQueryUrl(targetRoom.roomCode);

          if (enteredViaDeepLink) {
            notify(`تم الدخول تلقائياً إلى: ${targetRoom.roomName}`);
          }
        } else {
          setActiveRoomId(null);
          setActiveRoomIdState(null);
          setData(null);
          setRepRole(null);
          setAcknowledgedIds([]);
          setPollVotes({});
        }
        setLoadError('');
      } catch {
        if (active) {
          setLoadError('تعذر تحميل بيانات الغرف. يرجى تحديث الصفحة.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [notify]);

  async function handleSelectRoom(roomId: string, unlockRep = false) {
    try {
      setLoading(true);
      setLoadError('');
      const allRooms = await dataService.listRooms();
      setRooms(allRooms);
      const targetRoom = allRooms.find((r) => r.roomId === roomId);
      if (!targetRoom) {
        notify('الغرفة المطلوبة غير موجودة.', 'error');
        setLoading(false);
        return;
      }

      const loaded = await dataService.load(roomId);
      setActiveRoomId(roomId);
      setActiveRoomIdState(roomId);
      setData(loaded);
      setSavedRooms(addSavedRoom(roomId));
      setAcknowledgedIds(getAcknowledgedAnnouncementIds(roomId));
      setPollVotes(getPollVotes(roomId));
      setPreviewTarget(null);
      setShowRoomModal(false);
      setShowShareModal(false);
      setShowGradeCalculator(false);
      setLastSavedAt(new Date().toISOString());
      syncRoomQueryUrl(targetRoom.roomCode);

      if (unlockRep) {
        setRepSessionRole(roomId, 'rep');
        setRepRole('rep');
        setActiveTab('rep');
      } else {
        setRepRole(getRepSessionRole(roomId));
        setActiveTab('announcements');
      }

      notify(`تم الدخول إلى: ${targetRoom.roomName}`);
    } catch {
      setLoadError('تعذر تحميل بيانات الغرفة المختارة.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateRoom(input: CreateRoomInput): Promise<CreateRoomOutcome> {
    const outcome = await dataService.createRoom(input);
    if (outcome.status === 'created') {
      const updatedRooms = await dataService.listRooms();
      setRooms(updatedRooms);
      setSavedRooms(addSavedRoom(outcome.result.room.roomId));
      notify(`تم إنشاء الغرفة «${outcome.result.room.roomName}» بنجاح.`);
    } else {
      notify('توجد غرفة مسجلة مسبقاً لنفس التخصص والمرحلة والشعبة.', 'error');
    }
    return outcome;
  }

  function handleRemoveSavedRoom(roomId: string) {
    const nextSaved = removeSavedRoom(roomId);
    setSavedRooms(nextSaved);
    notify('تمت إزالة الغرفة من قائمة الغرف المحفوظة.');
  }

  async function persistData(next: HubData, successMessage?: string) {
    if (!activeRoomId) return;
    try {
      const scopedNext: HubData = { ...next, roomId: activeRoomId };
      await dataService.save(activeRoomId, scopedNext);
      setData(scopedNext);
      setLastSavedAt(new Date().toISOString());
      if (successMessage) notify(successMessage);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ التغييرات.';
      notify(msg, 'error');
    }
  }

  async function handleVerifyPasscode(code: string): Promise<boolean> {
    if (!activeRoomId) return false;
    const res = await dataService.verifyRepPasscode(activeRoomId, code);
    if (res.valid && res.role) {
      setRepRole(res.role);
      setRepSessionRole(activeRoomId, res.role);
      notify(
        res.role === 'rep'
          ? 'تم تفعيل وضع ممثل الغرفة بنجاح.'
          : 'تم الدخول بصلاحيات مساعد الممثل (الملازم والجدول).'
      );
      return true;
    }
    return false;
  }

  function handleLockRep() {
    setRepRole(null);
    setRepSessionRole(activeRoomId, null);
    notify('تم قفل الجلسة الإدارية.');
  }

  function handleTopBarRepAction() {
    if (isRepUnlocked) {
      handleLockRep();
    } else {
      setShowPasscodeModal(true);
    }
  }

  // Student Engagement Handlers (isolated to activeRoomId)
  function handleAcknowledgeUrgent(announcementId: string) {
    if (!activeRoomId || !data) return;
    const newlyAcked = markAnnouncementAcknowledged(activeRoomId, announcementId);
    setAcknowledgedIds(getAcknowledgedAnnouncementIds(activeRoomId));
    if (!newlyAcked) return;

    const next: HubData = {
      ...data,
      announcements: data.announcements.map((a) =>
        a.id === announcementId
          ? { ...a, acknowledgedCount: (a.acknowledgedCount ?? 0) + 1 }
          : a
      ),
    };
    persistData(next, 'تم تسجيل تأكيد علمك بالتبليغ العاجل.');
  }

  function handleVotePoll(announcementId: string, optionId: string) {
    if (!activeRoomId || !data) return;
    const newlyVoted = recordPollVote(activeRoomId, announcementId, optionId);
    setPollVotes(getPollVotes(activeRoomId));
    if (!newlyVoted) return;

    const next: HubData = {
      ...data,
      announcements: data.announcements.map((a) =>
        a.id === announcementId && a.poll
          ? {
              ...a,
              poll: {
                ...a.poll,
                options: a.poll.options.map((opt) =>
                  opt.id === optionId ? { ...opt, votes: opt.votes + 1 } : opt
                ),
              },
            }
          : a
      ),
    };
    persistData(next, 'تم تسجيل صوتك في الاستبيان.');
  }

  // Announcements Handlers (isolated to activeRoomId)
  function handleAddQuestion(announcementId: string, author: string, text: string) {
    if (!data) return;
    const next: HubData = {
      ...data,
      announcements: data.announcements.map((a) =>
        a.id === announcementId
          ? {
              ...a,
              questions: [
                ...a.questions,
                {
                  id: `q-${Date.now()}`,
                  author,
                  text,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : a
      ),
    };
    persistData(next, 'تم إرسال استفسارك بنجاح.');
  }

  function handleReplyQuestion(announcementId: string, questionId: string, answer: string) {
    if (!data || repRole !== 'rep') return;
    const next: HubData = {
      ...data,
      announcements: data.announcements.map((a) =>
        a.id === announcementId
          ? {
              ...a,
              questions: a.questions.map((q) =>
                q.id === questionId
                  ? { ...q, answer, answeredAt: new Date().toISOString(), isRep: true }
                  : q
              ),
            }
          : a
      ),
    };
    persistData(next, 'تم نشر رد الممثل.');
  }

  async function handleRequestNotifications() {
    const result = await requestUrgentNotificationPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      notify('تم تفعيل إشعارات التنبيهات العاجلة بنجاح.');
      sendUrgentBrowserNotification(
        'تم تفعيل التنبيهات الفورية',
        'ستتلقى إشعاراً فورياً على جهازك عند نشر أي تبليغ عاجل من ممثل الغرفة.'
      );
    } else if (result === 'denied') {
      notify('تم رفض إذن الإشعارات؛ يمكنك تفعيله لاحقاً من إعدادات المتصفح.', 'error');
    } else if (result === 'unsupported') {
      notify('متصفحك الحالي لا يدعم إشعارات الويب.', 'error');
    }
  }

  function handleAddAnnouncement(ann: Omit<Announcement, 'id' | 'roomId' | 'createdAt' | 'questions'>) {
    if (!data || repRole !== 'rep') return;
    const created: Announcement = {
      ...ann,
      id: `ann-${Date.now()}`,
      roomId: data.roomId,
      createdAt: new Date().toISOString(),
      questions: [],
    };
    const next: HubData = {
      ...data,
      announcements: [created, ...data.announcements],
    };
    persistData(next, 'تم نشر التبليغ للغرفة بنجاح.');
    if (created.category === 'urgent') {
      sendUrgentBrowserNotification(created.title, created.body);
    }
  }

  function handleTogglePin(announcementId: string) {
    if (!data || repRole !== 'rep') return;
    const next: HubData = {
      ...data,
      announcements: data.announcements.map((a) =>
        a.id === announcementId ? { ...a, isPinned: !a.isPinned } : a
      ),
    };
    persistData(next, 'تم تحديث حالة التثبيت.');
  }

  function handleDeleteAnnouncement(announcementId: string) {
    if (!data || repRole !== 'rep') return;
    const next: HubData = {
      ...data,
      announcements: data.announcements.filter((a) => a.id !== announcementId),
    };
    persistData(next, 'تم حذف التبليغ.');
  }

  // Subjects & Materials Handlers (allowed for rep + assistant; deletes restricted to primary rep)
  function handleAddSubject(subj: Omit<Subject, 'id' | 'roomId' | 'updatedAt'>) {
    if (!data || !repRole) return;
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const created: Subject = {
      ...subj,
      id: `sub-${Date.now()}`,
      roomId: data.roomId,
      updatedAt: today,
    };
    const next: HubData = {
      ...data,
      subjects: [...data.subjects, created],
      materialsUpdatedAt: nowIso,
    };
    persistData(next, 'تمت إضافة المادة الدراسية.');
  }

  function handleDeleteSubject(subjectId: string) {
    if (!data || repRole !== 'rep') return;
    const next: HubData = {
      ...data,
      subjects: data.subjects.filter((s) => s.id !== subjectId),
      materials: data.materials.filter((m) => m.subjectId !== subjectId),
      materialsUpdatedAt: new Date().toISOString(),
    };
    persistData(next, 'تم حذف المادة وملفاتها المرتبطة.');
  }

  function handleAddMaterial(mat: Omit<StudyMaterial, 'id' | 'roomId' | 'uploadedAt'>) {
    if (!data || !repRole) return;
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const created: StudyMaterial = {
      ...mat,
      id: `mat-${Date.now()}`,
      roomId: data.roomId,
      uploadedAt: today,
    };
    const next: HubData = {
      ...data,
      materials: [created, ...data.materials],
      subjects: data.subjects.map((s) =>
        s.id === mat.subjectId ? { ...s, updatedAt: today } : s
      ),
      materialsUpdatedAt: nowIso,
    };
    persistData(next, 'تمت إضافة الملزمة بنجاح.');
  }

  function handleDeleteMaterial(materialId: string) {
    if (!data || repRole !== 'rep') return;
    const next: HubData = {
      ...data,
      materials: data.materials.filter((m) => m.id !== materialId),
      materialsUpdatedAt: new Date().toISOString(),
    };
    persistData(next, 'تم حذف الملف.');
  }

  // Schedule & Exams Handlers (allowed for rep + assistant; deletes restricted to primary rep)
  function handleSaveScheduleEntry(entry: Omit<ScheduleEntry, 'id' | 'roomId'>, existingId?: string) {
    if (!data || !repRole) return;
    const nextSchedule = existingId
      ? data.schedule.map((item) =>
          item.id === existingId ? { ...entry, id: existingId, roomId: data.roomId } : item
        )
      : [...data.schedule, { ...entry, id: `sch-${Date.now()}`, roomId: data.roomId }];

    persistData(
      { ...data, schedule: nextSchedule, scheduleUpdatedAt: new Date().toISOString() },
      existingId ? 'تم تحديث الحصة في الجدول.' : 'تمت إضافة الحصة إلى الجدول.'
    );
  }

  function handleDeleteScheduleEntry(id: string) {
    if (!data || repRole !== 'rep') return;
    persistData(
      {
        ...data,
        schedule: data.schedule.filter((item) => item.id !== id),
        scheduleUpdatedAt: new Date().toISOString(),
      },
      'تم حذف الحصة من الجدول.'
    );
  }

  function handleSaveExamEntry(entry: Omit<ExamEntry, 'id' | 'roomId'>, existingId?: string) {
    if (!data || !repRole) return;
    const nextExams = existingId
      ? data.exams.map((item) =>
          item.id === existingId ? { ...entry, id: existingId, roomId: data.roomId } : item
        )
      : [...data.exams, { ...entry, id: `ex-${Date.now()}`, roomId: data.roomId }];

    persistData(
      { ...data, exams: nextExams, scheduleUpdatedAt: new Date().toISOString() },
      existingId ? 'تم تحديث موعد الامتحان.' : 'تمت إضافة الموعد القادم.'
    );
  }

  function handleDeleteExamEntry(id: string) {
    if (!data || repRole !== 'rep') return;
    persistData(
      {
        ...data,
        exams: data.exams.filter((item) => item.id !== id),
        scheduleUpdatedAt: new Date().toISOString(),
      },
      'تم حذف الموعد.'
    );
  }

  // Contributors Honor Board Handlers (Primary Rep Only, scoped to activeRoomId)
  function handleAddContributor(input: Omit<ContributorHonor, 'id' | 'roomId' | 'awardedAt'>) {
    if (!data || repRole !== 'rep') return;
    const created: ContributorHonor = {
      ...input,
      id: `con-${Date.now()}`,
      roomId: data.roomId,
      awardedAt: new Date().toISOString().slice(0, 10),
    };
    const next: HubData = {
      ...data,
      contributors: [created, ...(data.contributors ?? [])],
    };
    persistData(next, 'تم تكريم الطالب وإضافته إلى لوحة شرف الشعبة!');
  }

  function handleDeleteContributor(contributorId: string) {
    if (!data || repRole !== 'rep') return;
    const next: HubData = {
      ...data,
      contributors: (data.contributors ?? []).filter((c) => c.id !== contributorId),
    };
    persistData(next, 'تمت إزالة التكريم من لوحة الشرف.');
  }

  // Assistant Passcode Management (Primary Rep Only)
  async function handleGenerateAssistantPasscode() {
    if (!activeRoomId || repRole !== 'rep') return;
    try {
      await dataService.generateAssistantPasscode(activeRoomId);
      const updatedRooms = await dataService.listRooms();
      setRooms(updatedRooms);
      notify('تم توليد رمز مساعد جديد لهذه الغرفة.');
    } catch {
      notify('تعذر توليد رمز المساعد.', 'error');
    }
  }

  async function handleRevokeAssistantPasscode() {
    if (!activeRoomId || repRole !== 'rep') return;
    try {
      await dataService.revokeAssistantPasscode(activeRoomId);
      const updatedRooms = await dataService.listRooms();
      setRooms(updatedRooms);
      notify('تم إيقاف رمز المساعد بنجاح.');
    } catch {
      notify('تعذر إيقاف رمز المساعد.', 'error');
    }
  }

  async function handleResetDemoData() {
    if (!activeRoomId || repRole !== 'rep') return;
    try {
      const fresh = await dataService.reset(activeRoomId);
      setData(fresh);
      setLastSavedAt(new Date().toISOString());
      notify('تمت استعادة بيانات هذه الغرفة بنجاح.');
    } catch {
      notify('تعذر استعادة البيانات.', 'error');
    }
  }

  async function handleCopyActiveRoomCode() {
    if (!activeRoom) return;
    try {
      await navigator.clipboard.writeText(activeRoom.roomCode);
      setCopiedRoomCode(true);
      notify('تم نسخ رمز الغرفة.');
      window.setTimeout(() => setCopiedRoomCode(false), 2000);
    } catch {
      notify('تعذر النسخ التلقائي.', 'error');
    }
  }

  const syncStatus = getSyncStatus(isOnline, lastSavedAt);

  // Initial Gateway Screen before entering any room
  if (!loading && !activeRoomId) {
    return (
      <>
        <RoomSelectorModal
          mode="gateway"
          isOpen={true}
          rooms={rooms}
          savedRooms={savedRooms}
          activeRoomId={null}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onSelectRoom={handleSelectRoom}
          onRemoveSavedRoom={handleRemoveSavedRoom}
          onCreateRoom={handleCreateRoom}
          onNotify={notify}
        />
        <Toast />
      </>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col transition-colors duration-250">
      <ReadingProgressBar />
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isRepUnlocked={isRepUnlocked}
        repRole={repRole}
        onRepButtonClick={handleTopBarRepAction}
        syncStatus={syncStatus}
        activeRoom={activeRoom}
        onOpenRoomSelector={() => setShowRoomModal(true)}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />

      <main className="flex-1 w-full max-w-[752px] lg:max-w-[1080px] mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-24 md:pb-14">
        {!isOnline && (
          <div
            role="status"
            className="mb-5 rounded-2xl bg-[var(--urgent-soft)] border border-[var(--urgent-border)] px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-[var(--text-primary)]"
          >
            <WifiOff className="w-4 h-4 text-[var(--urgent)] shrink-0" />
            <span>
              أنت تتصفح المنصة الآن دون اتصال بالإنترنت — يتم عرض النسخة المحفوظة محلياً لبيانات هذه الغرفة.
            </span>
          </div>
        )}

        {loading ? (
          <div className="space-y-6 animate-pulse" aria-label="جارٍ التحميل">
            <div className="h-16 w-2/3 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)]" />
            <div className="h-32 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)]" />
            <div className="h-44 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)]" />
          </div>
        ) : loadError || !data || !activeRoom ? (
          <div className="bg-[var(--bg-surface)] border border-[var(--urgent-border)] shadow-[var(--card-shadow)] rounded-2xl p-8 text-center space-y-3">
            <p className="text-base font-semibold text-[var(--text-primary)]">
              {loadError || 'حدث خطأ غير متوقع في تحميل بيانات الغرفة.'}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowRoomModal(true)}
                className="px-4 py-2 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                اختيار غرفة أخرى
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(0,720px)_1fr] lg:items-start lg:gap-7">
            <div className="min-w-0 w-full max-w-[720px] mx-auto lg:mx-0 space-y-6">
              {/* Cohort Context Header (strictly reflects active roomId hierarchy) */}
              <div className="pb-5 border-b border-[var(--border-subtle)] flex flex-col gap-3.5 sm:gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <GraduationCap className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>{data.meta.universityName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{data.meta.collegeName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{data.meta.semesterLabel}</span>
                </div>

                <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-snug [text-wrap:balance]">
                  {data.meta.roomName}
                </h1>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="text-[var(--text-primary)] font-medium">
                    {data.meta.departmentName} — {data.meta.stageLabel} ({data.meta.sectionLabel})
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleCopyActiveRoomCode}
                    className="inline-flex items-center gap-1.5 text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
                    title="نسخ رمز الغرفة"
                  >
                    <span>رمز الغرفة:</span>
                    <span className="font-mono tabular-nums font-semibold" dir="ltr">
                      {data.meta.roomCode}
                    </span>
                    {copiedRoomCode ? (
                      <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                </div>
              </div>

              {/* Quick Share/QR + PWA Install + Top Stats Bar (strictly scoped to active roomId) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>
                      <AnimatedCounter
                        value={data.announcements.length}
                        resetKey={activeRoomId}
                        className="font-semibold text-[var(--text-primary)]"
                      />{' '}
                      تبليغ
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>
                      <AnimatedCounter
                        value={data.materials.length}
                        resetKey={activeRoomId}
                        className="font-semibold text-[var(--text-primary)]"
                      />{' '}
                      ملزمة وملف
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>
                      <AnimatedCounter
                        value={data.exams.length}
                        resetKey={activeRoomId}
                        className="font-semibold text-[var(--text-primary)]"
                      />{' '}
                      موعد قادم
                    </span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowGradeCalculator(true)}
                    className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] shadow-[var(--card-shadow)] text-xs font-semibold text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5 shrink-0" />
                    <span>حاسبة السعي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowShareModal(true)}
                    className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>مشاركة و QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAboutDeveloper(true)}
                    className="btn-tactile hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>حول المنصة</span>
                  </button>
                  <PWAInstallButton />
                </div>
              </div>
            </div>

            {activeTab !== 'rep' && (
              <LiveClassStatusBanner
                schedule={data.schedule}
                onOpenSchedule={() => setActiveTab('schedule')}
              />
            )}

            {/* Active View (keyed by data.roomId to prevent cross-room state leakage) */}
            {activeTab === 'announcements' && (
              <AnnouncementsView
                key={data.roomId}
                announcements={data.announcements}
                subjects={data.subjects}
                materials={data.materials}
                exams={data.exams}
                contributors={data.contributors ?? []}
                activeRoom={activeRoom}
                repRole={repRole}
                acknowledgedIds={acknowledgedIds}
                pollVotes={pollVotes}
                notificationPermission={notificationPermission}
                onRequestNotifications={handleRequestNotifications}
                onAcknowledgeUrgent={handleAcknowledgeUrgent}
                onVotePoll={handleVotePoll}
                onAddQuestion={handleAddQuestion}
                onReplyQuestion={handleReplyQuestion}
                onTogglePin={handleTogglePin}
                onDeleteAnnouncement={handleDeleteAnnouncement}
                onPreview={setPreviewTarget}
                onNotify={notify}
              />
            )}

            {activeTab === 'materials' && (
              <MaterialsView
                key={data.roomId}
                subjects={data.subjects}
                materials={data.materials}
                contributors={data.contributors ?? []}
                activeRoom={activeRoom}
                materialsUpdatedAt={data.materialsUpdatedAt}
                onPreview={setPreviewTarget}
                onNotify={notify}
              />
            )}

            {activeTab === 'schedule' && (
              <ScheduleView
                key={data.roomId}
                schedule={data.schedule}
                exams={data.exams}
                cohortTitle={data.meta.cohortTitle}
                scheduleUpdatedAt={data.scheduleUpdatedAt}
                onNotify={notify}
              />
            )}

            {activeTab === 'rep' && (
              <RepPortalView
                key={data.roomId}
                data={data}
                activeRoom={activeRoom}
                repRole={repRole}
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onVerifyPasscode={handleVerifyPasscode}
                onLock={handleLockRep}
                onAddAnnouncement={handleAddAnnouncement}
                onTogglePin={handleTogglePin}
                onDeleteAnnouncement={handleDeleteAnnouncement}
                onAddSubject={handleAddSubject}
                onDeleteSubject={handleDeleteSubject}
                onAddMaterial={handleAddMaterial}
                onDeleteMaterial={handleDeleteMaterial}
                onSaveScheduleEntry={handleSaveScheduleEntry}
                onDeleteScheduleEntry={handleDeleteScheduleEntry}
                onSaveExamEntry={handleSaveExamEntry}
                onDeleteExamEntry={handleDeleteExamEntry}
                onAddContributor={handleAddContributor}
                onDeleteContributor={handleDeleteContributor}
                onGenerateAssistantPasscode={handleGenerateAssistantPasscode}
                onRevokeAssistantPasscode={handleRevokeAssistantPasscode}
                onOpenShareModal={() => setShowShareModal(true)}
                onResetDemoData={handleResetDemoData}
                onNotify={notify}
              />
            )}
            </div>

            <DesktopSidebar
              data={data}
              activeRoom={activeRoom}
              rooms={rooms}
              savedRooms={savedRooms}
              onSelectRoom={(id) => handleSelectRoom(id)}
              onOpenRoomSelector={() => setShowRoomModal(true)}
              onOpenShareModal={() => setShowShareModal(true)}
              onOpenGradeCalculator={() => setShowGradeCalculator(true)}
              onNavigateTab={setActiveTab}
              onNotify={notify}
            />
          </div>
        )}
      </main>

      <DeveloperFooter
        hasBottomNav={true}
        maxWidthClass="max-w-[752px] lg:max-w-[1080px]"
        onOpenAbout={() => setShowAboutDeveloper(true)}
        onNotify={notify}
      />

      <RoomSelectorModal
        mode="modal"
        isOpen={showRoomModal}
        rooms={rooms}
        savedRooms={savedRooms}
        activeRoomId={activeRoomId}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onClose={() => setShowRoomModal(false)}
        onSelectRoom={handleSelectRoom}
        onRemoveSavedRoom={handleRemoveSavedRoom}
        onCreateRoom={handleCreateRoom}
        onNotify={notify}
      />

      <RoomShareModal
        isOpen={showShareModal}
        room={activeRoom}
        onClose={() => setShowShareModal(false)}
        onNotify={notify}
      />

      <PasscodeModal
        isOpen={showPasscodeModal}
        activeRoom={activeRoom}
        onClose={() => setShowPasscodeModal(false)}
        onVerify={async (code) => {
          const ok = await handleVerifyPasscode(code);
          if (ok) setActiveTab('rep');
          return ok;
        }}
      />

      <PreviewModal
        item={previewTarget}
        onClose={() => setPreviewTarget(null)}
        onDownloadSuccess={() => notify('بدأ تحميل الملف.')}
      />

      {data && activeRoom && (
        <GradeCalculatorModal
          isOpen={showGradeCalculator}
          roomId={data.roomId}
          roomName={data.meta.roomName}
          subjects={data.subjects}
          onClose={() => setShowGradeCalculator(false)}
          onNotify={notify}
        />
      )}

      <AboutDeveloperModal
        isOpen={showAboutDeveloper}
        onClose={() => setShowAboutDeveloper(false)}
        onNotify={notify}
      />

      <Toast />
    </div>
  );
}
