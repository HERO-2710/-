import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  ActivityLogEntry,
  Announcement,
  AuthenticatedRoomSession,
  ContributorHonor,
  CreateRoomInput,
  CreateRoomOutcome,
  ExamEntry,
  HubData,
  JoinByRoleCodeInput,
  NavTab,
  RepRole,
  RoomInfo,
  RoomRole,
  SavedRoomRecord,
  ScheduleEntry,
  SemesterTerm,
  StudyMaterial,
  Subject,
} from './types/hub';
import {
  addSavedRoom,
  clearRepAuthToken,
  clearRoomSession,
  dataService,
  fetchRoomMembers,
  getAcknowledgedAnnouncementIds,
  getActiveRoomId,
  getNotificationPermission,
  getPollVotes,
  getRegisteredStudentNameForRoom,
  getRepSessionRole,
  getRoomDataStorageKey,
  getRoomSession,
  getSavedRooms,
  getSemesterLabel,
  getSyncStatus,
  hasInMemoryRoomToken,
  initDataService,
  isRoomExpired,
  markAnnouncementAcknowledged,
  normalizeMemberName,
  recordPollVote,
  registerStudentMember,
  removeRoomMember,
  removeSavedRoom,
  requestUrgentNotificationPermission,
  resolveSubjectSemester,
  RoomExpiredError,
  saveRegisteredStudentNameForRoom,
  sendUrgentBrowserNotification,
  setActiveRoomId,
  setRepSessionRole,
  setRoomSession,
  syncStudentEngagement,
  validateTripleName,
  WebNotificationState,
} from './services/dataService';
import { getInstitutionCategoryLabel, getStudyShiftLabel } from './data/iraqHigherEd2026';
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
  Clock,
  Users,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import { TopBar } from './components/TopBar';
