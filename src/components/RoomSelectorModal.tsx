import { useState, useEffect, useRef, FormEvent, useMemo } from 'react';
import {
  Building2,
  KeyRound,
  Plus,
  Trash2,
  ArrowLeft,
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
} from 'lucide-react';
import {
  CreateRoomInput,
  CreateRoomOutcome,
  CreateRoomResult,
  RoomInfo,
  SavedRoomRecord,
} from '../types/hub';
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
  isDark?: boolean;
  onToggleTheme?: () => void;
  onClose?: () => void;
  onSelectRoom: (roomId: string, unlockRep?: boolean) => void;
  onRemoveSavedRoom: (roomId: string) => void;
  onCreateRoom: (input: CreateRoomInput) => Promise<CreateRoomOutcome>;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

type GatewayTab = 'join' | 'create';

const GATEWAY_TABS: { id: GatewayTab; label: string; icon: typeof Search }[] = [
  { id: 'join', label: 'دخول لغرفة', icon: Search },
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

export function RoomSelectorModal({
  mode,
  isOpen,
  rooms,
  savedRooms,
  activeRoomId,
  isDark = false,
  onToggleTheme,
  onClose,
  onSelectRoom,
  onRemoveSavedRoom,
  onCreateRoom,
  onNotify,
}: RoomSelectorModalProps) {
  const [activeTab, setActiveTab] = useState<GatewayTab>('join');

  // Direct Code Entry state
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');

  // Cascading Hierarchy state
  const [selectedUni, setSelectedUni] = useState('');
  const [selectedCollege, setSelectedCollege] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedStage, setSelectedStage] = useState('');
  const [selectedSection, setSelectedSection] = useState('');

  // Create Room Form state
  const [createUni, setCreateUni] = useState('');
  const [createCollege, setCreateCollege] = useState('');
  const [createDept, setCreateDept] = useState('');
  const [createStage, setCreateStage] = useState('المرحلة الثالثة');
  const [createSection, setCreateSection] = useState('شعبة أ');
  const [createRoomName, setCreateRoomName] = useState('');
  const [createRepName, setCreateRepName] = useState('');
  const [createSemester, setCreateSemester] = useState('الفصل الدراسي الأول 2026–2027');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [duplicateRoom, setDuplicateRoom] = useState<RoomInfo | null>(null);
  const [createdResult, setCreatedResult] = useState<CreateRoomResult | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'passcode' | null>(null);
  const [showAboutModal, setShowAboutModal] = useState(false);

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
  }, [isOpen, activeTab]);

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

  function handleCodeSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = roomCodeInput.trim().toUpperCase();
    if (!cleaned) {
      setCodeError('يرجى إدخال رمز الغرفة.');
      return;
    }
    const found = rooms.find((r) => r.roomCode.toUpperCase() === cleaned);
    if (!found) {
      setCodeError('لم يتم العثور على غرفة بهذا الرمز. تأكد من الرمز أو اختر من التسلسل الجامعي.');
      return;
    }
    setCodeError('');
    setRoomCodeInput('');
    onSelectRoom(found.roomId);
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    if (
      !createUni.trim() ||
      !createCollege.trim() ||
      !createDept.trim() ||
      !createStage.trim() ||
      !createSection.trim() ||
      !createRoomName.trim()
    ) {
      setCreateError('يرجى إكمال جميع الحقول المطلوبة لإنشاء الغرفة.');
      return;
    }
    setCreating(true);
    setCreateError('');
    setDuplicateRoom(null);
    try {
      const outcome = await onCreateRoom({
        university: createUni,
        college: createCollege,
        department: createDept,
        stage: createStage,
        section: createSection,
        roomName: createRoomName,
        repName: createRepName.trim() || 'ممثل الدفعة',
        semesterLabel: createSemester,
      });
      if (outcome.status === 'duplicate') {
        setDuplicateRoom(outcome.existingRoom);
        onNotify('هذه الغرفة موجودة بالفعل؛ يمكنك الانضمام إليها مباشرة.', 'error');
      } else {
        setCreatedResult(outcome.result);
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'تعذر إنشاء الغرفة.');
    } finally {
      setCreating(false);
    }
  }

  async function handleCopyText(text: string, field: 'code' | 'passcode') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      onNotify(field === 'code' ? 'تم نسخ رمز الغرفة للطلاب.' : 'تم نسخ الرمز السري للممثل.');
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
    setCreateUni('');
    setCreateCollege('');
    setCreateDept('');
    setCreateRoomName('');
    setCreateRepName('');
    setCreateError('');
  }

  const content = (
    <div
      ref={containerRef}
      className={
        mode === 'gateway'
          ? 'w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 md:py-10 space-y-6'
          : 'space-y-6'
      }
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div className="flex items-start gap-3.5">
          <BrandLogo size="lg" framed />
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mb-0.5">
              <span>منصة الدفعة</span>
              <span aria-hidden="true">·</span>
              <span>نظام الغرف الجامعية المعزولة</span>
            </div>
            <h1
              id="room-selector-title"
              className="text-xl md:text-2xl font-bold text-[var(--text-primary)] leading-tight [text-wrap:balance]"
            >
              اختر غرفتك الدراسية أو أنشئ غرفة جديدة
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

          <SlidingTabs
            items={GATEWAY_TABS}
            value={activeTab}
            onChange={setActiveTab}
            ariaLabel="وضع بوابة الغرف"
          />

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

      {/* Campus & Cohort Rooms Visual Banner */}
      <IllustratedBanner
        compact
        eyebrow="بوابة الغرف الجامعية المعزولة"
        title="اختر جامعتك وقسمك أو أنشئ غرفة لشعبتك"
        description="ادخل برمز الغرفة المباشر أو عبر التسلسل الجامعي للوصول إلى تبليغات وملازم وجدول شعبتك فقط، أو أنشئ غرفة جديدة كـممثل دفعة."
        svgVariant="campus"
        icon={Building2}
        tips={[
          { icon: KeyRound, label: 'دخول فوري برمز الغرفة' },
          { icon: Layers, label: 'بيانات معزولة لكل شعبة' },
          { icon: ShieldCheck, label: 'رموز خاصة بالممثل والمساعدين' },
        ]}
      />

      {/* TAB 1: JOIN EXISTING ROOM */}
      {activeTab === 'join' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Right Column (7 cols): Direct Code + Hierarchical Selector */}
          <div className="lg:col-span-7 space-y-5">
            {/* Method A: Direct Room Code */}
            <section
              data-reveal=""
              aria-label="الدخول عبر رمز الغرفة"
              className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    1. الدخول السريع برمز الغرفة (Room Code)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    أدخل الرمز الذي شاركه ممثل دفعتك للانتقال الفوري إلى غرفتكم
                  </p>
                </div>
                <KeyRound className="w-5 h-5 text-[var(--accent)] shrink-0" />
              </div>

              <form onSubmit={handleCodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => {
                    setRoomCodeInput(e.target.value.toUpperCase());
                    if (codeError) setCodeError('');
                  }}
                  placeholder="مثال: UOB-SE3A"
                  dir="ltr"
                  className="flex-1 h-11 px-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm font-mono tracking-wider text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>دخول فوري</span>
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                </button>
              </form>

              {codeError && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-primary)] bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 text-[var(--urgent)] shrink-0" />
                  <span>{codeError}</span>
                </div>
              )}

              {/* Quick Demo Codes */}
              <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">رموز تجريبية جاهزة:</span>
                {demoRooms.map((r) => (
                  <button
                    key={r.roomId}
                    type="button"
                    onClick={() => onSelectRoom(r.roomId)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[32px] rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors font-mono tabular-nums cursor-pointer"
                    dir="ltr"
                    title={`${r.university} — ${r.department} (${r.section})`}
                  >
                    {r.roomCode}
                  </button>
                ))}
              </div>
            </section>

            {/* Method B: Hierarchical Selector */}
            <section
              data-reveal=""
              aria-label="اختيار الغرفة بالتسلسل الهرمي"
              className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    2. الاختيار عبر التسلسل الجامعي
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
                {/* 1. University */}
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

                {/* 2. College */}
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

                {/* 3. Department */}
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

                {/* 4. Stage */}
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

                {/* 5. Section */}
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

              {/* Matched Room Preview & Enter Button */}
              {matchedHierarchyRoom ? (
                <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="font-mono font-semibold text-[var(--accent)]" dir="ltr">
                        {matchedHierarchyRoom.roomCode}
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
                    onClick={() => onSelectRoom(matchedHierarchyRoom.roomId)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>دخول إلى الغرفة</span>
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-secondary)] pt-1">
                  أكمل اختيار التسلسل من الجامعة حتى الشعبة للوصول إلى الغرفة المطابقة.
                </p>
              )}
            </section>
          </div>

          {/* Left Column (5 cols): Saved Rooms + Ready Demo Directory */}
          <div className="lg:col-span-5 space-y-5">
            {/* Saved Rooms (localStorage) */}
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
                  description="عند دخولك لأي غرفة أو إنشائها، ستُحفظ هنا تلقائياً للدخول السريع في المرات القادمة."
                />
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-y-auto">
                  {savedRoomItems.map(({ room }) => {
                    const isCurrent = room.roomId === activeRoomId;
                    return (
                      <div
                        key={room.roomId}
                        className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            <span className="font-mono font-semibold text-[var(--accent)]" dir="ltr">
                              {room.roomCode}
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
                            {room.university} · {room.department} · {room.stage} ({room.section})
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSelectRoom(room.roomId)}
                            className="px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] transition-opacity whitespace-nowrap cursor-pointer"
                          >
                            دخول سريع
                          </button>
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

            {/* Pre-seeded Demo Rooms Directory */}
            <section
              data-reveal=""
              aria-label="الغرف الافتراضية الجاهزة"
              className="card-interactive bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  غرف تجريبية متاحة للمعاينة ({demoRooms.length})
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                كل غرفة تملك بياناتها المعزولة تماماً (تبليغات، ملازم، جدول، ورمز ممثل خاص بها).
              </p>

              <div className="divide-y divide-[var(--border-subtle)]">
                {demoRooms.map((room) => {
                  const isCurrent = room.roomId === activeRoomId;
                  return (
                    <div
                      key={room.roomId}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {room.university} — {room.department} ({room.section})
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          {room.stage} · رمز الغرفة:{' '}
                          <span className="font-mono font-semibold text-[var(--accent)]" dir="ltr">
                            {room.roomCode}
                          </span>{' '}
                          · رمز الممثل:{' '}
                          <span className="font-mono font-semibold text-[var(--text-primary)]" dir="ltr">
                            {room.repPasscode}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectRoom(room.roomId)}
                        className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isCurrent
                            ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)]'
                            : 'bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)]'
                        }`}
                      >
                        {isCurrent ? 'نشطة حالياً' : 'دخول'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: CREATE NEW ROOM (REP) */}
      {activeTab === 'create' && (
        <div className="max-w-[720px] mx-auto">
          {createdResult ? (
            <div className="bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl p-6 md:p-7 space-y-6">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">
                    تم إنشاء الغرفة بنجاح وعزل بياناتها!
                  </h2>
                  <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
                    {createdResult.room.university} · {createdResult.room.college} ·{' '}
                    {createdResult.room.department} · {createdResult.room.stage} (
                    {createdResult.room.section})
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Student Room Code */}
                <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      رمز الغرفة للطلاب (للمشاركة)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(createdResult.room.roomCode, 'code')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedField === 'code' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>نسخ</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p
                    className="text-xl font-bold font-mono tracking-wider text-[var(--accent)] tabular-nums select-all"
                    dir="ltr"
                  >
                    {createdResult.room.roomCode}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    يستخدمه طلبة الشعبة للدخول الفوري إلى هذه الغرفة.
                  </p>
                </div>

                {/* Rep Secret Passcode */}
                <div className="bg-[var(--bg-inset)] border border-[var(--urgent-border)] rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--urgent)]">
                      الرمز السري الخاص بالممثل
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(createdResult.room.repPasscode, 'passcode')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--urgent-border)] text-xs text-[var(--text-primary)] cursor-pointer"
                    >
                      {copiedField === 'passcode' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[var(--urgent)]" />
                          <span>نسخ</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p
                    className="text-xl font-bold font-mono tracking-[0.2em] text-[var(--urgent)] tabular-nums select-all"
                    dir="ltr"
                  >
                    {createdResult.room.repPasscode}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    احتفظ بهذا الرمز؛ يُطلب عند فتح لوحة إدارة الممثل لهذه الغرفة فقط.
                  </p>
                </div>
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
                  onClick={() => onSelectRoom(createdResult.room.roomId, true)}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-semibold text-[var(--accent-fg)] transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>الدخول للغرفة وتفعيل وضع الممثل</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleCreateSubmit}
              className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 md:p-6 space-y-4"
            >
              <div className="flex items-start gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base md:text-lg font-bold text-[var(--text-primary)]">
                    إنشاء غرفة جديدة لدفعتك أو شعبتك
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    سيقوم النظام بتوليد رمز غرفة للطلاب ورمز سري خاص بالممثل مع عزل كامل للبيانات
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    الجامعة *
                  </label>
                  <input
                    type="text"
                    list="uni-suggestions"
                    value={createUni}
                    onChange={(e) => setCreateUni(e.target.value)}
                    placeholder="مثال: جامعة بغداد"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                  <datalist id="uni-suggestions">
                    {universities.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    الكلية / المعهد *
                  </label>
                  <input
                    type="text"
                    value={createCollege}
                    onChange={(e) => setCreateCollege(e.target.value)}
                    placeholder="مثال: كلية الهندسة"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    القسم *
                  </label>
                  <input
                    type="text"
                    value={createDept}
                    onChange={(e) => setCreateDept(e.target.value)}
                    placeholder="مثال: هندسة الحاسوب"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      المرحلة *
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

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                      الشعبة *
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
                    اسم الغرفة *
                  </label>
                  <input
                    type="text"
                    value={createRoomName}
                    onChange={(e) => setCreateRoomName(e.target.value)}
                    placeholder="مثال: دفعة هندسة الحاسوب — شعبة أ"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                    اسم ممثل الغرفة (اختياري)
                  </label>
                  <input
                    type="text"
                    value={createRepName}
                    onChange={(e) => setCreateRepName(e.target.value)}
                    placeholder="مثال: أحمد كريم"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div>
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
                        {duplicateRoom.roomName} · رمز الغرفة:{' '}
                        <span className="font-mono font-semibold text-[var(--accent)]" dir="ltr">
                          {duplicateRoom.roomCode}
                        </span>{' '}
                        · الممثل: {duplicateRoom.repName}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDuplicateRoom(null)}
                      className="px-3.5 py-2 min-h-[38px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      تعديل البيانات
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectRoom(duplicateRoom.roomId)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-[var(--urgent)] hover:bg-[var(--urgent-hover)] text-xs font-bold text-[var(--urgent-fg)] transition-colors cursor-pointer"
                    >
                      <span>الانضمام إلى الغرفة الموجودة</span>
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    </button>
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
                  <span>{creating ? 'جارٍ إنشاء الغرفة...' : 'إنشاء الغرفة وتوليد الرموز'}</span>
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
