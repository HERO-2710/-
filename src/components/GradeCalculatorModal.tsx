import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  X,
  Save,
  RotateCcw,
  Shield,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { GradeSystemMode, RoomGradeProfile, Subject, SubjectGradeEntry } from '../types/hub';
import {
  clearRoomGradeProfile,
  getRoomGradeProfile,
  saveRoomGradeProfile,
} from '../services/dataService';
import { AnimatedModal } from './AnimatedModal';
import { SlidingTabs } from './SlidingTabs';
import { AnimatedCounter } from './AnimatedCounter';
import { IllustratedBanner } from './IllustratedBanner';
import { EmptyStateIllustration } from './illustrations/VisualIllustrations';

interface GradeCalculatorModalProps {
  isOpen: boolean;
  roomId: string;
  roomName: string;
  subjects: Subject[];
  onClose: () => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

const SYSTEM_TABS: { id: GradeSystemMode; label: string }[] = [
  { id: 'courses', label: 'نظام الكورسات / بولونيا' },
  { id: 'annual', label: 'النظام السنوي' },
];

const WEIGHT_PRESETS = [
  { label: '40% سعي · 60% فاينل', weight: 40 },
  { label: '50% سعي · 50% فاينل', weight: 50 },
  { label: '30% سعي · 70% فاينل', weight: 30 },
];

const GRADE_TARGETS = [
  { target: 50, label: 'النجاح (مقبول)', minPct: 50 },
  { target: 70, label: 'جيد', minPct: 70 },
  { target: 80, label: 'جيد جداً', minPct: 80 },
  { target: 90, label: 'امتياز', minPct: 90 },
];

function defaultComponentMaxes(courseworkWeight: number) {
  if (courseworkWeight === 50) {
    return { quizzesMax: 10, midtermMax: 25, labMax: 15 };
  }
  if (courseworkWeight === 30) {
    return { quizzesMax: 5, midtermMax: 15, labMax: 10 };
  }
  return { quizzesMax: 10, midtermMax: 20, labMax: 10 };
}

function makeDefaultEntry(subject: Pick<Subject, 'id' | 'name'>, courseworkWeight: number): SubjectGradeEntry {
  const maxes = defaultComponentMaxes(courseworkWeight);
  return {
    subjectId: subject.id,
    subjectName: subject.name,
    quizzesScore: 0,
    quizzesMax: maxes.quizzesMax,
    midtermScore: 0,
    midtermMax: maxes.midtermMax,
    labScore: 0,
    labMax: maxes.labMax,
    units: 3,
  };
}

function clampNumber(val: number, min: number, max: number): number {
  if (Number.isNaN(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function fmtScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function computeEntryStats(entry: SubjectGradeEntry, courseworkWeight: number) {
  const rawMax = entry.quizzesMax + entry.midtermMax + entry.labMax;
  const rawEarned =
    clampNumber(entry.quizzesScore, 0, entry.quizzesMax) +
    clampNumber(entry.midtermScore, 0, entry.midtermMax) +
    clampNumber(entry.labScore, 0, entry.labMax);

  const ratio = rawMax > 0 ? Math.min(1, Math.max(0, rawEarned / rawMax)) : 0;
  const currentCoursework = ratio * courseworkWeight;
  const finalWeight = Math.max(10, 100 - courseworkWeight);
  const hasAnyScore = rawEarned > 0;

  return {
    rawEarned,
    rawMax,
    ratio,
    currentCoursework,
    finalWeight,
    hasAnyScore,
  };
}

export function GradeCalculatorModal({
  isOpen,
  roomId,
  roomName,
  subjects,
  onClose,
  onNotify,
}: GradeCalculatorModalProps) {
  const [profile, setProfile] = useState<RoomGradeProfile>(() => getRoomGradeProfile(roomId));
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () => subjects[0]?.id ?? 'custom-1'
  );
  const [barsReady, setBarsReady] = useState(false);

  // Sync profile cleanly whenever roomId changes
  useEffect(() => {
    const loaded = getRoomGradeProfile(roomId);
    setProfile(loaded);
    setSelectedSubjectId(subjects[0]?.id ?? Object.keys(loaded.entries)[0] ?? 'custom-1');
  }, [roomId, subjects]);

  useEffect(() => {
    if (!isOpen) {
      setBarsReady(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => setBarsReady(true));
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, selectedSubjectId]);

  const effectiveSubjects = useMemo(() => {
    if (subjects.length > 0) return subjects;
    return [
      {
        id: 'custom-1',
        roomId,
        name: 'مادة دراسية تجريبية',
        code: 'SUB101',
        instructor: '',
        term: '',
        description: '',
        updatedAt: '',
      },
    ];
  }, [subjects, roomId]);

  const activeSubject =
    effectiveSubjects.find((s) => s.id === selectedSubjectId) ?? effectiveSubjects[0];

  const activeEntry: SubjectGradeEntry = useMemo(() => {
    const existing = profile.entries[activeSubject.id];
    if (existing) return existing;
    return makeDefaultEntry(activeSubject, profile.courseworkWeight);
  }, [profile.entries, profile.courseworkWeight, activeSubject]);

  const stats = useMemo(
    () => computeEntryStats(activeEntry, profile.courseworkWeight),
    [activeEntry, profile.courseworkWeight]
  );

  // Cumulative summary across all entered subjects in this room
  const cumulativeSummary = useMemo(() => {
    let weightedSum = 0;
    let totalUnits = 0;
    let enteredCount = 0;

    for (const subj of effectiveSubjects) {
      const entry = profile.entries[subj.id];
      if (!entry) continue;
      const st = computeEntryStats(entry, profile.courseworkWeight);
      if (!st.hasAnyScore) continue;
      enteredCount += 1;
      const units = Math.max(1, entry.units || 3);
      weightedSum += st.ratio * 100 * units;
      totalUnits += units;
    }

    const avgPct = totalUnits > 0 ? weightedSum / totalUnits : 0;
    const gpa4 = avgPct > 0 ? Math.min(4, Math.max(0, (avgPct / 100) * 4)) : 0;

    let standing = 'أدخل درجاتك لحساب المعدل';
    if (enteredCount > 0) {
      if (avgPct >= 90) standing = 'امتياز';
      else if (avgPct >= 80) standing = 'جيد جداً';
      else if (avgPct >= 70) standing = 'جيد';
      else if (avgPct >= 60) standing = 'متوسط';
      else if (avgPct >= 50) standing = 'مقبول';
      else standing = 'يحتاج دعم وتركيز';
    }

    return { enteredCount, avgPct, gpa4, standing };
  }, [effectiveSubjects, profile.entries, profile.courseworkWeight]);

  function updateProfile(next: RoomGradeProfile) {
    setProfile(next);
    saveRoomGradeProfile(roomId, next);
  }

  function handleSystemChange(system: GradeSystemMode) {
    const suggestedWeight = system === 'courses' ? 40 : 40;
    updateProfile({
      ...profile,
      system,
      courseworkWeight: profile.courseworkWeight || suggestedWeight,
    });
  }

  function handleWeightChange(nextWeight: number) {
    const clamped = clampNumber(Math.round(nextWeight), 10, 70);
    updateProfile({
      ...profile,
      courseworkWeight: clamped,
    });
  }

  function updateActiveEntry(patch: Partial<SubjectGradeEntry>) {
    const merged: SubjectGradeEntry = {
      ...activeEntry,
      ...patch,
      subjectId: activeSubject.id,
      subjectName: activeSubject.name,
    };
    updateProfile({
      ...profile,
      entries: {
        ...profile.entries,
        [activeSubject.id]: merged,
      },
    });
  }

  function handleExplicitSave() {
    saveRoomGradeProfile(roomId, profile);
    onNotify('تم حفظ درجاتك محلياً في هذا الجهاز بخصوصية تامة.');
  }

  function handleResetGrades() {
    clearRoomGradeProfile(roomId);
    const fresh = getRoomGradeProfile(roomId);
    setProfile(fresh);
    onNotify('تم مسح درجات الحاسبة المحفوظة لهذه الغرفة.');
  }

  const neededToPass = Math.max(0, 50 - stats.currentCoursework);
  const smartGuidance = (() => {
    if (!stats.hasAnyScore) {
      return {
        tone: 'neutral' as const,
        text: `أدخل درجات الكوزات والمد والمختبر أعلاه لحساب سعيك من ${profile.courseworkWeight} ومعرفة الدرجة المطلوبة في الفاينل.`,
      };
    }
    if (neededToPass <= 0) {
      return {
        tone: 'excellent' as const,
        text: `وضعك ممتاز جداً! حققت ${fmtScore(stats.currentCoursework)} من ${profile.courseworkWeight} وضمنت درجة النجاح مسبقاً — ركّز الآن على حصد الامتياز.`,
      };
    }
    if (neededToPass <= stats.finalWeight * 0.48) {
      return {
        tone: 'excellent' as const,
        text: `وضعك ممتاز! تحتاج ${fmtScore(neededToPass)} من ${stats.finalWeight} في الفاينل للنجاح، والامتياز بمتناول يدك.`,
      };
    }
    if (neededToPass <= stats.finalWeight * 0.72) {
      return {
        tone: 'good' as const,
        text: `تحتاج ${fmtScore(neededToPass)} من ${stats.finalWeight} في الفاينل للنجاح؛ مستواك متوازن واستمر بالمراجعة المنظمة.`,
      };
    }
    if (neededToPass <= stats.finalWeight) {
      return {
        tone: 'warn' as const,
        text: `تحتاج ${fmtScore(neededToPass)} من ${stats.finalWeight} في الفاينل للنجاح — ركّز على هذه المادة وراجع الملخصات وبنك الأسئلة.`,
      };
    }
    return {
      tone: 'warn' as const,
      text: `تنبيه: الدرجة المطلوبة للنجاح (${fmtScore(neededToPass)}) تتجاوز درجة الفاينل (${stats.finalWeight})؛ راجع تدريسي المادة حول درجات النشاط والمختبر.`,
    };
  })();

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="grade-calc-modal-title"
      maxWidthClass="max-w-2xl"
      panelClassName="max-h-[90vh] flex flex-col bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden shadow-[var(--modal-shadow)]"
    >
      {/* Modal Header */}
      <div className="px-5 py-4 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] flex items-start justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 id="grade-calc-modal-title" className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
              حاسبة السعي والتقدير التراكمي
            </h2>
            <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mt-0.5 truncate">
              <Shield className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>خاصة بك محلياً فقط ({roomName})</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق حاسبة السعي"
          className="btn-tactile min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        <IllustratedBanner
          compact
          eyebrow="الأدوات الدراسية الذكية"
          title="حاسبة السعي والتقدير التراكمي"
          description="اختر نظام دراستك وأوزان السعي، وأدخل درجاتك لتحصل فوراً على الدرجة المطلوبة في الفاينل ومؤشر المعدل التراكمي — وتبقى درجاتك محفوظة بخصوصية على جهازك فقط."
          svgVariant="calculator"
          icon={Calculator}
          tips={[
            { icon: TrendingUp, label: 'تحليل الدرجة المطلوبة للنجاح والامتياز' },
            { icon: Shield, label: 'حفظ محلي خاص لكل طالب' },
          ]}
        />

        {/* System & Weight Configuration */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SlidingTabs
              items={SYSTEM_TABS}
              value={profile.system}
              onChange={handleSystemChange}
              ariaLabel="اختيار النظام الدراسي"
              surfaceClassName="bg-[var(--bg-inset)] border border-[var(--border-subtle)]"
            />

            <div className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
              السعي:{' '}
              <span className="text-[var(--accent)] font-mono">{profile.courseworkWeight}%</span>
              <span className="mx-1.5">·</span>
              الفاينل:{' '}
              <span className="text-[var(--text-primary)] font-mono">
                {100 - profile.courseworkWeight}%
              </span>
            </div>
          </div>

          {/* Flexible Weight Presets + Slider */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-1.5">
              {WEIGHT_PRESETS.map((preset) => {
                const active = profile.courseworkWeight === preset.weight;
                return (
                  <button
                    key={preset.weight}
                    type="button"
                    onClick={() => handleWeightChange(preset.weight)}
                    className={`btn-tactile px-2.5 py-1.5 min-h-[32px] rounded-lg border text-xs font-semibold cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                        : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <label htmlFor="coursework-weight-range" className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                تخصيص وزن السعي:
              </label>
              <input
                id="coursework-weight-range"
                type="range"
                min={10}
                max={70}
                step={5}
                value={profile.courseworkWeight}
                onChange={(e) => handleWeightChange(Number(e.target.value))}
                className="flex-1 accent-[var(--accent)] cursor-pointer"
              />
              <span className="text-xs font-mono font-bold text-[var(--accent)] tabular-nums w-10 text-left" dir="ltr">
                {profile.courseworkWeight}%
              </span>
            </div>
          </div>
        </div>

        {/* Subject Selector */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label htmlFor="grade-subject-select" className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>المادة الدراسية</span>
            </label>
            <select
              id="grade-subject-select"
              value={activeSubject.id}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="sm:w-72 h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              {effectiveSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          {/* Component Score Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Quizzes */}
            <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3 space-y-2">
              <span className="block text-xs font-semibold text-[var(--text-primary)]">
                الكوزات والنشاط
              </span>
              <div className="flex items-center gap-2" dir="ltr">
                <input
                  type="number"
                  min={0}
                  max={activeEntry.quizzesMax}
                  step={0.5}
                  value={activeEntry.quizzesScore}
                  onChange={(e) =>
                    updateActiveEntry({
                      quizzesScore: clampNumber(Number(e.target.value), 0, activeEntry.quizzesMax),
                    })
                  }
                  aria-label="درجة الكوزات"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono text-center text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <span className="text-xs text-[var(--text-secondary)]">/</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={activeEntry.quizzesMax}
                  onChange={(e) => {
                    const max = clampNumber(Number(e.target.value), 1, 100);
                    updateActiveEntry({
                      quizzesMax: max,
                      quizzesScore: Math.min(activeEntry.quizzesScore, max),
                    });
                  }}
                  aria-label="الدرجة الكلية للكوزات"
                  className="w-16 h-9 px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-center text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            {/* Midterm */}
            <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3 space-y-2">
              <span className="block text-xs font-semibold text-[var(--text-primary)]">
                امتحان المد / الفصلي
              </span>
              <div className="flex items-center gap-2" dir="ltr">
                <input
                  type="number"
                  min={0}
                  max={activeEntry.midtermMax}
                  step={0.5}
                  value={activeEntry.midtermScore}
                  onChange={(e) =>
                    updateActiveEntry({
                      midtermScore: clampNumber(Number(e.target.value), 0, activeEntry.midtermMax),
                    })
                  }
                  aria-label="درجة امتحان المد"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono text-center text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <span className="text-xs text-[var(--text-secondary)]">/</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={activeEntry.midtermMax}
                  onChange={(e) => {
                    const max = clampNumber(Number(e.target.value), 1, 100);
                    updateActiveEntry({
                      midtermMax: max,
                      midtermScore: Math.min(activeEntry.midtermScore, max),
                    });
                  }}
                  aria-label="الدرجة الكلية للمد"
                  className="w-16 h-9 px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-center text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            {/* Lab / Reports */}
            <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3 space-y-2">
              <span className="block text-xs font-semibold text-[var(--text-primary)]">
                المختبر / التقارير
              </span>
              <div className="flex items-center gap-2" dir="ltr">
                <input
                  type="number"
                  min={0}
                  max={activeEntry.labMax}
                  step={0.5}
                  value={activeEntry.labScore}
                  onChange={(e) =>
                    updateActiveEntry({
                      labScore: clampNumber(Number(e.target.value), 0, activeEntry.labMax),
                    })
                  }
                  aria-label="درجة المختبر والتقارير"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono text-center text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <span className="text-xs text-[var(--text-secondary)]">/</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={activeEntry.labMax}
                  onChange={(e) => {
                    const max = clampNumber(Number(e.target.value), 0, 100);
                    updateActiveEntry({
                      labMax: max,
                      labScore: Math.min(activeEntry.labScore, max),
                    });
                  }}
                  aria-label="الدرجة الكلية للمختبر"
                  className="w-16 h-9 px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-center text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          </div>

          {/* Credit Units Row */}
          <div className="flex items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
            <span>عدد الوحدات الدراسية للمادة (لحساب المعدل التراكمي):</span>
            <div className="flex items-center gap-1.5">
              {[2, 3, 4, 5].map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => updateActiveEntry({ units: u })}
                  className={`btn-tactile w-8 h-8 rounded-lg border font-mono text-xs font-semibold cursor-pointer ${
                    activeEntry.units === u
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Coursework Result & Smart Guidance */}
        <div className="bg-[var(--bg-surface)] border border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-xs text-[var(--text-secondary)]">السعي المحسوب حالياً</span>
              <div className="text-2xl font-bold font-mono text-[var(--text-primary)] tabular-nums mt-0.5">
                <span className="text-[var(--accent)]">{fmtScore(stats.currentCoursework)}</span>
                <span className="text-sm font-normal text-[var(--text-secondary)]">
                  {' '}
                  من {profile.courseworkWeight}
                </span>
              </div>
            </div>

            <div className="text-left tabular-nums">
              <span className="text-xs text-[var(--text-secondary)]">نسبة الإنجاز في السعي</span>
              <div className="text-xl font-bold font-mono text-[var(--accent)]">
                <AnimatedCounter value={Math.round(stats.ratio * 100)} />%
              </div>
            </div>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[var(--bg-inset)] overflow-hidden">
            <div
              className="poll-fill-bar h-full w-full rounded-full bg-[var(--accent)]"
              style={{ transform: `scaleX(${barsReady ? stats.ratio : 0})` }}
            />
          </div>

          {/* Smart Adaptive Alert or Empty State Prompt */}
          {!stats.hasAnyScore ? (
            <EmptyStateIllustration
              variant="grades"
              title="أدخل درجاتك الأولى لحساب السعي"
              description={smartGuidance.text}
            />
          ) : (
            <div
              className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs sm:text-sm leading-relaxed ${
                smartGuidance.tone === 'excellent'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]'
                  : 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--text-primary)]'
              }`}
            >
              {smartGuidance.tone === 'excellent' ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[var(--urgent)] shrink-0 mt-0.5" />
              )}
              <span>{smartGuidance.text}</span>
            </div>
          )}

          {/* Target Final Score Breakdown with Animated Bars */}
          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              كم درجة تحتاج في الامتحان النهائي (من {stats.finalWeight}) للوصول إلى:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {GRADE_TARGETS.map((item) => {
                const needed = Math.max(0, item.target - stats.currentCoursework);
                const alreadyAchieved = stats.currentCoursework >= item.target;
                const impossible = needed > stats.finalWeight;
                const barRatio = alreadyAchieved
                  ? 1
                  : impossible
                  ? 1
                  : Math.min(1, needed / stats.finalWeight);

                return (
                  <div
                    key={item.target}
                    className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {item.label} ({item.target})
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          alreadyAchieved
                            ? 'text-[var(--success)]'
                            : impossible
                            ? 'text-[var(--danger)]'
                            : 'text-[var(--accent)]'
                        }`}
                      >
                        {alreadyAchieved
                          ? 'محقق ✓'
                          : impossible
                          ? 'يتجاوز الفاينل'
                          : `${fmtScore(needed)} / ${stats.finalWeight}`}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
                      <div
                        className={`poll-fill-bar h-full w-full rounded-full ${
                          alreadyAchieved
                            ? 'bg-[var(--success)]'
                            : impossible
                            ? 'bg-[var(--danger)]'
                            : 'bg-[var(--accent)]'
                        }`}
                        style={{ transform: `scaleX(${barsReady ? barRatio : 0})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Cumulative GPA / Room Overview */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <TrendingUp className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                المؤشر التراكمي للمواد المدخلة ({cumulativeSummary.enteredCount} من {effectiveSubjects.length})
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                التقدير العام الحالي:{' '}
                <span className="font-semibold text-[var(--accent)]">{cumulativeSummary.standing}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 tabular-nums self-end sm:self-center">
            <div className="text-center">
              <div className="text-base font-bold font-mono text-[var(--text-primary)]">
                {cumulativeSummary.avgPct.toFixed(1)}%
              </div>
              <div className="text-[10px] text-[var(--text-secondary)]">معدل السعي</div>
            </div>
            <div className="h-7 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
            <div className="text-center">
              <div className="text-base font-bold font-mono text-[var(--accent)]">
                {cumulativeSummary.gpa4.toFixed(2)}
              </div>
              <div className="text-[10px] text-[var(--text-secondary)]">من 4.00 GPA</div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3.5 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={handleResetGrades}
          className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--danger-border)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>إعادة تعيين</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            إغلاق
          </button>
          <button
            type="button"
            onClick={handleExplicitSave}
            className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span>حفظ الدرجات</span>
          </button>
        </div>
      </div>
    </AnimatedModal>
  );
}