import { AnnouncementsView } from './components/AnnouncementsView';
import { MaterialsView } from './components/MaterialsView';
import { ScheduleView } from './components/ScheduleView';
import { AdminSection, RepPortalView } from './components/RepPortalView';
import { PasscodeModal } from './components/PasscodeModal';
import { PreviewModal, PreviewTarget } from './components/PreviewModal';
import { RoomSelectorModal } from './components/RoomSelectorModal';
import { RoomShareModal } from './components/RoomShareModal';
import { LiveClassStatusBanner } from './components/LiveClassStatusBanner';
import { GradeCalculatorModal } from './components/GradeCalculatorModal';
import { DeveloperFooter, AboutDeveloperModal } from './components/DeveloperCredits';
import { DesktopSidebar } from './components/DesktopSidebar';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AnimatedModal } from './components/AnimatedModal';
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
  const [roomSession, setRoomSessionState] = useState<AuthenticatedRoomSession | null>(() =>
    getRoomSession(getActiveRoomId())
  );
  const [expiredNotice, setExpiredNotice] = useState<string | null>(null);
  const [initialGatewayRole, setInitialGatewayRole] = useState<RoomRole | null>(null);
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showGradeCalculator, setShowGradeCalculator] = useState(false);
  const [showAboutDeveloper, setShowAboutDeveloper] = useState(false);
  const [repInitialSection, setRepInitialSection] = useState<AdminSection | undefined>(undefined);
  const [showStudentNamePrompt, setShowStudentNamePrompt] = useState(false);
  const [studentPromptName, setStudentPromptName] = useState('');
  const [studentPromptError, setStudentPromptError] = useState('');
  const [savingStudentName, setSavingStudentName] = useState(false);

  const [data, setData] = useState<HubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('announcements');
  const [repRole, setRepRole] = useState<RepRole | null>(null);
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
  const isPrimaryAdmin = repRole === 'representative' || repRole === 'department_head';
  const isDepartmentHead = repRole === 'department_head';

  const activeRoom = useMemo(
    () => rooms.find((r) => r.roomId === activeRoomId) ?? null,
    [rooms, activeRoomId]
  );

  const notify = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    ToastManager.show(text, tone);
  }, []);

  const handleRoomExpired = useCallback(
    (message?: string, roomIdToClear?: string | null) => {
      const targetClearId = roomIdToClear ?? activeRoomId;
      const msg =
        message ||
        'انتهت الفترة الزمنية لهذه الغرفة الدراسية وتم إغلاقها وحذف بياناتها تلقائياً';
      clearRoomSession(targetClearId);
      setActiveRoomId(null);
      setActiveRoomIdState(null);
      setRoomSessionState(null);
      setRepRole(null);
      setData(null);
      setAcknowledgedIds([]);
      setPollVotes({});
      setShowRoomModal(false);
      setShowShareModal(false);
      setShowPasscodeModal(false);
      setShowGradeCalculator(false);
      setInitialGatewayRole(null);
      setExpiredNotice(msg);
      syncRoomQueryUrl(null);
      notify(msg, 'error');
    },
    [activeRoomId, notify]
  );

  useEffect(() => {
    if (roomSession?.role === 'student' && !repRole && activeTab === 'rep') {
      setActiveTab('announcements');
    }
  }, [roomSession, repRole, activeTab]);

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
        const mode = await initDataService();
        const allRooms = await dataService.listRooms();
        if (!active) return;
        setRooms(allRooms);

        const params = new URLSearchParams(window.location.search);
        const queryRoomCode = params.get('room')?.trim();

        let targetRoom: RoomInfo | undefined;
        let enteredViaDeepLink = false;

        if (queryRoomCode) {
          targetRoom = allRooms.find(
            (r) =>
              (r.studentCode || r.roomCode).toUpperCase() === queryRoomCode.toUpperCase()
          );
          if (targetRoom) {
            enteredViaDeepLink = true;
          } else {
            notify(`لم يتم العثور على غرفة بالرمز «${queryRoomCode}» أو انتهت صلاحيتها.`, 'error');
            syncRoomQueryUrl(null);
          }
        }

        if (!targetRoom && !queryRoomCode) {
          const storedRoomId = getActiveRoomId();
          targetRoom = storedRoomId
            ? allRooms.find((r) => r.roomId === storedRoomId)
            : undefined;
          if (storedRoomId && !targetRoom) {
            clearRoomSession(storedRoomId);
            setActiveRoomId(null);
            setActiveRoomIdState(null);
          }
        }

        if (targetRoom && isRoomExpired(targetRoom.expiresAt)) {
          if (active) {
            handleRoomExpired(
              'انتهت الفترة الزمنية لهذه الغرفة الدراسية وتم إغلاقها وحذف بياناتها تلقائياً',
              targetRoom.roomId
            );
          }
          return;
        }

        if (targetRoom) {
          try {
            const loaded = await dataService.load(targetRoom.roomId);
            if (!active) return;

            let nextSession: AuthenticatedRoomSession | null = null;
            let nextRepRole: RepRole | null = null;

            const studentCode = targetRoom.studentCode || targetRoom.roomCode;
            const existingSession = getRoomSession(targetRoom.roomId);
            const savedStudentName =
              getRegisteredStudentNameForRoom(targetRoom.roomId) ||
              (existingSession?.role === 'student' &&
              existingSession.displayName &&
              existingSession.displayName !== 'طالب' &&
              existingSession.displayName !== 'طالب في الدفعة'
                ? existingSession.displayName
                : '');
            let promptForStudentName = false;

            if (enteredViaDeepLink) {
              try {
                const joined = await dataService.joinByRoleCode({
                  role: 'student',
                  accessCode: studentCode,
                  roomId: targetRoom.roomId,
                  displayName: savedStudentName || undefined,
                  isSilentRefresh: !savedStudentName,
                });
                nextSession = joined.session;
                if (joined.memberCount !== undefined) {
                  loaded.memberCount = joined.memberCount;
                }
                nextRepRole = null;
              } catch {
                nextSession = {
                  roomId: targetRoom.roomId,
                  role: 'student',
                  displayName: savedStudentName || 'طالب',
                  expiresAt: targetRoom.expiresAt,
                  authenticatedAt: new Date().toISOString(),
                };
              }
              if (!savedStudentName && !targetRoom.isDemo) {
                promptForStudentName = true;
              }
            } else if (mode === 'cloud') {
              if (hasInMemoryRoomToken(targetRoom.roomId) && existingSession) {
                nextSession = existingSession;
                nextRepRole = getRepSessionRole(targetRoom.roomId);
              } else {
                try {
                  const joined = await dataService.joinByRoleCode({
                    role: 'student',
                    accessCode: studentCode,
                    roomId: targetRoom.roomId,
                    displayName: savedStudentName || undefined,
                    isSilentRefresh: true,
                  });
                  nextSession = joined.session;
                  if (joined.memberCount !== undefined) {
                    loaded.memberCount = joined.memberCount;
                  }
                } catch {
                  nextSession = {
                    roomId: targetRoom.roomId,
                    role: 'student',
                    displayName: savedStudentName || 'طالب',
                    expiresAt: targetRoom.expiresAt,
                    authenticatedAt: new Date().toISOString(),
                  };
                }
                nextRepRole = null;
              }
            } else {
              nextRepRole = getRepSessionRole(targetRoom.roomId);
              nextSession =
                existingSession ?? {
                  roomId: targetRoom.roomId,
                  role:
                    nextRepRole === 'department_head'
                      ? 'department_head'
                      : nextRepRole === 'representative'
                      ? 'representative'
                      : 'student',
                  displayName:
                    nextRepRole === 'department_head'
                      ? targetRoom.headName || 'رئيس القسم'
                      : nextRepRole === 'representative'
                      ? targetRoom.repName || 'ممثل الشعبة'
                      : savedStudentName || 'طالب',
                  expiresAt: targetRoom.expiresAt,
                  authenticatedAt: new Date().toISOString(),
                };
            }

            if (!active) return;
            setActiveRoomId(targetRoom.roomId);
            setActiveRoomIdState(targetRoom.roomId);
            setData(loaded);
            setRoomSessionState(nextSession);
            setRoomSession(targetRoom.roomId, nextSession);
            setRepRole(nextRepRole);
            setRepSessionRole(targetRoom.roomId, nextRepRole);
            setSavedRooms(
              addSavedRoom(targetRoom.roomId, nextSession?.role, nextSession?.displayName)
            );
            setAcknowledgedIds(getAcknowledgedAnnouncementIds(targetRoom.roomId));
            setPollVotes(getPollVotes(targetRoom.roomId));
            setLastSavedAt(new Date().toISOString());
            setExpiredNotice(null);
            if (promptForStudentName) {
              setStudentPromptName('');
              setStudentPromptError('');
              setShowStudentNamePrompt(true);
            }
            syncRoomQueryUrl(studentCode);

            if (enteredViaDeepLink) {
              notify(`تم الدخول بصفة طالب (قراءة فقط) إلى: ${targetRoom.roomName}`);
            }
          } catch (err) {
            if (err instanceof RoomExpiredError && active) {
              handleRoomExpired(err.message, targetRoom.roomId);
            } else {
              throw err;
            }
          }
        } else {
          setActiveRoomId(null);
          setActiveRoomIdState(null);
          setRoomSessionState(null);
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
  }, [notify, handleRoomExpired]);

  async function handleJoinByRoleCode(input: JoinByRoleCodeInput): Promise<void> {
    try {
      const joined = await dataService.joinByRoleCode(input);
      const { room, session } = joined;

      if (isRoomExpired(room.expiresAt)) {
        handleRoomExpired(undefined, room.roomId);
        return;
      }

      const [loaded, allRooms] = await Promise.all([
        dataService.load(room.roomId),
        dataService.listRooms(),
      ]);

      if (joined.memberCount !== undefined) {
        loaded.memberCount = joined.memberCount;
      }

      if (session.role === 'student' && input.displayName && validateTripleName(input.displayName)) {
        saveRegisteredStudentNameForRoom(room.roomId, session.displayName);
      }

      const nextRepRole: RepRole | null =
        session.role === 'student'
          ? null
          : session.role === 'department_head'
          ? 'department_head'
          : 'representative';

      setRooms(allRooms);
      setActiveRoomId(room.roomId);
      setActiveRoomIdState(room.roomId);
      setData(loaded);
      setRoomSessionState(session);
      setRoomSession(room.roomId, session);
      setRepRole(nextRepRole);
      setRepSessionRole(room.roomId, nextRepRole);
      setSavedRooms(addSavedRoom(room.roomId, session.role, session.displayName));
      setAcknowledgedIds(getAcknowledgedAnnouncementIds(room.roomId));
      setPollVotes(getPollVotes(room.roomId));
      setPreviewTarget(null);
      setShowRoomModal(false);
      setShowShareModal(false);
      setShowPasscodeModal(false);
      setShowGradeCalculator(false);
      setExpiredNotice(null);
      setInitialGatewayRole(null);
      setRepInitialSection(undefined);
      setLastSavedAt(new Date().toISOString());
      setActiveTab(nextRepRole ? 'rep' : 'announcements');
      syncRoomQueryUrl(room.studentCode || room.roomCode);

      if (
        session.role === 'student' &&
        !room.isDemo &&
        input.isSilentRefresh &&
        !getRegisteredStudentNameForRoom(room.roomId)
      ) {
        setStudentPromptName('');
        setStudentPromptError('');
        setShowStudentNamePrompt(true);
      }

      const roleLabel =
        session.role === 'department_head'
          ? 'رئيس القسم'
          : session.role === 'representative'
          ? 'ممثل الشعبة'
          : 'طالب (قراءة فقط)';
      notify(`تم الدخول بصفة ${roleLabel} إلى: ${room.roomName}`);
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message);
        throw err;
      }
      throw err instanceof Error ? err : new Error('تعذر الدخول إلى الغرفة.');
    }
  }

  async function handleSelectRoom(roomId: string) {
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
      if (isRoomExpired(targetRoom.expiresAt)) {
        handleRoomExpired(undefined, targetRoom.roomId);
        setLoading(false);
        return;
      }

      const studentCode = targetRoom.studentCode || targetRoom.roomCode;
      const savedStudentName = getRegisteredStudentNameForRoom(targetRoom.roomId);
      await handleJoinByRoleCode({
        role: 'student',
        accessCode: studentCode,
        roomId: targetRoom.roomId,
        displayName: savedStudentName || undefined,
        isSilentRefresh: !savedStudentName,
      });
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, roomId);
      } else {
        setLoadError('تعذر تحميل بيانات الغرفة المختارة.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateRoom(input: CreateRoomInput): Promise<CreateRoomOutcome> {
    const outcome = await dataService.createRoom(input);
    if (outcome.status === 'created') {
      const updatedRooms = await dataService.listRooms();
      setRooms(updatedRooms);
      const createdSession = outcome.result.session;
      setSavedRooms(
        addSavedRoom(
          outcome.result.room.roomId,
          createdSession?.role ?? 'representative',
          createdSession?.displayName ?? input.repName
        )
      );
      if (createdSession) {
        setRoomSession(outcome.result.room.roomId, createdSession);
        setRepSessionRole(
          outcome.result.room.roomId,
          createdSession.role === 'department_head' ? 'department_head' : 'representative'
        );
      }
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
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, activeRoomId);
        return;
      }
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ التغييرات.';
      notify(msg, 'error');
    }
  }

  async function handleVerifyPasscode(
    code: string,
    role?: RoomRole,
    displayName?: string
  ): Promise<boolean> {
    if (!activeRoomId) return false;
    try {
      const res = await dataService.verifyRepPasscode(activeRoomId, code, role, displayName);
      if (res.valid && res.role) {
        setRepRole(res.role);
        setRepSessionRole(activeRoomId, res.role);
        if (res.session) {
          setRoomSessionState(res.session);
          setRoomSession(activeRoomId, res.session);
          setSavedRooms(
            addSavedRoom(activeRoomId, res.session.role, res.session.displayName)
          );
        }
        if (dataService.adapterType === 'cloud') {
          try {
            const updatedRooms = await dataService.listRooms();
            setRooms(updatedRooms);
          } catch {
            // Non-fatal refresh
          }
        }
        notify(
          res.role === 'department_head'
            ? 'تم تفعيل وضع إشراف ورقابة رئيس القسم.'
            : res.role === 'representative'
            ? 'تم تفعيل وضع ممثل الشعبة بنجاح.'
            : 'تم الدخول بصلاحيات مساعد الممثل (الملازم والجدول).'
        );
        return true;
      }
      return false;
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, activeRoomId);
        return false;
      }
      throw err;
    }
  }

  function handleLockRep() {
    setRepRole(null);
    setRepInitialSection(undefined);
    setRepSessionRole(activeRoomId, null);
    clearRepAuthToken(activeRoomId);
    if (activeRoomId && activeRoom) {
      const savedStudentName = getRegisteredStudentNameForRoom(activeRoomId);
      const studentSession: AuthenticatedRoomSession = {
        roomId: activeRoomId,
        role: 'student',
        displayName: savedStudentName || 'طالب',
        expiresAt: activeRoom.expiresAt,
        authenticatedAt: new Date().toISOString(),
      };
      setRoomSessionState(studentSession);
      setRoomSession(activeRoomId, studentSession);
      if (dataService.adapterType === 'cloud') {
        void dataService
          .joinByRoleCode({
            role: 'student',
            accessCode: activeRoom.studentCode || activeRoom.roomCode,
            roomId: activeRoomId,
            displayName: savedStudentName || undefined,
            isSilentRefresh: true,
          })
          .catch(() => {
            // Non-fatal token downgrade
          });
      }
    }
    if (activeTab === 'rep') {
      setActiveTab('announcements');
    }
    notify('تم قفل الجلسة الإدارية والتحويل إلى وضع القراءة فقط.');
  }

  function handleTopBarRepAction() {
    if (isRepUnlocked) {
      handleLockRep();
    } else if (roomSession?.role === 'student') {
      setInitialGatewayRole(null);
      setShowRoomModal(true);
    } else {
      setRepInitialSection(undefined);
      setShowPasscodeModal(true);
    }
  }

  function openRosterSection() {
    if (!isPrimaryAdmin) return;
    setRepInitialSection('roster');
    setActiveTab('rep');
  }

  // Student Engagement Handlers (isolated to activeRoomId)
  async function handleAcknowledgeUrgent(announcementId: string) {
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

    if (dataService.adapterType === 'cloud') {
      setData(next);
      try {
        const synced = await syncStudentEngagement(activeRoomId, {
          type: 'ack',
          announcementId,
        });
        if (synced) setData(synced);
        setLastSavedAt(new Date().toISOString());
        notify('تم تسجيل تأكيد علمك بالتبليغ العاجل.');
      } catch (err) {
        if (err instanceof RoomExpiredError) {
          handleRoomExpired(err.message, activeRoomId);
          return;
        }
        notify(err instanceof Error ? err.message : 'تعذر مزامنة تأكيد العلم.', 'error');
      }
      return;
    }

    persistData(next, 'تم تسجيل تأكيد علمك بالتبليغ العاجل.');
  }

  async function handleVotePoll(announcementId: string, optionId: string) {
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

    if (dataService.adapterType === 'cloud') {
      setData(next);
      try {
        const synced = await syncStudentEngagement(activeRoomId, {
          type: 'vote',
          announcementId,
          optionId,
        });
        if (synced) setData(synced);
        setLastSavedAt(new Date().toISOString());
        notify('تم تسجيل صوتك في الاستبيان.');
      } catch (err) {
        if (err instanceof RoomExpiredError) {
          handleRoomExpired(err.message, activeRoomId);
          return;
        }
        notify(err instanceof Error ? err.message : 'تعذر تسجيل الصوت.', 'error');
      }
      return;
    }

    persistData(next, 'تم تسجيل صوتك في الاستبيان.');
  }

  // Announcements Handlers (isolated to activeRoomId)
  async function handleAddQuestion(announcementId: string, author: string, text: string) {
    if (!activeRoomId || !data) return;

    if (dataService.adapterType === 'cloud') {
      try {
        const synced = await syncStudentEngagement(activeRoomId, {
          type: 'question',
          announcementId,
          author,
          text,
        });
        if (synced) setData(synced);
        setLastSavedAt(new Date().toISOString());
        notify('تم إرسال استفسارك بنجاح.');
      } catch (err) {
        if (err instanceof RoomExpiredError) {
          handleRoomExpired(err.message, activeRoomId);
          return;
        }
        notify(err instanceof Error ? err.message : 'تعذر إرسال الاستفسار.', 'error');
      }
      return;
    }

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

  function getActorMeta(): { actorName: string; actorRole: RoomRole } {
    const actorRole: RoomRole = isDepartmentHead ? 'department_head' : 'representative';
    const actorName =
      roomSession?.displayName?.trim() ||
      (isDepartmentHead
        ? activeRoom?.headName || 'رئيس القسم'
        : data?.meta.repName || 'ممثل الشعبة');
    return { actorName, actorRole };
  }

  function appendLocalActivityLog(
    current: HubData,
    actionType: string,
    targetTitle?: string
  ): ActivityLogEntry[] {
    const { actorName, actorRole } = getActorMeta();
    const entry: ActivityLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roomId: current.roomId,
      actorName,
      actorRole,
      actionType,
      targetTitle: targetTitle || actionType,
      createdAt: new Date().toISOString(),
    };
    return [entry, ...(current.activityLogs ?? [])].slice(0, 60);
  }

  function handleReplyQuestion(announcementId: string, questionId: string, answer: string) {
    if (!data || !isPrimaryAdmin) return;
    const { actorName, actorRole } = getActorMeta();
    const next: HubData = {
      ...data,
      announcements: data.announcements.map((a) =>
        a.id === announcementId
          ? {
              ...a,
              questions: a.questions.map((q) =>
                q.id === questionId
                  ? {
                      ...q,
                      answer,
                      answeredAt: new Date().toISOString(),
                      isRep: true,
                      answeredByName: actorName,
                      answeredByRole: actorRole,
                    }
                  : q
              ),
            }
          : a
      ),
      activityLogs: appendLocalActivityLog(data, 'reply_question', 'الرد على استفسار طالب'),
    };
    persistData(next, isDepartmentHead ? 'تم نشر رد رئيس القسم.' : 'تم نشر رد ممثل الشعبة.');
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
    if (!data || !isPrimaryAdmin) return;
    const { actorName, actorRole } = getActorMeta();
    const safeCategory =
      ann.category === 'official' && !isDepartmentHead ? 'general' : ann.category;
    const created: Announcement = {
      ...ann,
      category: safeCategory,
      createdByName: ann.createdByName || actorName,
      createdByRole: isDepartmentHead ? 'department_head' : 'representative',
      id: `ann-${Date.now()}`,
      roomId: data.roomId,
      createdAt: new Date().toISOString(),
      questions: [],
    };
    const next: HubData = {
      ...data,
      announcements: [created, ...data.announcements],
      activityLogs: appendLocalActivityLog(data, 'create_announcement', created.title),
    };
    persistData(next, 'تم نشر التبليغ للغرفة بنجاح.');
    if (created.category === 'urgent' || created.category === 'official') {
      sendUrgentBrowserNotification(created.title, created.body);
    }
  }

  function handleTogglePin(announcementId: string) {
    if (!data || !isPrimaryAdmin) return;
    const next: HubData = {
      ...data,
      announcements: data.announcements.map((a) =>
        a.id === announcementId ? { ...a, isPinned: !a.isPinned } : a
      ),
      activityLogs: appendLocalActivityLog(data, 'toggle_pin', 'تحديث تثبيت تبليغ'),
    };
    persistData(next, 'تم تحديث حالة التثبيت.');
  }

  function handleDeleteAnnouncement(announcementId: string) {
    if (!data || !isPrimaryAdmin) return;
    const target = data.announcements.find((a) => a.id === announcementId);
    if (
      target &&
      (target.category === 'official' || target.createdByRole === 'department_head') &&
      !isDepartmentHead
    ) {
      notify('التوجيهات الرسمية الصادرة عن رئيس القسم محمية ولا يمكن حذفها.', 'error');
      return;
    }
    const next: HubData = {
      ...data,
      announcements: data.announcements.filter((a) => a.id !== announcementId),
      activityLogs: appendLocalActivityLog(data, 'delete_announcement', target?.title),
    };
    persistData(next, 'تم حذف التبليغ.');
  }

  // Subjects & Materials Handlers (allowed for rep/head + assistant; deletes restricted to primary admin)
  function handleAddSubject(subj: Omit<Subject, 'id' | 'roomId' | 'updatedAt'>) {
    if (!data || !repRole) return;
    const { actorName, actorRole } = getActorMeta();
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const created: Subject = {
      ...subj,
      createdByName: subj.createdByName || actorName,
      createdByRole: subj.createdByRole || actorRole,
      id: `sub-${Date.now()}`,
      roomId: data.roomId,
      updatedAt: today,
    };
    const next: HubData = {
      ...data,
      subjects: [...data.subjects, created],
      materialsUpdatedAt: nowIso,
      activityLogs: appendLocalActivityLog(data, 'create_subject', created.name),
    };
    persistData(next, 'تمت إضافة المادة الدراسية.');
  }

  function handleDeleteSubject(subjectId: string) {
    if (!data || !isPrimaryAdmin) return;
    const target = data.subjects.find((s) => s.id === subjectId);
    const next: HubData = {
      ...data,
      subjects: data.subjects.filter((s) => s.id !== subjectId),
      materials: data.materials.filter((m) => m.subjectId !== subjectId),
      materialsUpdatedAt: new Date().toISOString(),
      activityLogs: appendLocalActivityLog(data, 'delete_subject', target?.name),
    };
    persistData(next, 'تم حذف المادة وملفاتها المرتبطة.');
  }

  function handleAddMaterial(mat: Omit<StudyMaterial, 'id' | 'roomId' | 'uploadedAt'>) {
    if (!data || !repRole) return;
    const { actorName, actorRole } = getActorMeta();
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const created: StudyMaterial = {
      ...mat,
      createdByName: mat.createdByName || actorName,
      createdByRole: mat.createdByRole || actorRole,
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
      activityLogs: appendLocalActivityLog(data, 'upload_material', created.title),
    };
    persistData(next, 'تمت إضافة الملزمة بنجاح.');
  }

  function handleAddMaterialWithSubject({
    semester,
    subjectName,
    material,
  }: {
    semester: SemesterTerm;
    subjectName: string;
    material: Omit<StudyMaterial, 'id' | 'roomId' | 'uploadedAt' | 'subjectId'>;
  }) {
    if (!data || !repRole) return;
    const { actorName, actorRole } = getActorMeta();
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const cleanedSubjectName = subjectName.trim().replace(/\s+/g, ' ');
    const existingSubject = data.subjects.find(
      (s) =>
        resolveSubjectSemester(s) === semester &&
        normalizeMemberName(s.name) === normalizeMemberName(cleanedSubjectName)
    );

    let nextSubjects = data.subjects;
    let targetSubjectId = existingSubject?.id;
    let resolvedSubjectName = existingSubject?.name ?? cleanedSubjectName;

    if (!existingSubject) {
      const generatedId = `sub-${Date.now()}`;
      const newSubject: Subject = {
        id: generatedId,
        roomId: data.roomId,
        name: cleanedSubjectName,
        code: `SUB-${String(data.subjects.length + 1).padStart(3, '0')}`,
        instructor: actorName,
        term: getSemesterLabel(semester),
        semester,
        description: `مادة مضافة تلقائياً ضمن ${getSemesterLabel(semester)}.`,
        updatedAt: today,
        createdByName: actorName,
        createdByRole: actorRole,
      };
      nextSubjects = [...data.subjects, newSubject];
      targetSubjectId = generatedId;
      resolvedSubjectName = newSubject.name;
    } else {
      nextSubjects = data.subjects.map((s) =>
        s.id === existingSubject.id ? { ...s, updatedAt: today } : s
      );
    }

    const createdMaterial: StudyMaterial = {
      ...material,
      id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      roomId: data.roomId,
      subjectId: targetSubjectId!,
      semester,
      subjectName: resolvedSubjectName,
      materialCategory: material.materialCategory ?? material.type,
      createdByName: material.createdByName || actorName,
      createdByRole: material.createdByRole || actorRole,
      uploadedAt: today,
    };

    const next: HubData = {
      ...data,
      subjects: nextSubjects,
      materials: [createdMaterial, ...data.materials],
      materialsUpdatedAt: nowIso,
      activityLogs: appendLocalActivityLog(
        data,
        'upload_material',
        `${createdMaterial.title} (${resolvedSubjectName})`
      ),
    };
    persistData(
      next,
      existingSubject
        ? 'تمت إضافة الملف إلى مجلد المادة بنجاح.'
        : `تم إنشاء مجلد مادة «${resolvedSubjectName}» وإضافة الملف بنجاح.`
    );
  }

  async function handleRefreshRoomMembers() {
    if (!activeRoomId || !isPrimaryAdmin) return;
    try {
      const res = await fetchRoomMembers(activeRoomId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              members: res.members,
              memberCount: res.totalCount,
            }
          : prev
      );
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, activeRoomId);
      }
    }
  }

  async function handleRemoveRoomMember(memberId: string) {
    if (!activeRoomId || !isPrimaryAdmin || !data) return;
    try {
      const res = await removeRoomMember(activeRoomId, memberId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              members: (prev.members ?? []).filter((m) => m.id !== memberId),
              memberCount: res.totalCount,
            }
          : prev
      );
      await handleRefreshRoomMembers();
      notify('تمت إزالة العضو من كشف طلبة الشعبة.');
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, activeRoomId);
        return;
      }
      notify(err instanceof Error ? err.message : 'تعذر إزالة العضو.', 'error');
    }
  }

  async function handleSubmitStudentPromptName(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRoomId || !activeRoom) return;
    const validation = validateTripleName(studentPromptName);
    if (!validation.valid) {
      setStudentPromptError(validation.error || 'يرجى كتابة الاسم الثلاثي كاملاً.');
      return;
    }
    setSavingStudentName(true);
    setStudentPromptError('');
    try {
      const res = await registerStudentMember(activeRoomId, validation.cleaned);
      saveRegisteredStudentNameForRoom(activeRoomId, validation.cleaned);
      const updatedSession: AuthenticatedRoomSession = {
        roomId: activeRoomId,
        role: 'student',
        displayName: validation.cleaned,
        expiresAt: activeRoom.expiresAt,
        authenticatedAt: new Date().toISOString(),
      };
      setRoomSessionState(updatedSession);
      setRoomSession(activeRoomId, updatedSession);
      setSavedRooms(addSavedRoom(activeRoomId, 'student', validation.cleaned));
      setData((prev) =>
        prev
          ? {
              ...prev,
              memberCount: res.totalCount,
            }
          : prev
      );
      setShowStudentNamePrompt(false);
      setStudentPromptName('');
      notify(`تم تسجيل اسمك (${validation.cleaned}) في كشف طلبة الشعبة.`);
    } catch (err) {
      setStudentPromptError(
        err instanceof Error ? err.message : 'تعذر تسجيل الاسم في كشف الشعبة.'
      );
    } finally {
      setSavingStudentName(false);
    }
  }

  function handleDeleteMaterial(materialId: string) {
    if (!data || !isPrimaryAdmin) return;
    const target = data.materials.find((m) => m.id === materialId);
    const next: HubData = {
      ...data,
      materials: data.materials.filter((m) => m.id !== materialId),
      materialsUpdatedAt: new Date().toISOString(),
      activityLogs: appendLocalActivityLog(data, 'delete_material', target?.title),
    };
    persistData(next, 'تم حذف الملف.');
  }

  // Schedule & Exams Handlers (allowed for rep/head + assistant; deletes restricted to primary admin)
  function handleSaveScheduleEntry(entry: Omit<ScheduleEntry, 'id' | 'roomId'>, existingId?: string) {
    if (!data || !repRole) return;
    const { actorName, actorRole } = getActorMeta();
    const stamped = {
      ...entry,
      createdByName: entry.createdByName || actorName,
      createdByRole: entry.createdByRole || actorRole,
    };
    const nextSchedule = existingId
      ? data.schedule.map((item) =>
          item.id === existingId ? { ...stamped, id: existingId, roomId: data.roomId } : item
        )
      : [...data.schedule, { ...stamped, id: `sch-${Date.now()}`, roomId: data.roomId }];

    persistData(
      {
        ...data,
        schedule: nextSchedule,
        scheduleUpdatedAt: new Date().toISOString(),
        activityLogs: appendLocalActivityLog(
          data,
          existingId ? 'update_schedule' : 'create_schedule',
          entry.subjectName
        ),
      },
      existingId ? 'تم تحديث الحصة في الجدول.' : 'تمت إضافة الحصة إلى الجدول.'
    );
  }

  function handleDeleteScheduleEntry(id: string) {
    if (!data || !isPrimaryAdmin) return;
    const target = data.schedule.find((s) => s.id === id);
    persistData(
      {
        ...data,
        schedule: data.schedule.filter((item) => item.id !== id),
        scheduleUpdatedAt: new Date().toISOString(),
        activityLogs: appendLocalActivityLog(data, 'delete_schedule', target?.subjectName),
      },
      'تم حذف الحصة من الجدول.'
    );
  }

  function handleSaveExamEntry(entry: Omit<ExamEntry, 'id' | 'roomId'>, existingId?: string) {
    if (!data || !repRole) return;
    const { actorName, actorRole } = getActorMeta();
    const stamped = {
      ...entry,
      createdByName: entry.createdByName || actorName,
      createdByRole: entry.createdByRole || actorRole,
    };
    const nextExams = existingId
      ? data.exams.map((item) =>
          item.id === existingId ? { ...stamped, id: existingId, roomId: data.roomId } : item
        )
      : [...data.exams, { ...stamped, id: `ex-${Date.now()}`, roomId: data.roomId }];

    persistData(
      {
        ...data,
        exams: nextExams,
        scheduleUpdatedAt: new Date().toISOString(),
        activityLogs: appendLocalActivityLog(
          data,
          existingId ? 'update_exam' : 'create_exam',
          entry.title
        ),
      },
      existingId ? 'تم تحديث موعد الامتحان.' : 'تمت إضافة الموعد القادم.'
    );
  }

  function handleDeleteExamEntry(id: string) {
    if (!data || !isPrimaryAdmin) return;
    const target = data.exams.find((e) => e.id === id);
    persistData(
      {
        ...data,
        exams: data.exams.filter((item) => item.id !== id),
        scheduleUpdatedAt: new Date().toISOString(),
        activityLogs: appendLocalActivityLog(data, 'delete_exam', target?.title),
      },
      'تم حذف الموعد.'
    );
  }

  // Contributors Honor Board Handlers (Primary Admin Only, scoped to activeRoomId)
  function handleAddContributor(input: Omit<ContributorHonor, 'id' | 'roomId' | 'awardedAt'>) {
    if (!data || !isPrimaryAdmin) return;
    const { actorName, actorRole } = getActorMeta();
    const created: ContributorHonor = {
      ...input,
      createdByName: input.createdByName || actorName,
      createdByRole: input.createdByRole || actorRole,
      id: `con-${Date.now()}`,
      roomId: data.roomId,
      awardedAt: new Date().toISOString().slice(0, 10),
    };
    const next: HubData = {
      ...data,
      contributors: [created, ...(data.contributors ?? [])],
      activityLogs: appendLocalActivityLog(data, 'add_honor', created.studentName),
    };
    persistData(next, 'تم تكريم الطالب وإضافته إلى لوحة شرف الشعبة!');
  }

  function handleDeleteContributor(contributorId: string) {
    if (!data || !isPrimaryAdmin) return;
    const next: HubData = {
      ...data,
      contributors: (data.contributors ?? []).filter((c) => c.id !== contributorId),
      activityLogs: appendLocalActivityLog(data, 'delete_honor', 'إزالة تكريم طالب'),
    };
    persistData(next, 'تمت إزالة التكريم من لوحة الشرف.');
  }

  // Regenerate Student Access Code (STD-XXXX) when leaked (Primary Admin Only)
  async function handleRegenerateStudentCode() {
    if (!activeRoomId || !isPrimaryAdmin) return;
    try {
      const updatedRoom = await dataService.regenerateStudentCode(activeRoomId);
      const updatedRooms = await dataService.listRooms();
      setRooms(
        updatedRooms.map((r) => (r.roomId === activeRoomId ? updatedRoom : r))
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              meta: {
                ...prev.meta,
                roomCode: updatedRoom.studentCode || updatedRoom.roomCode,
              },
            }
          : prev
      );
      syncRoomQueryUrl(updatedRoom.studentCode || updatedRoom.roomCode);
      notify(
        `تم تجديد كود الطلاب بنجاح (${updatedRoom.studentCode || updatedRoom.roomCode}) وإبطال الكود السابق.`
      );
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, activeRoomId);
        return;
      }
      notify(err instanceof Error ? err.message : 'تعذر تجديد كود الطلاب.', 'error');
    }
  }

  // Assistant Passcode Management (Primary Admin Only)
  async function handleGenerateAssistantPasscode() {
    if (!activeRoomId || !isPrimaryAdmin) return;
    try {
      await dataService.generateAssistantPasscode(activeRoomId);
      const updatedRooms = await dataService.listRooms();
      setRooms(updatedRooms);
      notify('تم توليد رمز مساعد جديد لهذه الغرفة.');
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, activeRoomId);
        return;
      }
      notify('تعذر توليد رمز المساعد.', 'error');
    }
  }

  async function handleRevokeAssistantPasscode() {
    if (!activeRoomId || !isPrimaryAdmin) return;
    try {
      await dataService.revokeAssistantPasscode(activeRoomId);
      const updatedRooms = await dataService.listRooms();
      setRooms(updatedRooms);
      notify('تم إيقاف رمز المساعد بنجاح.');
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, activeRoomId);
        return;
      }
      notify('تعذر إيقاف رمز المساعد.', 'error');
    }
  }

  async function handleResetDemoData() {
    if (!activeRoomId || !isPrimaryAdmin) return;
    try {
      const fresh = await dataService.reset(activeRoomId);
      setData(fresh);
      setLastSavedAt(new Date().toISOString());
      notify('تمت استعادة بيانات هذه الغرفة بنجاح.');
    } catch (err) {
      if (err instanceof RoomExpiredError) {
        handleRoomExpired(err.message, activeRoomId);
        return;
      }
      notify('تعذر استعادة البيانات.', 'error');
    }
  }

  async function handleCopyActiveRoomCode() {
    if (!activeRoom) return;
    try {
      await navigator.clipboard.writeText(activeRoom.studentCode || activeRoom.roomCode);
      setCopiedRoomCode(true);
      notify('تم نسخ رمز الطالب للغرفة.');
      window.setTimeout(() => setCopiedRoomCode(false), 2000);
    } catch {
      notify('تعذر النسخ التلقائي.', 'error');
    }
  }

  const syncStatus = getSyncStatus(isOnline, lastSavedAt);

  // Initial Gateway Screen before entering any room (3-Role Selection Gate)
  if (!loading && !activeRoomId) {
    return (
      <>
        <RoomSelectorModal
          mode="gateway"
          isOpen={true}
          rooms={rooms}
          savedRooms={savedRooms}
          activeRoomId={null}
          initialRole={initialGatewayRole}
          expiredMessage={expiredNotice}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onJoinByRoleCode={handleJoinByRoleCode}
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
        roomSession={roomSession}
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
                  {(data.meta.institutionCategory || activeRoom.institutionCategory) && (
                    <span className="px-2 py-0.5 rounded-md bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)]">
                      {getInstitutionCategoryLabel(
                        data.meta.institutionCategory ?? activeRoom.institutionCategory
                      )}
                    </span>
                  )}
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
                    {data.meta.departmentName} — {data.meta.stageLabel} ({data.meta.sectionLabel} ·{' '}
                    {getStudyShiftLabel(data.meta.studyShift ?? activeRoom.studyShift)})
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
                  {activeRoom.expiresAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] tabular-nums"
                        title="تاريخ انتهاء صلاحية الغرفة الدراسية"
                      >
                        <Clock className="w-3 h-3 text-[var(--accent)] shrink-0" />
                        <span>
                          صلاحية الغرفة تنتهي في:{' '}
                          <span className="font-mono font-semibold text-[var(--text-primary)]" dir="ltr">
                            {activeRoom.expiresAt.slice(0, 10)}
                          </span>
                        </span>
                      </span>
                    </>
                  )}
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
                  <span aria-hidden="true">·</span>
                  {isPrimaryAdmin ? (
                    <button
                      type="button"
                      onClick={openRosterSection}
                      className="inline-flex items-center gap-1.5 text-[var(--accent)] hover:underline cursor-pointer"
                      title="عرض كشف أسماء طلبة الشعبة"
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        <AnimatedCounter
                          value={data.memberCount ?? data.members?.length ?? 0}
                          resetKey={activeRoomId}
                          className="font-semibold"
                        />{' '}
                        طالب
                      </span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span>
                        <AnimatedCounter
                          value={data.memberCount ?? data.members?.length ?? 0}
                          resetKey={activeRoomId}
                          className="font-semibold text-[var(--text-primary)]"
                        />{' '}
                        طالب
                      </span>
                    </span>
                  )}
                  {roomSession?.role === 'student' &&
                    !getRegisteredStudentNameForRoom(activeRoom.roomId) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentPromptName('');
                            setStudentPromptError('');
                            setShowStudentNamePrompt(true);
                          }}
                          className="inline-flex items-center gap-1 text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>سجّل اسمك الثلاثي</span>
                        </button>
                      </>
                    )}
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
                roomSession={roomSession}
                members={data.members}
                memberCount={data.memberCount}
                initialSection={repInitialSection}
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
                onAddMaterialWithSubject={handleAddMaterialWithSubject}
                onDeleteMaterial={handleDeleteMaterial}
                onSaveScheduleEntry={handleSaveScheduleEntry}
                onDeleteScheduleEntry={handleDeleteScheduleEntry}
                onSaveExamEntry={handleSaveExamEntry}
                onDeleteExamEntry={handleDeleteExamEntry}
                onAddContributor={handleAddContributor}
                onDeleteContributor={handleDeleteContributor}
                onRemoveMember={handleRemoveRoomMember}
                onRefreshMembers={handleRefreshRoomMembers}
                onRegenerateStudentCode={handleRegenerateStudentCode}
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
              roomSession={roomSession}
              onSelectRoom={(id) => handleSelectRoom(id)}
              onOpenRoomSelector={() => setShowRoomModal(true)}
              onOpenShareModal={() => setShowShareModal(true)}
              onOpenGradeCalculator={() => setShowGradeCalculator(true)}
              onNavigateTab={setActiveTab}
              onOpenRoster={isPrimaryAdmin ? openRosterSection : undefined}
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
        initialRole={initialGatewayRole}
        expiredMessage={expiredNotice}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onClose={() => setShowRoomModal(false)}
        onJoinByRoleCode={handleJoinByRoleCode}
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
        onVerify={async (code, role, displayName) => {
          const ok = await handleVerifyPasscode(code, role, displayName);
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

      {/* Student Full Triple Name Registration Prompt (when joining unregistered via deep link or quick preview) */}
      <AnimatedModal
        isOpen={showStudentNamePrompt}
        onClose={() => {
          if (activeRoom?.isDemo || getRegisteredStudentNameForRoom(activeRoomId)) {
            setShowStudentNamePrompt(false);
          }
        }}
        ariaLabelledBy="student-name-prompt-title"
        maxWidthClass="max-w-md"
      >
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="student-name-prompt-title"
                className="text-base font-bold text-[var(--text-primary)]"
              >
                تسجيل الاسم الثلاثي في كشف الشعبة
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                أدخل اسمك الثلاثي الكامل ليتم توثيق حضورك ضمن كشف طلبة هذه الشعبة ({activeRoom?.roomName}). لن يُطلب منك مجدداً على هذا الجهاز.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitStudentPromptName} className="space-y-3.5">
            <div>
              <label
                htmlFor="prompt-student-name"
                className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
              >
                الاسم الثلاثي للطالب *
              </label>
              <input
                id="prompt-student-name"
                type="text"
                autoFocus
                value={studentPromptName}
                onChange={(e) => {
                  setStudentPromptName(e.target.value);
                  if (studentPromptError) setStudentPromptError('');
                }}
                placeholder="مثال: سارة علي محمد"
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            {studentPromptError && (
              <div className="flex items-center gap-2 text-xs text-[var(--text-primary)] bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-xl px-3 py-2">
                <AlertCircle className="w-4 h-4 text-[var(--urgent)] shrink-0" />
                <span>{studentPromptError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={savingStudentName}
                className="btn-tactile flex-1 min-h-[42px] px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-sm font-semibold text-[var(--accent-fg)] cursor-pointer"
              >
                {savingStudentName ? 'جارٍ التسجيل...' : 'تأكيد وحفظ الاسم'}
              </button>
              <button
                type="button"
                onClick={() => setShowStudentNamePrompt(false)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                لاحقاً للمعاينة
              </button>
            </div>
          </form>
        </div>
      </AnimatedModal>

      <Toast />
    </div>
  );
}
