import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  FolderOpen,
  FileText,
  ExternalLink,
  Download,
  Eye,
  ChevronDown,
  BookOpen,
  BookMarked,
  FileSpreadsheet,
  FileCheck2,
  FlaskConical,
  User,
  Clock,
  Share2,
  Check,
  CalendarRange,
} from 'lucide-react';
import {
  ContributorHonor,
  MaterialType,
  RoomInfo,
  SemesterTerm,
  StudyMaterial,
  Subject,
} from '../types/hub';
import {
  buildMaterialShareMessage,
  findContributorByName,
  formatArabicDate,
  formatRelativeTime,
  getSemesterLabel,
  MATERIAL_CATEGORY_META,
  normalizeMemberName,
  resolveSubjectSemester,
  triggerMaterialDownload,
} from '../services/dataService';
import { PreviewTarget } from './PreviewModal';
import { IllustratedBanner } from './IllustratedBanner';
import { SlidingTabs } from './SlidingTabs';
import { ContributorBadgePill } from './ContributorsHonorBoard';
import { EmptyStateIllustration } from './illustrations/VisualIllustrations';
import { observeScrollReveals } from '../motion/AnimationEngine';

interface MaterialsViewProps {
  subjects: Subject[];
  materials: StudyMaterial[];
  contributors?: ContributorHonor[];
  activeRoom: RoomInfo;
  materialsUpdatedAt?: string;
  onPreview: (target: PreviewTarget) => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

type SemesterFilter = 'all' | SemesterTerm;
type CategoryFilter = 'all' | MaterialType;

interface SubjectFolder {
  key: string;
  subjectId: string;
  name: string;
  code: string;
  instructor: string;
  description: string;
  semester: SemesterTerm;
  files: StudyMaterial[];
  latestDate: string;
}

const SEMESTER_TABS: {
  id: SemesterFilter;
  label: string;
  icon?: typeof CalendarRange;
}[] = [
  { id: 'all', label: 'الكل', icon: CalendarRange },
  { id: 'first', label: 'الكورس الأول', icon: BookOpen },
  { id: 'second', label: 'الكورس الثاني', icon: BookMarked },
];

const CATEGORY_ORDER: MaterialType[] = ['lecture', 'summary', 'lab', 'exam_bank'];

const MATERIAL_TYPE_ICONS: Record<MaterialType, typeof FileText> = {
  lecture: BookOpen,
  summary: FileSpreadsheet,
  lab: FlaskConical,
  exam_bank: FileCheck2,
};

function formatFileCountAr(count: number): string {
  if (count === 0) return 'لا توجد ملفات';
  if (count === 1) return 'ملف واحد';
  if (count === 2) return 'ملفان';
  if (count >= 3 && count <= 10) return `${count} ملفات`;
  return `${count} ملف`;
}

export function MaterialsView({
  subjects,
  materials,
  contributors = [],
  activeRoom,
  materialsUpdatedAt,
  onPreview,
  onNotify,
}: MaterialsViewProps) {
  const [semesterFilter, setSemesterFilter] = useState<SemesterFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFolderKeys, setExpandedFolderKeys] = useState<Record<string, boolean>>({});
  const [folderCategoryTab, setFolderCategoryTab] = useState<Record<string, CategoryFilter>>({});
  const [copiedMatId, setCopiedMatId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Build isolated Subject Folders grouped strictly by subject so files never mix across subjects
  const subjectFolders = useMemo<SubjectFolder[]>(() => {
    const folderMap = new Map<string, SubjectFolder>();
    const subjectById = new Map(subjects.map((s) => [s.id, s]));

    for (const subj of subjects) {
      const sem = resolveSubjectSemester(subj);
      const normKey = `${sem}::${normalizeMemberName(subj.name) || subj.id}`;
      if (!folderMap.has(normKey)) {
        folderMap.set(normKey, {
          key: normKey,
          subjectId: subj.id,
          name: subj.name,
          code: subj.code,
          instructor: subj.instructor,
          description: subj.description,
          semester: sem,
          files: [],
          latestDate: subj.updatedAt,
        });
      }
    }

    for (const mat of materials) {
      const linkedSubj = subjectById.get(mat.subjectId);
      const sem: SemesterTerm =
        mat.semester ?? (linkedSubj ? resolveSubjectSemester(linkedSubj) : 'first');
      const subjectName = mat.subjectName?.trim() || linkedSubj?.name || 'مادة دراسية';
      const normKey = `${sem}::${normalizeMemberName(subjectName) || mat.subjectId}`;

      const normalizedMat: StudyMaterial = {
        ...mat,
        semester: sem,
        subjectName,
        materialCategory: mat.materialCategory ?? mat.type,
        type: mat.materialCategory ?? mat.type,
      };

      const existing = folderMap.get(normKey);
      if (existing) {
        existing.files.push(normalizedMat);
        if (normalizedMat.uploadedAt > existing.latestDate) {
          existing.latestDate = normalizedMat.uploadedAt;
        }
      } else {
        folderMap.set(normKey, {
          key: normKey,
          subjectId: mat.subjectId,
          name: subjectName,
          code: linkedSubj?.code || 'SUBJ',
          instructor: linkedSubj?.instructor || 'هيئة التدريس',
          description: linkedSubj?.description || 'ملفات وملازم المادة الدراسية.',
          semester: sem,
          files: [normalizedMat],
          latestDate: normalizedMat.uploadedAt,
        });
      }
    }

    return Array.from(folderMap.values()).map((folder) => ({
      ...folder,
      files: [...folder.files].sort(
        (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
      ),
    }));
  }, [subjects, materials]);

  // Filter folders by Semester (Level 1) and Search Query (without ever mixing subjects)
  const visibleFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjectFolders
      .filter((folder) => {
        if (semesterFilter !== 'all' && folder.semester !== semesterFilter) {
          return false;
        }
        if (!q) return true;
        const subjectMatches =
          folder.name.toLowerCase().includes(q) ||
          folder.code.toLowerCase().includes(q) ||
          folder.instructor.toLowerCase().includes(q);
        if (subjectMatches) return true;
        return folder.files.some((m) => {
          const catMeta = MATERIAL_CATEGORY_META[m.materialCategory ?? m.type];
          return (
            m.title.toLowerCase().includes(q) ||
            (m.authorName ?? '').toLowerCase().includes(q) ||
            catMeta.shortLabel.toLowerCase().includes(q) ||
            catMeta.groupLabel.toLowerCase().includes(q)
          );
        });
      })
      .map((folder) => {
        if (!q) return folder;
        const subjectMatches =
          folder.name.toLowerCase().includes(q) ||
          folder.code.toLowerCase().includes(q) ||
          folder.instructor.toLowerCase().includes(q);
        if (subjectMatches) return folder;
        return {
          ...folder,
          files: folder.files.filter((m) => {
            const catMeta = MATERIAL_CATEGORY_META[m.materialCategory ?? m.type];
            return (
              m.title.toLowerCase().includes(q) ||
              (m.authorName ?? '').toLowerCase().includes(q) ||
              catMeta.shortLabel.toLowerCase().includes(q) ||
              catMeta.groupLabel.toLowerCase().includes(q)
            );
          }),
        };
      });
  }, [subjectFolders, semesterFilter, searchQuery]);

