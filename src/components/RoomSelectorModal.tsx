import { useState, useEffect, useRef, FormEvent, useMemo } from 'react';
import {
  Building2,
  KeyRound,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  X,
  Search,
  Bookmark,
  ShieldCheck,
  AlertCircle,
  Layers,
  Sparkles,
  Sun,
  Moon,
  GraduationCap,
  Clock,
  UserCheck,
  Award,
  BookOpen,
} from 'lucide-react';
import {
  CreateRoomInput,
  CreateRoomOutcome,
  CreateRoomResult,
  InstitutionCategory,
  JoinByRoleCodeInput,
  ProgramType,
  RoomInfo,
  RoomRole,
  SavedRoomRecord,
  StudyShift,
} from '../types/hub';
import {
  formatRoomExpiration,
  getLastStudentName,
  getProgramLabel,
  getRegisteredStudentNameForRoom,
  isRoomCreationPinRequired,
  PROGRAM_DURATION_OPTIONS,
  validateTripleName,
} from '../services/dataService';
import {
  getInstitutionCategoryLabel,
  getStudyShiftLabel,
  INSTITUTION_CATEGORY_LABELS,
  IRAQ_COLLEGE_TYPES_2026,
  IRAQ_INSTITUTIONS_2026,
  STUDY_SHIFT_OPTIONS,
} from '../data/iraqHigherEd2026';
import { SearchableComboField, ComboOption } from './SearchableComboField';
import { SlidingTabs } from './SlidingTabs';
import { AnimatedModal } from './AnimatedModal';
import { IllustratedBanner } from './IllustratedBanner';
import { EmptyStateIllustration } from './illustrations/VisualIllustrations';
import { DeveloperFooter, AboutDeveloperModal } from './DeveloperCredits';
import { BrandLogo } from './BrandLogo';
import { observeScrollReveals } from '../motion/AnimationEngine';

interface RoomSelectorModalProps {
  mode: 'gateway' | 'modal';
  isOpen: boolean;
  rooms: RoomInfo[];
  savedRooms: SavedRoomRecord[];
  activeRoomId: string | null;
  initialRole?: RoomRole | null;
  expiredMessage?: string | null;
  isDark?: boolean;
  onToggleTheme?: () => void;
  onClose?: () => void;
  onJoinByRoleCode: (input: JoinByRoleCodeInput) => Promise<void>;
  onSelectRoom?: (roomId: string) => void;
  onRemoveSavedRoom: (roomId: string) => void;
  onCreateRoom: (input: CreateRoomInput) => Promise<CreateRoomOutcome>;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

type GatewayTab = 'join' | 'create';

const ADMIN_TABS: { id: GatewayTab; label: string; icon: typeof Search }[] = [
  { id: 'join', label: 'دخول لغرفة حالية', icon: Search },
  { id: 'create', label: 'إنشاء غرفة جديدة', icon: Plus },
];

const STAGE_OPTIONS = [
  'المرحلة الأولى',
  'المرحلة الثانية',
  'المرحلة الثالثة',
  'المرحلة الرابعة',
  'المرحلة الخامسة',
  'المرحلة السادسة',
  'الدراسات العليا',
];

const ROLE_CARDS: {
  role: RoomRole;
  title: string;
  subtitle: string;
  badge: string;
  icon: typeof GraduationCap;
}[] = [
  {
    role: 'student',
    title: 'طالب',
    subtitle: 'استعراض التبليغات، تحميل الملازم، متابعة الجدول الأسبوعي، والتصويت في الاستبيانات.',
    badge: 'قراءة وتفاعل فقط',
    icon: GraduationCap,
  },
  {
    role: 'representative',
    title: 'ممثل الشعبة',
    subtitle: 'نشر التبليغات، رفع الملازم والمحاضرات، إدارة الجدول، أو إنشاء غرفة دراسية جديدة.',
    badge: 'إدارة الشعبة',
    icon: ShieldCheck,
  },
  {
    role: 'department_head',
    title: 'رئيس القسم',
    subtitle: 'نشر التوجيهات الرسمية للقسم، متابعة سجل النشاط، والإشراف على التزام الشعبة.',
    badge: 'إشراف وصلاحية عليا',
    icon: Building2,
  },
];

export function RoomSelectorModal({
  mode,
  isOpen,
  rooms,
  savedRooms,
  activeRoomId,
  initialRole = null,
  expiredMessage,
  isDark = false,
  onToggleTheme,
  onClose,
  onJoinByRoleCode,
  onRemoveSavedRoom,
  onCreateRoom,
  onNotify,
}: RoomSelectorModalProps) {
  const [showWelcomeSplash, setShowWelcomeSplash] = useState<boolean>(
    () => mode === 'gateway' && initialRole === null && !expiredMessage
  );
  const [selectedRole, setSelectedRole] = useState<RoomRole | null>(initialRole);
  const [activeTab, setActiveTab] = useState<GatewayTab>('join');

  // Role login inputs
  const [roomQueryInput, setRoomQueryInput] = useState('');
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  // Cascading Hierarchy state (Student / Lookup)
  const [selectedUni, setSelectedUni] = useState('');
  const [selectedCollege, setSelectedCollege] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedStage, setSelectedStage] = useState('');
  const [selectedSection, setSelectedSection] = useState('');

  // Create Room Form state (2026 Iraqi Higher Education Directory + Manual Fallbacks)
  const [createCreatorRole, setCreateCreatorRole] = useState<'representative' | 'department_head'>(
    'representative'
  );
  const [createRoomSlug, setCreateRoomSlug] = useState('');
  const [createUni, setCreateUni] = useState('');
  const [createInstitutionCategory, setCreateInstitutionCategory] =
    useState<InstitutionCategory>('public_university');
  const [isCustomUni, setIsCustomUni] = useState(false);
  const [createCollegeTypeId, setCreateCollegeTypeId] = useState<string>('engineering');
  const [customCollegeTypeText, setCustomCollegeTypeText] = useState('');
  const [createCollege, setCreateCollege] = useState('كلية الهندسة');
  const [createDept, setCreateDept] = useState('');
  const [isCustomDept, setIsCustomDept] = useState(false);
  const [createStage, setCreateStage] = useState('المرحلة الثالثة');
  const [createStudyShift, setCreateStudyShift] = useState<StudyShift>('morning');
  const [createSection, setCreateSection] = useState('شعبة أ');
  const [createRoomName, setCreateRoomName] = useState('');
  const [roomNameManuallyEdited, setRoomNameManuallyEdited] = useState(false);
  const [createRepName, setCreateRepName] = useState('');
  const [createHeadName, setCreateHeadName] = useState('');
  const [createSemester, setCreateSemester] = useState('الفصل الدراسي الأول 2026–2027');
  const [createProgramType, setCreateProgramType] = useState<ProgramType>('bachelor');
  const [creationPin, setCreationPin] = useState('');
  const [useCustomCodes, setUseCustomCodes] = useState(false);
  const [customStudentCode, setCustomStudentCode] = useState('');
  const [customRepCode, setCustomRepCode] = useState('');
  const [customHeadCode, setCustomHeadCode] = useState('');

  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [duplicateRoom, setDuplicateRoom] = useState<RoomInfo | null>(null);
  const [createdResult, setCreatedResult] = useState<CreateRoomResult | null>(null);
  const [copiedField, setCopiedField] = useState<'student' | 'rep' | 'head' | 'all' | null>(null);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const pinRequired = isRoomCreationPinRequired();