  const isSearching = Boolean(searchQuery.trim());

  useEffect(() => {
    if (!containerRef.current) return;
    return observeScrollReveals(containerRef.current);
  }, [semesterFilter, searchQuery, visibleFolders.length, expandedFolderKeys]);

  function toggleFolder(folderKey: string) {
    setExpandedFolderKeys((prev) => ({
      ...prev,
      [folderKey]: !prev[folderKey],
    }));
  }

  function handleOpenPreview(mat: StudyMaterial, subjectName: string) {
    onPreview({
      title: mat.title,
      subjectName,
      uploadedAt: mat.uploadedAt,
      sizeLabel: mat.sizeLabel,
      fileFormat: mat.fileFormat,
      url: mat.url,
      dataUrl: mat.dataUrl,
      previewSections: mat.previewSections,
    });
  }

  function handleDownload(mat: StudyMaterial) {
    triggerMaterialDownload(mat);
    onNotify(`جارٍ تحميل: ${mat.title}`);
  }

  async function handleCopyMaterialShare(mat: StudyMaterial, subjectName: string) {
    const text = buildMaterialShareMessage(mat, activeRoom, subjectName);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMatId(mat.id);
      onNotify('تم نسخ رسالة مشاركة الملزمة مع الرابط المباشر للغرفة.');
      window.setTimeout(() => {
        setCopiedMatId((prev) => (prev === mat.id ? null : prev));
      }, 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي.', 'error');
    }
  }