  const institutionComboOptions: ComboOption[] = useMemo(() => {
    const customSavedInstitutions = Array.from(new Set(rooms.map((r) => r.university)))
      .filter((u) => !IRAQ_INSTITUTIONS_2026.some((entry) => entry.name === u))
      .map((u) => ({
        value: `room-uni-${u}`,
        label: u,
        group: 'مؤسسات مضافة في الغرف',
      }));

    return [
      ...IRAQ_INSTITUTIONS_2026.map((entry) => ({
        value: entry.id,
        label: entry.name,
        group: INSTITUTION_CATEGORY_LABELS[entry.category],
        hint: entry.city ? `${entry.city}` : undefined,
      })),
      ...customSavedInstitutions,
    ];
  }, [rooms]);

  const activeCollegeTypeEntry = useMemo(
    () => IRAQ_COLLEGE_TYPES_2026.find((c) => c.id === createCollegeTypeId) ?? null,
    [createCollegeTypeId]
  );

  const departmentComboOptions: ComboOption[] = useMemo(() => {
    if (activeCollegeTypeEntry) {
      return activeCollegeTypeEntry.departments.map((dep) => ({
        value: dep,
        label: dep,
        group: activeCollegeTypeEntry.label,
      }));
    }
    const allDepartments = Array.from(
      new Set(IRAQ_COLLEGE_TYPES_2026.flatMap((c) => c.departments))
    );
    return allDepartments.map((dep) => ({
      value: dep,
      label: dep,
      group: 'الأقسام والتخصصات العلمية (2026)',
    }));
  }, [activeCollegeTypeEntry]);

  useEffect(() => {
    if (isOpen && initialRole !== undefined) {
      setSelectedRole(initialRole);
      setActiveTab('join');
      setJoinError('');
      if (initialRole !== null || expiredMessage || mode === 'modal') {
        setShowWelcomeSplash(false);
      }
      if (initialRole === 'student') {
        const saved = getLastStudentName();
        if (saved) setDisplayNameInput(saved);
      }
    }
  }, [isOpen, initialRole, expiredMessage, mode]);

  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.roomId, r])), [rooms]);

  const savedRoomItems = useMemo(() => {
    return savedRooms
      .map((rec) => {
        const info = roomMap.get(rec.roomId);
        return info ? { record: rec, room: info } : null;
      })
      .filter((x): x is { record: SavedRoomRecord; room: RoomInfo } => x !== null);
  }, [savedRooms, roomMap]);

  const demoRooms = useMemo(() => rooms.filter((r) => r.isDemo), [rooms]);

  // Cascading hierarchy options
  const universities = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.university))),
    [rooms]
  );

  const colleges = useMemo(() => {
    const pool = selectedUni ? rooms.filter((r) => r.university === selectedUni) : [];
    return Array.from(new Set(pool.map((r) => r.college)));
  }, [rooms, selectedUni]);

  const departments = useMemo(() => {
    const pool =
      selectedUni && selectedCollege
        ? rooms.filter((r) => r.university === selectedUni && r.college === selectedCollege)
        : [];
    return Array.from(new Set(pool.map((r) => r.department)));
  }, [rooms, selectedUni, selectedCollege]);

  const stages = useMemo(() => {
    const pool =
      selectedUni && selectedCollege && selectedDept
        ? rooms.filter(
            (r) =>
              r.university === selectedUni &&
              r.college === selectedCollege &&
              r.department === selectedDept
          )
        : [];
    return Array.from(new Set(pool.map((r) => r.stage)));
  }, [rooms, selectedUni, selectedCollege, selectedDept]);

  const sections = useMemo(() => {
    const pool =
      selectedUni && selectedCollege && selectedDept && selectedStage
        ? rooms.filter(
            (r) =>
              r.university === selectedUni &&
              r.college === selectedCollege &&
              r.department === selectedDept &&
              r.stage === selectedStage
          )
        : [];
    return Array.from(new Set(pool.map((r) => r.section)));
  }, [rooms, selectedUni, selectedCollege, selectedDept, selectedStage]);

  const matchedHierarchyRoom = useMemo(() => {
    if (!selectedUni || !selectedCollege || !selectedDept || !selectedStage || !selectedSection) {
      return null;
    }
    return (
      rooms.find(
        (r) =>
          r.university === selectedUni &&
          r.college === selectedCollege &&
          r.department === selectedDept &&
          r.stage === selectedStage &&
          r.section === selectedSection
      ) ?? null
    );
  }, [rooms, selectedUni, selectedCollege, selectedDept, selectedStage, selectedSection]);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !containerRef.current) return;
    return observeScrollReveals(containerRef.current);
  }, [isOpen, selectedRole, activeTab, showWelcomeSplash]);

  useEffect(() => {
    if (roomNameManuallyEdited) return;
    const dept = createDept.trim();
    if (!dept) return;
    const shiftSuffix = createStudyShift === 'evening' ? ' — مسائي' : '';
    const secPart = createSection.trim() ? ` — ${createSection.trim()}` : '';
    setCreateRoomName(`دفعة ${dept}${secPart}${shiftSuffix}`);
  }, [createDept, createSection, createStudyShift, roomNameManuallyEdited]);

  function handleSelectRoleCard(role: RoomRole) {
    setShowWelcomeSplash(false);
    setSelectedRole(role);
    setActiveTab('join');
    setRoomQueryInput('');
    setAccessCodeInput('');
    setDisplayNameInput(role === 'student' ? getLastStudentName() : '');
    setJoinError('');
    setCreatedResult(null);
  }

  function handleOpenCreateGateway() {
    setShowWelcomeSplash(false);
    setSelectedRole('representative');
    setCreateCreatorRole('representative');
    setActiveTab('create');
    setCreatedResult(null);
    setCreateError('');
    setDuplicateRoom(null);
  }

  function handleUniChange(val: string) {
    setSelectedUni(val);
    setSelectedCollege('');
    setSelectedDept('');
    setSelectedStage('');
    setSelectedSection('');
  }

  function handleCollegeChange(val: string) {
    setSelectedCollege(val);
    setSelectedDept('');
    setSelectedStage('');
    setSelectedSection('');
  }

  function handleDeptChange(val: string) {
    setSelectedDept(val);
    setSelectedStage('');
    setSelectedSection('');
  }

  function handleStageChange(val: string) {
    setSelectedStage(val);
    setSelectedSection('');
  }

  async function handleRoleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedRole) return;
    const cleanedCode = accessCodeInput.trim();
    const cleanedName = displayNameInput.trim().replace(/\s+/g, ' ');

    if (!cleanedCode) {
      setJoinError('يرجى إدخال رمز الدخول الخاص بهذا الدور.');
      return;
    }

    let finalDisplayName = cleanedName;
    if (selectedRole === 'student') {
      const matchedRoom = rooms.find(
        (r) => (r.studentCode || r.roomCode).toUpperCase() === cleanedCode.toUpperCase()
      );
      const savedOnDevice = matchedRoom
        ? getRegisteredStudentNameForRoom(matchedRoom.roomId)
        : getLastStudentName();
      if (!finalDisplayName && savedOnDevice) {
        finalDisplayName = savedOnDevice;
      }
      const nameCheck = validateTripleName(finalDisplayName);
      if (!nameCheck.valid) {
        setJoinError(nameCheck.error || 'يرجى إدخال الاسم الثلاثي الكامل للطالب.');
        return;
      }
      finalDisplayName = nameCheck.cleaned;
    } else if (cleanedName.length < 2) {
      setJoinError('يرجى كتابة الاسم الكامل للمتابعة.');
      return;
    }

    setJoining(true);
    setJoinError('');
    try {
      await onJoinByRoleCode({
        role: selectedRole,
        accessCode: cleanedCode,
        displayName: finalDisplayName || undefined,
        roomQuery: roomQueryInput.trim() || undefined,
      });
      setAccessCodeInput('');
      setRoomQueryInput('');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'تعذر التحقق من رمز الدخول.');
    } finally {
      setJoining(false);
    }
  }

  async function handleQuickDemoJoin(room: RoomInfo) {
    if (!selectedRole) return;
    setJoinError('');

    const code =
      selectedRole === 'student'
        ? room.studentCode || room.roomCode
        : selectedRole === 'representative'
        ? room.repCode || room.repPasscode
        : room.headCode || '';

    let defaultName = displayNameInput.trim().replace(/\s+/g, ' ');
    let isSilentPreview = false;

    if (selectedRole === 'student') {
      const savedRoomName = getRegisteredStudentNameForRoom(room.roomId);
      if (defaultName) {
        const check = validateTripleName(defaultName);
        if (!check.valid) {
          setJoinError(check.error || 'يرجى إدخال الاسم الثلاثي الكامل للطالب.');
          return;
        }
        defaultName = check.cleaned;
      } else if (savedRoomName) {
        defaultName = savedRoomName;
      } else if (room.isDemo) {
        defaultName = 'طالب في الدفعة';
        isSilentPreview = true;
      } else {
        setJoinError('يرجى إدخال الاسم الثلاثي الكامل للطالب في الحقل أعلاه قبل الدخول للغرفة.');
        return;
      }
    } else if (selectedRole === 'representative') {
      defaultName = defaultName || room.repName;
    } else {
      defaultName = defaultName || room.headName || 'رئيس القسم';
    }

    setJoining(true);
    try {
      await onJoinByRoleCode({
        role: selectedRole,
        accessCode: code,
        displayName: defaultName,
        roomId: room.roomId,
        isSilentRefresh: isSilentPreview,
      });
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'تعذر الدخول إلى الغرفة.');
    } finally {
      setJoining(false);
    }
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    const creatorRole: 'representative' | 'department_head' = createCreatorRole;
    const resolvedCollegeType =
      createCollegeTypeId === 'custom'
        ? customCollegeTypeText.trim()
        : activeCollegeTypeEntry?.label ?? '';
    const resolvedCollegeName = createCollege.trim() || resolvedCollegeType;

    if (
      !createUni.trim() ||
      !resolvedCollegeName ||
      !createDept.trim() ||
      !createStage.trim() ||
      !createSection.trim() ||
      !createRoomName.trim()
    ) {
      setCreateError('يرجى إكمال جميع الحقول المطلوبة (المؤسسة، الكلية، القسم، المرحلة، الشعبة، واسم الغرفة).');
      return;
    }

    if (creatorRole === 'representative' && createRepName.trim().length < 2) {
      setCreateError('يرجى إدخال الاسم الكامل لممثل الشعبة.');
      return;
    }
    if (creatorRole === 'department_head' && createHeadName.trim().length < 2) {
      setCreateError('يرجى إدخال الاسم الكامل واللقب العلمي لرئيس القسم.');
      return;
    }
    if (pinRequired && !creationPin.trim()) {
      setCreateError('يرجى إدخال مفتاح التفعيل المطلوب لإنشاء غرفة جديدة.');
      return;
    }

    setCreating(true);
    setCreateError('');
    setDuplicateRoom(null);
    try {
      const outcome = await onCreateRoom({
        university: createUni.trim(),
        institutionName: createUni.trim(),
        institutionCategory: isCustomUni ? 'custom' : createInstitutionCategory,
        college: resolvedCollegeName,
        collegeType: resolvedCollegeType || resolvedCollegeName,
        department: createDept.trim(),
        departmentName: createDept.trim(),
        stage: createStage.trim(),
        academicStage: createStage.trim(),
        studyShift: createStudyShift,
        section: createSection.trim(),
        roomName: createRoomName.trim(),
        repName: createRepName.trim() || 'ممثل الدفعة',
        headName: createHeadName.trim() || undefined,
        semesterLabel: createSemester,
        programType: createProgramType,
        creatorRole,
        customRoomSlug: createRoomSlug.trim() || undefined,
        creationPin: creationPin.trim() || undefined,
        customStudentCode: useCustomCodes ? customStudentCode.trim() || undefined : undefined,
        customRepCode: useCustomCodes ? customRepCode.trim() || undefined : undefined,
        customHeadCode: useCustomCodes ? customHeadCode.trim() || undefined : undefined,
      });
      if (outcome.status === 'duplicate') {
        setDuplicateRoom(outcome.existingRoom);
        onNotify('هذه الغرفة موجودة بالفعل؛ يمكنك الدخول إليها برمزك الخاص.', 'error');
      } else {
        setCreatedResult(outcome.result);
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'تعذر إنشاء الغرفة.');
    } finally {
      setCreating(false);
    }
  }

  async function handleCopyText(
    text: string,
    field: 'student' | 'rep' | 'head' | 'all'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      const labelMap = {
        student: 'تم نسخ رمز الطالب.',
        rep: 'تم نسخ رمز ممثل الشعبة.',
        head: 'تم نسخ رمز رئيس القسم.',
        all: 'تم نسخ بطاقة أكواد الغرفة بالكامل.',
      };
      onNotify(labelMap[field]);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي؛ يمكنك تحديد الرمز ونسخه يدوياً.', 'error');
    }
  }

  function resetCreateForm() {
    setCreatedResult(null);
    setDuplicateRoom(null);
    setCreateRoomSlug('');
    setCreateUni('');
    setCreateInstitutionCategory('public_university');
    setIsCustomUni(false);
    setCreateCollegeTypeId('engineering');
    setCustomCollegeTypeText('');
    setCreateCollege('كلية الهندسة');
    setCreateDept('');
    setIsCustomDept(false);
    setCreateStudyShift('morning');
    setCreateRoomName('');
    setRoomNameManuallyEdited(false);
    setCreateRepName('');
    setCreateHeadName('');
    setCreationPin('');
    setCustomStudentCode('');
    setCustomRepCode('');
    setCustomHeadCode('');
    setCreateError('');
  }

  const activeRoleMeta = ROLE_CARDS.find((r) => r.role === selectedRole) ?? null;

  const content = (
    <div
      ref={containerRef}
      className={
        mode === 'gateway'
          ? 'w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 md:py-10 space-y-6'
          : 'space-y-6'
      }
    >
      {/* Header (shown after Welcome Splash or in modal mode) */}
      {!showWelcomeSplash && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
          <div className="flex items-start gap-3.5">
            <BrandLogo size="lg" framed />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mb-0.5">
                <span>منصة الدفعة</span>
                <span aria-hidden="true">·</span>
                <span>بوابة الصلاحيات والغرف المعزولة</span>
              </div>
              <h1
                id="room-selector-title"
                className="text-xl md:text-2xl font-bold text-[var(--text-primary)] leading-tight [text-wrap:balance]"
              >
                {selectedRole === null
                  ? 'اختر مسارك: الدخول لغرفة حالية أو إنشاء غرفة جديدة'
                  : activeTab === 'create'
                  ? 'إنشاء غرفة دراسية جديدة'
                  : `الدخول بصفة: ${activeRoleMeta?.title}`}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'التبديل إلى الوضع الفاتح الورقي' : 'التبديل إلى الوضع الليلي'}
                title={isDark ? 'الوضع الفاتح' : 'الوضع الليلي'}
                className="btn-tactile inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                {isDark ? (
                  <Sun key="sun" className="w-4 h-4 text-[var(--urgent)] shrink-0 theme-icon-pop" />
                ) : (
                  <Moon key="moon" className="w-4 h-4 text-[var(--accent)] shrink-0 theme-icon-pop" />
                )}
                <span>{isDark ? 'نهاري' : 'ليلي'}</span>
              </button>
            )}

            {selectedRole && selectedRole !== 'student' && (
              <SlidingTabs
                items={ADMIN_TABS}
                value={activeTab}
                onChange={(val) => {
                  setActiveTab(val);
                  if (val === 'create') {
                    setCreateCreatorRole(
                      selectedRole === 'department_head' ? 'department_head' : 'representative'
                    );
                  }
                  setCreatedResult(null);
                }}
                ariaLabel="وضع بوابة الإدارة"
              />
            )}

            {selectedRole ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedRole(null);
                  setActiveTab('join');
                  setJoinError('');
                  setCreatedResult(null);
                }}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>العودة للبوابة</span>
              </button>
            ) : mode === 'gateway' ? (
              <button
                type="button"
                onClick={() => setShowWelcomeSplash(true)}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>الترحيب</span>
              </button>
            ) : null}

            {mode === 'modal' && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق نافذة الغرف"
                className="btn-tactile min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-border)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Expired Room Banner if redirected due to TTL expiry */}
      {expiredMessage && (
        <div
          role="alert"
          className="bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-2xl p-4 flex items-start gap-3 text-sm text-[var(--text-primary)]"
        >
          <Clock className="w-5 h-5 text-[var(--urgent)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-[var(--urgent)]">{expiredMessage}</p>
            <p className="text-xs text-[var(--text-secondary)]">
              تم إغلاق الغرفة تلقائياً بعد انتهاء المدة الدراسية المقررة وحذف بياناتها حفاظاً على خصوصية الدفعة.
            </p>
          </div>
        </div>
      )}

      {/* STEP 0: WELCOMING ENTRY SPLASH SCREEN */}
      {showWelcomeSplash && selectedRole === null && (
        <div className="relative overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] rounded-3xl p-6 sm:p-10 text-center space-y-7">
          {onToggleTheme && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'التبديل إلى الوضع الفاتح الورقي' : 'التبديل إلى الوضع الليلي'}
                className="btn-tactile inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                {isDark ? (
                  <Sun key="sun-splash" className="w-4 h-4 text-[var(--urgent)] shrink-0" />
                ) : (
                  <Moon key="moon-splash" className="w-4 h-4 text-[var(--accent)] shrink-0" />
                )}
                <span>{isDark ? 'نهاري' : 'ليلي'}</span>
              </button>
            </div>
          )}

          <div className="max-w-xl mx-auto space-y-5">
            <div className="flex justify-center">
              <div className="p-3 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] shadow-[var(--card-shadow)]">
                <BrandLogo size="xl" />
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs sm:text-sm font-bold text-[var(--accent)]">
              <Award className="w-4 h-4 shrink-0" />
              <span>مرحباً بك في منصة الدفعة — إعداد: إبراهيم يونس</span>
            </div>

            <div className="space-y-2.5">
              <h1
                id="room-selector-title"
                className="text-3xl sm:text-4xl font-bold text-[var(--text-primary)] tracking-tight [text-wrap:balance]"
              >
                منصة الدفعة
              </h1>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-lg mx-auto">
                المساحة الأكاديمية الموحدة لطلبة الجامعات والمعاهد العراقية؛ غرف دراسية معزولة تجمع التبليغات الرسمية، مكتبة الملازم والملخصات حسب الكورس، جدول المحاضرات والامتحانات، وكشف طلبة الشعبة.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-right pt-2">
              <div className="rounded-2xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>صلاحيات دقيقة</span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  بوابات مستقلة للطالب وممثل الشعبة ورئيس القسم مع رموز دخول خاصة لكل دور.
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                  <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>مكتبة منظمة هرمياً</span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  ملازم وملخصات ومختبرات وأسئلة سنوات سابقة مفصولة حسب الكورس والمادة.
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3.5 space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                  <Building2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>دليل الجامعات العراقية</span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  تغطية شاملة للجامعات الحكومية والتقنية والأهلية والمعاهد مع خيار الإدخال اليدوي.
                </p>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowWelcomeSplash(false)}
                className="btn-tactile w-full sm:w-auto min-w-[240px] min-h-[48px] px-7 py-3 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-base font-bold text-[var(--accent-fg)] inline-flex items-center justify-center gap-2 shadow-[var(--card-shadow)] cursor-pointer"
              >
                <span>بدء التسجيل / المتابعة</span>
                <ArrowLeft className="w-5 h-5 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 1: TWO PRIMARY PATHS — JOIN BY ROLE OR CREATE NEW ROOM */}
      {!showWelcomeSplash && selectedRole === null && (
        <div className="space-y-6">
          <IllustratedBanner
            compact
            eyebrow="نظام الصلاحيات المتدرجة (RBAC)"
            title="1. الدخول إلى غرفة موجودة حسب الدور"
            description="تعتمد كل غرفة دراسية على ثلاثة أكواد منفصلة تماماً: كود للطالب (STD-XXXX)، كود خاص بممثل الشعبة (REP-XXXX)، وكود إشرافي خاص برئيس القسم (HEAD-XXXX)."
            svgVariant="campus"
            icon={ShieldCheck}
            tips={[
              { icon: GraduationCap, label: 'طالب: قراءة وتفاعل فقط' },
              { icon: ShieldCheck, label: 'ممثل الشعبة: إدارة وملازم وجدول' },
              { icon: Building2, label: 'رئيس القسم: توجيهات رسمية ورقابة' },
            ]}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ROLE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.role}
                  type="button"
                  onClick={() => handleSelectRoleCard(card.role)}
                  className="card-interactive group text-right bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] group-hover:scale-105 transition-transform">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {card.badge}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                        {card.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                        {card.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs font-semibold text-[var(--accent)]">
                    <span>الدخول كـ {card.title}</span>
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Primary Path 2: Create New Cohort Room */}
          <div className="bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <Plus className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[var(--accent)]">
                  المسار الثاني · تأسيس دفعة أو شعبة
                </span>
                <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  2. إنشاء غرفة دراسية جديدة
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  أنشئ غرفة معزولة لشعبتك واختر مدة البرنامج الدراسي (سنتان / 4 سنوات / 5 سنوات) ليقوم النظام بتوليد الأكواد الثلاثة تلقائياً.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenCreateGateway}
              className="btn-tactile inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>إنشاء غرفة دراسية جديدة</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 2A: JOIN EXISTING ROOM BY ROLE CODE */}
      {selectedRole !== null && (selectedRole === 'student' || activeTab === 'join') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5">
            {/* Role Access Code Verification Form */}
            <section
              data-reveal=""
              aria-label="تسجيل الدخول بالرمز المخصص"
              className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {selectedRole === 'student'
                      ? '1. الدخول برمز الطالب (student_code)'
                      : selectedRole === 'representative'
                      ? '1. دخول ممثل الشعبة بالاسم والرمز السري (rep_code)'
                      : '1. دخول رئيس القسم بالاسم والرمز الإشرافي (head_code)'}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {selectedRole === 'student'
                      ? 'أدخل رمز الطالب الخاص بشعبتك للتصفح والتفاعل (صلاحية قراءة فقط)'
                      : selectedRole === 'representative'
                      ? 'يتطلب الاسم الكامل لممثل الشعبة مع رمز الممثل المعتمد لتوثيق كافة المنشورات باسمك'
                      : 'يتطلب الاسم الكامل والصفة العلمية مع رمز رئيس القسم للوصول إلى التوجيهات وسجل النشاط'}
                  </p>
                </div>
                <KeyRound className="w-5 h-5 text-[var(--accent)] shrink-0" />
              </div>

              <form onSubmit={handleRoleLoginSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    معرّف أو كود الغرفة (اختياري للتصفية)
                  </label>
                  <input
                    type="text"
                    value={roomQueryInput}
                    onChange={(e) => {
                      setRoomQueryInput(e.target.value);
                      if (joinError) setJoinError('');
                    }}
                    placeholder="مثال: cs-stage3-a أو STD-UOB3A (اتركه فارغاً للمطابقة التلقائية)"
                    dir="ltr"
                    className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    {selectedRole === 'student'
                      ? 'الاسم الثلاثي للطالب *'
                      : selectedRole === 'department_head'
                      ? 'الاسم واللقب العلمي لرئيس القسم *'
                      : 'الاسم الثلاثي / الكامل لممثل الشعبة *'}
                  </label>
                  <input
                    type="text"
                    value={displayNameInput}
                    onChange={(e) => {
                      setDisplayNameInput(e.target.value);
                      if (joinError) setJoinError('');
                    }}
                    placeholder={
                      selectedRole === 'student'
                        ? 'مثال: علي حسين كاظم الساعدي'
                        : selectedRole === 'department_head'
                        ? 'مثال: أ.د. مهند عبد الكريم'
                        : 'مثال: عمر خالد الربيعي'
                    }
                    className="w-full h-11 px-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                  {selectedRole === 'student' && (
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                      يُوثّق اسمك الثلاثي في كشف طلبة الشعبة لمرة واحدة ويُحفظ تلقائياً على هذا الجهاز.
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type={selectedRole === 'student' ? 'text' : 'password'}
                    value={accessCodeInput}
                    onChange={(e) => {
                      setAccessCodeInput(
                        selectedRole === 'student' ? e.target.value.toUpperCase() : e.target.value
                      );
                      if (joinError) setJoinError('');
                    }}
                    placeholder={
                      selectedRole === 'student'
                        ? 'كود الطالب (مثال: STD-4821)'
                        : selectedRole === 'representative'
                        ? 'كود الممثل (مثال: REP-2026)'
                        : 'كود رئيس القسم (مثال: HEAD-9026)'
                    }
                    dir="ltr"
                    className="flex-1 h-11 px-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm font-mono tracking-wider text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={joining}
                    className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-sm font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{joining ? 'جارٍ التحقق...' : 'دخول موثّق'}</span>
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </form>

              {joinError && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-primary)] bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 text-[var(--urgent)] shrink-0" />
                  <span>{joinError}</span>
                </div>
              )}

              {/* Quick Demo Access Pills */}
              {demoRooms.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[var(--text-secondary)]">معاينة سريعة للغرف التجريبية:</span>
                  {demoRooms.map((r) => {
                    const demoCode =
                      selectedRole === 'student'
                        ? r.studentCode || r.roomCode
                        : selectedRole === 'representative'
                        ? r.repCode || r.repPasscode
                        : r.headCode || 'HEAD-9026';
                    return (
                      <button
                        key={r.roomId}
                        type="button"
                        onClick={() => handleQuickDemoJoin(r)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[32px] rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors font-mono tabular-nums cursor-pointer"
                        dir="ltr"
                        title={`${r.roomName} — ${demoCode}`}
                      >
                        {demoCode}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Student Hierarchical Lookup (fills studentCode or enters demo directly) */}
            {selectedRole === 'student' && (
              <section
                data-reveal=""
                aria-label="البحث عن غرفتك بالتسلسل الجامعي"
                className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[var(--text-primary)]">
                      2. الاختيار عبر التسلسل الجامعي للطلبة
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      الجامعة · الكلية/المعهد · القسم · المرحلة · الشعبة
                    </p>
                  </div>
                  {(selectedUni || selectedCollege || selectedDept) && (
                    <button
                      type="button"
                      onClick={() => handleUniChange('')}
                      className="text-xs font-semibold text-[var(--accent)] hover:opacity-80 whitespace-nowrap cursor-pointer"
                    >
                      إعادة تعيين
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      1. الجامعة
                    </label>
                    <select
                      value={selectedUni}
                      onChange={(e) => handleUniChange(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">اختر الجامعة...</option>
                      {universities.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      2. الكلية / المعهد
                    </label>
                    <select
                      value={selectedCollege}
                      disabled={!selectedUni}
                      onChange={(e) => handleCollegeChange(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] disabled:opacity-45 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">اختر الكلية أو المعهد...</option>
                      {colleges.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      3. القسم
                    </label>
                    <select
                      value={selectedDept}
                      disabled={!selectedCollege}
                      onChange={(e) => handleDeptChange(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] disabled:opacity-45 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">اختر القسم...</option>
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      4. المرحلة الدراسية
                    </label>
                    <select
                      value={selectedStage}
                      disabled={!selectedDept}
                      onChange={(e) => handleStageChange(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] disabled:opacity-45 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">اختر المرحلة...</option>
                      {stages.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      5. الشعبة / الكروب
                    </label>
                    <select
                      value={selectedSection}
                      disabled={!selectedStage}
                      onChange={(e) => setSelectedSection(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] disabled:opacity-45 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">اختر الشعبة...</option>
                      {sections.map((sec) => (
                        <option key={sec} value={sec}>
                          {sec}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {matchedHierarchyRoom ? (
                  <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="font-mono font-semibold text-[var(--accent)]" dir="ltr">
                          {matchedHierarchyRoom.studentCode || matchedHierarchyRoom.roomCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>ممثل الدفعة: {matchedHierarchyRoom.repName}</span>
                      </div>
                      <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {matchedHierarchyRoom.roomName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickDemoJoin(matchedHierarchyRoom)}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>دخول كطالب</span>
                      <ArrowLeft className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)] pt-1">
                    أكمل اختيار التسلسل من الجامعة حتى الشعبة للوصول إلى الغرفة المطابقة.
                  </p>
                )}
              </section>
            )}
          </div>

          {/* Left Column (5 cols): Saved Rooms + Demo Directory */}
          <div className="lg:col-span-5 space-y-5">
            <section
              data-reveal=""
              aria-label="الغرف المحفوظة"
              className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    الغرف المحفوظة ({savedRoomItems.length})
                  </h2>
                </div>
                <span className="text-xs text-[var(--text-secondary)]">محفوظة محلياً</span>
              </div>

              {savedRoomItems.length === 0 ? (
                <EmptyStateIllustration
                  variant="rooms"
                  title="لم تحفظ أي غرفة دراسية بعد"
                  description="عند دخولك لأي غرفة أو إنشائها، ستُحفظ هنا تلقائياً لتسهيل الوصول لاحقاً."
                />
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-y-auto">
                  {savedRoomItems.map(({ room }) => {
                    const isCurrent = room.roomId === activeRoomId;
                    const exp = formatRoomExpiration(room.expiresAt);
                    return (
                      <div
                        key={room.roomId}
                        className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            <span className="font-mono font-semibold text-[var(--accent)]" dir="ltr">
                              {room.studentCode || room.roomCode}
                            </span>
                            {isCurrent && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[var(--accent)] font-semibold">الغرفة النشطة</span>
                              </>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {room.roomName}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] truncate">
                            {getStudyShiftLabel(room.studyShift)} · {getProgramLabel(room.programType)} · {exp.remainingLabel}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {selectedRole === 'student' ? (
                            <button
                              type="button"
                              onClick={() => handleQuickDemoJoin(room)}
                              className="px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] transition-opacity whitespace-nowrap cursor-pointer"
                            >
                              دخول
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (room.isDemo) {
                                  setAccessCodeInput(
                                    selectedRole === 'representative'
                                      ? room.repCode || room.repPasscode
                                      : room.headCode || ''
                                  );
                                }
                                onNotify('أدخل اسمك والرمز الخاص بدورك في النموذج للدخول الموثق.');
                              }}
                              className="px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                            >
                              تحديد
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveSavedRoom(room.roomId)}
                            title="إزالة من الغرف المحفوظة"
                            aria-label={`حذف ${room.roomName} من المحفوظة`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Demo Rooms Directory (role-aware code hints) */}
            <section
              data-reveal=""
              aria-label="الغرف التجريبية"
              className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  غرف تجريبية متاحة للمعاينة ({demoRooms.length})
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                كل غرفة تحمل 3 رموز مستقلة (طالب، ممثل شعبة، رئيس قسم) ومدة صلاحية دراسية تلقائية.
              </p>

              <div className="divide-y divide-[var(--border-subtle)]">
                {demoRooms.map((room) => {
                  const roleHintCode =
                    selectedRole === 'student'
                      ? room.studentCode || room.roomCode
                      : selectedRole === 'representative'
                      ? room.repCode || room.repPasscode
                      : room.headCode || '';
                  return (
                    <div
                      key={room.roomId}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {room.university} — {room.department} ({room.section} ·{' '}
                          {getStudyShiftLabel(room.studyShift)})
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          {getProgramLabel(room.programType)} · الرمز:{' '}
                          <span className="font-mono font-semibold text-[var(--accent)]" dir="ltr">
                            {roleHintCode}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleQuickDemoJoin(room)}
                        className="px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        تجربة الدخول
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* STEP 2B: CREATE NEW ROOM (Representative or Department Head) */}
      {selectedRole !== null && selectedRole !== 'student' && activeTab === 'create' && (
        <div className="max-w-[720px] mx-auto">
          {createdResult ? (
            <div className="bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl p-6 md:p-7 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-[var(--accent)]">
                      بطاقة أكواد الغرفة — احفظها قبل المتابعة
                    </span>
                    <h2 className="text-lg font-bold text-[var(--text-primary)] mt-0.5">
                      تم إنشاء «{createdResult.room.roomName}» وتوليد الأكواد الثلاثة
                    </h2>
                    <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {createdResult.room.institutionName || createdResult.room.university}
                      {createdResult.room.institutionCategory &&
                        ` (${getInstitutionCategoryLabel(createdResult.room.institutionCategory)})`}{' '}
                      · {createdResult.room.college} ·{' '}
                      {createdResult.room.departmentName || createdResult.room.department} ·{' '}
                      {createdResult.room.academicStage || createdResult.room.stage} (
                      {createdResult.room.section} —{' '}
                      {getStudyShiftLabel(createdResult.room.studyShift)})
                    </p>
                    <p className="text-xs text-[var(--accent)] font-semibold mt-1">
                      معرّف الغرفة:{' '}
                      <span className="font-mono" dir="ltr">
                        {createdResult.room.roomId}
                      </span>{' '}
                      · {getProgramLabel(createdResult.room.programType)} · تنتهي الصلاحية في{' '}
                      {formatRoomExpiration(createdResult.room.expiresAt).dateLabel}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const st = createdResult.room.studentCode || createdResult.room.roomCode;
                    const rep = createdResult.room.repCode || createdResult.room.repPasscode;
                    const head = createdResult.room.headCode || '';
                    const summary = [
                      `بطاقة أكواد غرفة: ${createdResult.room.roomName}`,
                      `المؤسسة: ${createdResult.room.institutionName || createdResult.room.university} — ${createdResult.room.college}`,
                      `القسم والمرحلة: ${createdResult.room.departmentName || createdResult.room.department} · ${createdResult.room.academicStage || createdResult.room.stage} (${createdResult.room.section} — ${getStudyShiftLabel(createdResult.room.studyShift)})`,
                      `معرّف الغرفة (Room ID): ${createdResult.room.roomId}`,
                      `كود الطلاب (قراءة فقط): ${st}`,
                      `كود ممثل الشعبة (سري): ${rep}`,
                      `كود رئيس القسم (سري للغاية): ${head}`,
                      `تاريخ انتهاء الصلاحية: ${formatRoomExpiration(createdResult.room.expiresAt).dateLabel}`,
                    ].join('\n');
                    void handleCopyText(summary, 'all');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] hover:opacity-90 whitespace-nowrap shrink-0 self-start cursor-pointer"
                >
                  {copiedField === 'all' ? (
                    <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'all' ? 'تم نسخ البطاقة' : 'نسخ جميع الأكواد'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {/* 1. Student Code */}
                <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--accent)]">
                      1. كود الطلاب (student_code)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          createdResult.room.studentCode || createdResult.room.roomCode,
                          'student'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedField === 'student' ? (
                        <Check className="w-3 h-3 text-[var(--success)]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[var(--accent)]" />
                      )}
                      <span>نسخ</span>
                    </button>
                  </div>
                  <p className="text-base font-bold font-mono text-[var(--accent)] tabular-nums select-all" dir="ltr">
                    {createdResult.room.studentCode || createdResult.room.roomCode}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    شاركه مع طلبة الدفعة فقط (قراءة وتصويت واستفسارات دون صلاحية تعديل).
                  </p>
                </div>

                {/* 2. Representative Code */}
                <div className="bg-[var(--bg-inset)] border border-[var(--urgent-border)] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--urgent)]">
                      2. كود ممثل الشعبة (rep_code)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          createdResult.room.repCode || createdResult.room.repPasscode,
                          'rep'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedField === 'rep' ? (
                        <Check className="w-3 h-3 text-[var(--success)]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[var(--urgent)]" />
                      )}
                      <span>نسخ</span>
                    </button>
                  </div>
                  <p className="text-base font-bold font-mono text-[var(--urgent)] tabular-nums select-all" dir="ltr">
                    {createdResult.room.repCode || createdResult.room.repPasscode}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    احتفظ به بسرية لنشر التبليغات والملازم وإدارة الجدول الأسبوعي.
                  </p>
                </div>

                {/* 3. Department Head Code */}
                <div className="bg-[var(--bg-inset)] border border-[var(--accent-border)] rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      3. كود رئيس القسم (head_code)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(createdResult.room.headCode || '', 'head')
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedField === 'head' ? (
                        <Check className="w-3 h-3 text-[var(--success)]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[var(--accent)]" />
                      )}
                      <span>نسخ</span>
                    </button>
                  </div>
                  <p className="text-base font-bold font-mono text-[var(--text-primary)] tabular-nums select-all" dir="ltr">
                    {createdResult.room.headCode}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    أرسله لرئيس القسم لإصدار التوجيهات الرسمية ومتابعة سجل النشاط.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                تنبيه أمني: إذا تسرب كود الطلاب لأشخاص خارج الشعبة، يمكنك تجديده فوراً من{' '}
                <strong className="text-[var(--text-primary)]">لوحة الممثل / رئيس القسم → الإعدادات → تجديد كود الطلاب</strong>{' '}
                دون التأثير على أكواد الإدارة.
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetCreateForm}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-sm font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  إنشاء غرفة أخرى
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const roleToJoin = createCreatorRole;
                    const codeToUse =
                      roleToJoin === 'department_head'
                        ? createdResult.room.headCode || ''
                        : createdResult.room.repCode || createdResult.room.repPasscode;
                    const nameToUse =
                      roleToJoin === 'department_head'
                        ? createdResult.room.headName || 'رئيس القسم'
                        : createdResult.room.repName;
                    await onJoinByRoleCode({
                      role: roleToJoin,
                      accessCode: codeToUse,
                      displayName: nameToUse,
                      roomId: createdResult.room.roomId,
                    });
                  }}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>
                    الدخول للغرفة الآن بصفة{' '}
                    {createCreatorRole === 'department_head' ? 'رئيس القسم' : 'ممثل الشعبة'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleCreateSubmit}
              className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 md:p-6 space-y-5"
            >
              <div className="flex items-start gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base md:text-lg font-bold text-[var(--text-primary)]">
                    تأسيس غرفة دراسية — دليل الجامعات والأقسام العراقية (2026)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    اختر المؤسسة والكلية والقسم من الدليل المحدّث أو أدخلها يدوياً، مع توليد الأكواد الثلاثة وتحديد مدة الصلاحية تلقائياً.
                  </p>
                </div>
              </div>

              {/* Creator Initial Role Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-primary)]">
                  صفتك عند إنشاء الغرفة *
                </label>
                <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setCreateCreatorRole('representative')}
                    className={`h-10 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      createCreatorRole === 'representative'
                        ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm border border-[var(--accent-border)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>ممثل الشعبة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateCreatorRole('department_head')}
                    className={`h-10 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      createCreatorRole === 'department_head'
                        ? 'bg-[var(--bg-surface)] text-[var(--urgent)] shadow-sm border border-[var(--urgent-border)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>رئيس القسم</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* 1. Searchable Iraqi Institution Selector */}
                <div className="sm:col-span-2">
                  <SearchableComboField
                    id="create-institution"
                    label="المؤسسة التعليمية (جامعة حكومية / تقنية / أهلية / معهد)"
                    required
                    value={createUni}
                    onChange={(nextVal, opt) => {
                      setCreateUni(nextVal);
                      if (opt) {
                        const matched = IRAQ_INSTITUTIONS_2026.find((i) => i.id === opt.value);
                        if (matched) {
                          setCreateInstitutionCategory(matched.category);
                          if (matched.category === 'technical_institute') {
                            setCreateCollegeTypeId('institute_dept');
                            setCreateCollege('الأقسام التقنية في المعهد');
                            setCreateProgramType('diploma');
                          } else if (matched.category === 'technical_university') {
                            setCreateCollegeTypeId('tech_engineering');
                            setCreateCollege('كلية التقنيات الهندسية');
                          }
                        } else {
                          setCreateInstitutionCategory('custom');
                        }
                      } else if (isCustomUni) {
                        setCreateInstitutionCategory('custom');
                      }
                    }}
                    options={institutionComboOptions}
                    placeholder="ابحث واختر الجامعة أو الكلية الأهلية أو المعهد..."
                    searchPlaceholder="ابحث مثل: بغداد، التكنولوجية، التقنية، المنصور، المعهد..."
                    customToggleLabel="غير موجود / كتابة اسم الجامعة أو الكلية يدوياً"
                    customInputPlaceholder="اكتب اسم الجامعة أو الكلية أو المعهد المستحدث..."
                    forceCustomMode={isCustomUni}
                    onCustomModeChange={(custom) => {
                      setIsCustomUni(custom);
                      if (custom) setCreateInstitutionCategory('custom');
                    }}
                  />
                </div>

                {/* 2. College / Institute Type Selector */}
                <div>
                  <label
                    htmlFor="create-college-type"
                    className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    نوع الكلية / المعهد *
                  </label>
                  <select
                    id="create-college-type"
                    value={createCollegeTypeId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setCreateCollegeTypeId(nextId);
                      setCreateDept('');
                      setIsCustomDept(false);
                      if (nextId === 'custom') {
                        setCreateCollege(customCollegeTypeText);
                      } else {
                        const found = IRAQ_COLLEGE_TYPES_2026.find((c) => c.id === nextId);
                        if (found) {
                          setCreateCollege(found.defaultCollegeName);
                          if (nextId === 'institute_dept') {
                            setCreateProgramType('diploma');
                          } else if (nextId === 'medical') {
                            setCreateProgramType('five_year');
                          }
                        }
                      }
                    }}
                    className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {IRAQ_COLLEGE_TYPES_2026.map((ct) => (
                      <option key={ct.id} value={ct.id}>
                        {ct.label}
                      </option>
                    ))}
                    <option value="custom">نوع آخر (كتابة يدوياً)</option>
                  </select>
                </div>

                {/* Exact / Official College Display Name (pre-filled or manual) */}
                <div>
                  <label
                    htmlFor="create-college-name"
                    className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    {createCollegeTypeId === 'custom'
                      ? 'اكتب نوع واسم الكلية / المعهد يدوياً *'
                      : 'الاسم الرسمي للكلية / المعهد *'}
                  </label>
                  <input
                    id="create-college-name"
                    type="text"
                    value={createCollegeTypeId === 'custom' ? customCollegeTypeText : createCollege}
                    onChange={(e) => {
                      if (createCollegeTypeId === 'custom') {
                        setCustomCollegeTypeText(e.target.value);
                        setCreateCollege(e.target.value);
                      } else {
                        setCreateCollege(e.target.value);
                      }
                    }}
                    placeholder="مثال: كلية الهندسة أو كلية التقنيات الهندسية"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                {/* 3. Searchable Mapped 2026 Department Selector */}
                <div className="sm:col-span-2">
                  <SearchableComboField
                    id="create-department"
                    label="القسم / التخصص العلمي (محدّث لعام 2026)"
                    required
                    value={createDept}
                    onChange={(nextVal) => setCreateDept(nextVal)}
                    options={departmentComboOptions}
                    placeholder="ابحث واختر القسم العلمي أو التخصص..."
                    searchPlaceholder="ابحث مثل: الأمن السيبراني، البرمجيات، الذكاء الاصطناعي، التخدير..."
                    customToggleLabel="قسم غير مدرج / كتابة اسم القسم يدوياً"
                    customInputPlaceholder="اكتب اسم القسم أو التخصص المستحدث يدوياً..."
                    forceCustomMode={isCustomDept}
                    onCustomModeChange={setIsCustomDept}
                  />
                </div>

                {/* 4. Stage, Study Shift (Morning/Evening), and Section */}
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    المرحلة الدراسية *
                  </label>
                  <select
                    value={createStage}
                    onChange={(e) => setCreateStage(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {STAGE_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      نوع الدراسة *
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 h-11 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                      {STUDY_SHIFT_OPTIONS.map((shift) => {
                        const active = createStudyShift === shift.id;
                        return (
                          <button
                            key={shift.id}
                            type="button"
                            onClick={() => setCreateStudyShift(shift.id)}
                            className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--bg-surface)] text-[var(--accent)] border border-[var(--accent-border)] shadow-sm'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {shift.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      الشعبة / الكروب *
                    </label>
                    <input
                      type="text"
                      value={createSection}
                      onChange={(e) => setCreateSection(e.target.value)}
                      placeholder="شعبة أ"
                      className="w-full h-11 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    اسم الغرفة / الشعبة *
                  </label>
                  <input
                    type="text"
                    value={createRoomName}
                    onChange={(e) => {
                      setCreateRoomName(e.target.value);
                      setRoomNameManuallyEdited(true);
                    }}
                    placeholder="مثال: دفعة هندسة تقنيات الأمن السيبراني — شعبة أ"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    معرّف الغرفة المختصر Room ID (اختياري)
                  </label>
                  <input
                    type="text"
                    value={createRoomSlug}
                    onChange={(e) => setCreateRoomSlug(e.target.value.toLowerCase())}
                    placeholder="مثال: cyber-stage3-a"
                    dir="ltr"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    الاسم الكامل لممثل الشعبة{' '}
                    {createCreatorRole === 'representative' ? '*' : '(اختياري)'}
                  </label>
                  <input
                    type="text"
                    value={createRepName}
                    onChange={(e) => setCreateRepName(e.target.value)}
                    placeholder="مثال: أحمد كريم"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    اسم ولقب رئيس القسم{' '}
                    {createCreatorRole === 'department_head' ? '*' : '(اختياري)'}
                  </label>
                  <input
                    type="text"
                    value={createHeadName}
                    onChange={(e) => setCreateHeadName(e.target.value)}
                    placeholder="مثال: أ.د. مهند عبد الكريم"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className={pinRequired ? '' : 'sm:col-span-2'}>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    الفصل الدراسي
                  </label>
                  <input
                    type="text"
                    value={createSemester}
                    onChange={(e) => setCreateSemester(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                {pinRequired && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--urgent)] mb-1.5">
                      مفتاح تفعيل إنشاء الغرف (Activation PIN) *
                    </label>
                    <input
                      type="password"
                      value={creationPin}
                      onChange={(e) => setCreationPin(e.target.value)}
                      placeholder="أدخل رمز التفعيل المعتمد"
                      dir="ltr"
                      className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--urgent-border)] text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                )}
              </div>

              {/* Academic Program Duration Selector (TTL) */}
              <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>مدة البرنامج الدراسي (الإغلاق والحذف التلقائي بعد الانتهاء) *</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PROGRAM_DURATION_OPTIONS.map((opt) => {
                    const active = createProgramType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCreateProgramType(opt.id)}
                        className={`btn-tactile text-right rounded-xl p-3 border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--text-primary)]'
                            : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-border)]'
                        }`}
                      >
                        <p className={`text-xs font-bold ${active ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
                          {opt.label}
                        </p>
                        <p className="text-[11px] mt-1 leading-snug">{opt.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Custom Codes */}
              <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3.5 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomCodes}
                    onChange={(e) => setUseCustomCodes(e.target.checked)}
                    className="w-4 h-4 rounded accent-[var(--accent)]"
                  />
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    تحديد أكواد دخول مخصصة يدوياً (اختياري — وإلا يولّد النظام STD-XXXX و REP-XXXX و HEAD-XXXX تلقائياً)
                  </span>
                </label>

                {useCustomCodes && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
                    <input
                      type="text"
                      value={customStudentCode}
                      onChange={(e) => setCustomStudentCode(e.target.value.toUpperCase())}
                      placeholder="كود الطلاب (STD-XXXX)"
                      dir="ltr"
                      className="h-10 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <input
                      type="text"
                      value={customRepCode}
                      onChange={(e) => setCustomRepCode(e.target.value.toUpperCase())}
                      placeholder="كود الممثل (REP-XXXX)"
                      dir="ltr"
                      className="h-10 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <input
                      type="text"
                      value={customHeadCode}
                      onChange={(e) => setCustomHeadCode(e.target.value.toUpperCase())}
                      placeholder="كود رئيس القسم (HEAD-XXXX)"
                      dir="ltr"
                      className="h-10 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                )}
              </div>

              {createError && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-primary)] bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 text-[var(--urgent)] shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              {duplicateRoom && (
                <div className="bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-xl p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-[var(--urgent)] shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs sm:text-sm font-bold text-[var(--urgent)]">
                        توجد غرفة مسجلة مسبقاً لنفس الجامعة والكلية والقسم والمرحلة والشعبة
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {duplicateRoom.roomName} · كود الطلاب:{' '}
                        <span className="font-mono font-semibold text-[var(--accent)]" dir="ltr">
                          {duplicateRoom.studentCode || duplicateRoom.roomCode}
                        </span>{' '}
                        · الممثل: {duplicateRoom.repName}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>{creating ? 'جارٍ إنشاء الغرفة...' : 'إنشاء الغرفة وتوليد الأكواد الثلاثة'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );

  if (mode === 'gateway') {
    if (!isOpen) return null;
    return (
      <div className="min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-250">
        <main className="flex-1 flex items-center">{content}</main>
        <DeveloperFooter
          hasBottomNav={false}
          maxWidthClass="max-w-4xl"
          onOpenAbout={() => setShowAboutModal(true)}
          onNotify={onNotify}
        />
        <AboutDeveloperModal
          isOpen={showAboutModal}
          onClose={() => setShowAboutModal(false)}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onClose ?? (() => {})}
      ariaLabelledBy="room-selector-title"
      maxWidthClass="max-w-4xl"
      panelClassName="max-h-[90dvh] overflow-y-auto bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-6 md:p-7 shadow-[var(--modal-shadow)] space-y-6"
    >
      {content}
    </AnimatedModal>
  );
}