  function renderMaterialRow(mat: StudyMaterial, subjectName: string) {
    const cat = mat.materialCategory ?? mat.type;
    const MatTypeIcon = MATERIAL_TYPE_ICONS[cat] ?? FileText;
    const matchedContributor = findContributorByName(contributors, mat.authorName);

    return (
      <div
        key={mat.id}
        className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-hover)] transition-colors"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)] shrink-0 mt-0.5">
            {mat.fileFormat === 'LINK' ? (
              <ExternalLink className="w-4 h-4" />
            ) : (
              <MatTypeIcon className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <h4 className="text-[15px] font-semibold text-[var(--text-primary)] leading-[1.5]">
              {mat.title}
            </h4>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--accent)]">
                {MATERIAL_CATEGORY_META[cat].shortLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatArabicDate(mat.uploadedAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums" dir="ltr">
                {mat.fileFormat} · {mat.sizeLabel}
              </span>
              {mat.authorName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)] font-medium">
                    <User className="w-3 h-3 text-[var(--accent)] shrink-0" />
                    <span>إعداد: {mat.authorName}</span>
                  </span>
                  {matchedContributor && (
                    <ContributorBadgePill contributor={matchedContributor} compact />
                  )}
                </>
              )}
              {mat.createdByName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    رفع: {mat.createdByName} (
                    {mat.createdByRole === 'department_head' ? 'رئيس القسم' : 'ممثل الشعبة'})
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => handleCopyMaterialShare(mat, subjectName)}
            title="نسخ كرسالة جاهزة للمشاركة"
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedMatId === mat.id ? (
              <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
            ) : (
              <Share2 className="w-3.5 h-3.5 text-[var(--accent)]" />
            )}
            <span className="hidden sm:inline">مشاركة</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenPreview(mat, subjectName)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>معاينة</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownload(mat)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="space-y-6">
      {materialsUpdatedAt && (
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] px-1">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span>آخر تحديث للملازم والملفات: {formatRelativeTime(materialsUpdatedAt)}</span>
          </span>
          <span className="hidden sm:inline text-[var(--text-secondary)] tabular-nums">
            {subjectFolders.length} مادة · {materials.length} ملف متاح
          </span>
        </div>
      )}

      <IllustratedBanner
        title="مكتبة الملازم والملخصات المقسمة"
        description="تصفّح الملفات مقسّمة حسب الكورس الدراسي ثم اختر خانة أي مادة لفتح مجلدها المرتب إلى ملازم أساسية، ملخصات، عملي، وأسئلة سنوات سابقة."
        svgVariant="materials"
        icon={BookMarked}
        tips={[
          { icon: BookOpen, label: 'الملازم الأساسية' },
          { icon: FileSpreadsheet, label: 'الملخصات المركزة' },
          { icon: FlaskConical, label: 'المختبر والعملي' },
          { icon: FileCheck2, label: 'أسئلة سنوات سابقة' },
        ]}
      />

      {/* Level 1: Semester Filter Tabs + Search Input */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SlidingTabs
            items={SEMESTER_TABS}
            value={semesterFilter}
            onChange={setSemesterFilter}
            ariaLabel="تصفية حسب الكورس الدراسي"
          />

          <span className="text-xs text-[var(--text-secondary)] tabular-nums px-1">
            {visibleFolders.length} مادة دراسية معروضة
          </span>
        </div>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث باسم المادة، عنوان الملزمة، أو اسم الطالب المُعد..."
            className="w-full h-11 pr-10 pl-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--accent)] transition-colors"
          />
        </div>
      </div>

      {/* Level 2: Subject Folders Accordion List (strictly isolated per Subject) */}
      {visibleFolders.length === 0 ? (
        <EmptyStateIllustration
          variant="materials"
          title="لا توجد مواد أو ملفات مطابقة"
          description={
            isSearching || semesterFilter !== 'all'
              ? 'جرّب تغيير الكورس الدراسي أو مسح نص البحث لعرض جميع المواد.'
              : 'لم يتم إضافة مواد أو ملازم دراسية لهذه الغرفة بعد.'
          }
          action={
            (isSearching || semesterFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSemesterFilter('all');
                }}
                className="btn-tactile inline-flex items-center px-4 py-2 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold transition-colors cursor-pointer"
              >
                عرض جميع الكورسات والمواد
              </button>
            )
          }
        />
      ) : (
        <section aria-label="مجلدات المواد الدراسية" className="space-y-4">
          {visibleFolders.map((folder) => {
            const isExpanded = isSearching || Boolean(expandedFolderKeys[folder.key]);
            const activeCategory: CategoryFilter = folderCategoryTab[folder.key] ?? 'all';

            const categoryCounts: Record<MaterialType, number> = {
              lecture: 0,
              summary: 0,
              lab: 0,
              exam_bank: 0,
            };
            for (const f of folder.files) {
              const c = f.materialCategory ?? f.type;
              categoryCounts[c] = (categoryCounts[c] ?? 0) + 1;
            }

            const filesForSelectedCategory =
              activeCategory === 'all'
                ? folder.files
                : folder.files.filter((f) => (f.materialCategory ?? f.type) === activeCategory);

            return (
              <article
                key={folder.key}
                data-reveal=""
                className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl overflow-hidden transition-colors"
              >
                {/* Subject Folder Header (Accordion Trigger) */}
                <button
                  type="button"
                  onClick={() => toggleFolder(folder.key)}
                  aria-expanded={isExpanded}
                  className="w-full text-right p-4 sm:p-5 flex items-start sm:items-center justify-between gap-4 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                        isExpanded
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                          : 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                      }`}
                    >
                      <FolderOpen className="w-5 h-5" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="font-semibold text-[var(--accent)]">
                          {getSemesterLabel(folder.semester)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]" dir="ltr">
                          {folder.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3 shrink-0" />
                          <span>{folder.instructor}</span>
                        </span>
                      </div>

                      <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] leading-snug">
                        {folder.name}
                      </h3>

                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] line-clamp-1">
                        {folder.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 self-center">
                    <span className="px-3 py-1.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                      {formatFileCountAr(folder.files.length)}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-[var(--text-secondary)] transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-[var(--accent)]' : ''
                      }`}
                    />
                  </div>
                </button>

                {/* Expanded Subject Folder Content: 4 Categorized Sub-Tabs / Grouped Sections */}
                {isExpanded && (
                  <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-inset)]/45">
                    {/* Sub-tabs inside this Subject Folder */}
                    <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] flex items-center gap-2 overflow-x-auto">
                      <button
                        type="button"
                        onClick={() =>
                          setFolderCategoryTab((prev) => ({ ...prev, [folder.key]: 'all' }))
                        }
                        className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer tabular-nums ${
                          activeCategory === 'all'
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        الكل ({folder.files.length})
                      </button>

                      {CATEGORY_ORDER.map((cat) => {
                        const meta = MATERIAL_CATEGORY_META[cat];
                        const Icon = MATERIAL_TYPE_ICONS[cat];
                        const count = categoryCounts[cat];
                        const active = activeCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() =>
                              setFolderCategoryTab((prev) => ({ ...prev, [folder.key]: cat }))
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer tabular-nums ${
                              active
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {meta.groupLabel} ({count})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {folder.files.length === 0 ? (
                      <div className="p-5 text-center text-xs sm:text-sm text-[var(--text-secondary)]">
                        لم يتم رفع ملفات أو ملازم لهذه المادة بعد.
                      </div>
                    ) : activeCategory === 'all' ? (
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {CATEGORY_ORDER.map((cat) => {
                          const groupFiles = folder.files.filter(
                            (f) => (f.materialCategory ?? f.type) === cat
                          );
                          if (groupFiles.length === 0) return null;
                          const Icon = MATERIAL_TYPE_ICONS[cat];
                          return (
                            <div key={cat} className="bg-[var(--bg-surface)]">
                              <div className="px-4 sm:px-5 py-2.5 bg-[var(--bg-inset)]/70 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                                  <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                  <span>{MATERIAL_CATEGORY_META[cat].groupLabel}</span>
                                </span>
                                <span className="text-[var(--text-secondary)] tabular-nums">
                                  {formatFileCountAr(groupFiles.length)}
                                </span>
                              </div>
                              <div className="divide-y divide-[var(--border-subtle)]">
                                {groupFiles.map((mat) => renderMaterialRow(mat, folder.name))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : filesForSelectedCategory.length === 0 ? (
                      <div className="p-5 text-center text-xs sm:text-sm text-[var(--text-secondary)]">
                        لا توجد ملفات ضمن قسم «{MATERIAL_CATEGORY_META[activeCategory].groupLabel}» لهذه المادة حالياً.
                      </div>
                    ) : (
                      <div className="bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
                        {filesForSelectedCategory.map((mat) => renderMaterialRow(mat, folder.name))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
