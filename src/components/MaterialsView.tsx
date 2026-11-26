import { useEffect, useRef, useState } from 'react';
import {
  Search,
  FolderOpen,
  FileText,
  ExternalLink,
  Download,
  Eye,
  ArrowRight,
  ChevronLeft,
  BookOpen,
  BookMarked,
  FileSpreadsheet,
  FileCheck2,
  FlaskConical,
  User,
  Clock,
  Share2,
  Check,
} from 'lucide-react';
import { ContributorHonor, MaterialType, RoomInfo, StudyMaterial, Subject } from '../types/hub';
import {
  buildMaterialShareMessage,
  findContributorByName,
  formatArabicDate,
  formatRelativeTime,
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

const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = {
  lecture: 'ملزمة محاضرة',
  summary: 'ملخص',
  exam_bank: 'بنك أسئلة',
  lab: 'مختبر / واجب',
};

const MATERIAL_TYPE_ICONS: Record<MaterialType, typeof FileText> = {
  lecture: BookOpen,
  summary: FileSpreadsheet,
  exam_bank: FileCheck2,
  lab: FlaskConical,
};

const TYPE_FILTERS: {
  id: 'all' | MaterialType;
  label: string;
  icon?: typeof FileText;
}[] = [
  { id: 'all', label: 'الكل' },
  { id: 'lecture', label: 'ملازم المحاضرات', icon: BookOpen },
  { id: 'summary', label: 'ملخصات', icon: FileSpreadsheet },
  { id: 'exam_bank', label: 'بنك أسئلة', icon: FileCheck2 },
  { id: 'lab', label: 'مختبرات', icon: FlaskConical },
];

export function MaterialsView({
  subjects,
  materials,
  contributors = [],
  activeRoom,
  materialsUpdatedAt,
  onPreview,
  onNotify,
}: MaterialsViewProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MaterialType>('all');
  const [copiedMatId, setCopiedMatId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const selectedSubject = selectedSubjectId ? subjectMap.get(selectedSubjectId) ?? null : null;

  const isGlobalSearchActive = Boolean(searchQuery.trim() || typeFilter !== 'all');

  const filteredMaterials = materials
    .filter((mat) => {
      if (selectedSubject && mat.subjectId !== selectedSubject.id) return false;
      if (typeFilter !== 'all' && mat.type !== typeFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      const subjName = subjectMap.get(mat.subjectId)?.name ?? '';
      return (
        mat.title.toLowerCase().includes(q) ||
        subjName.toLowerCase().includes(q) ||
        MATERIAL_TYPE_LABELS[mat.type].toLowerCase().includes(q)
      );
    })
    .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

  useEffect(() => {
    if (!containerRef.current) return;
    return observeScrollReveals(containerRef.current);
  }, [selectedSubjectId, typeFilter, searchQuery, filteredMaterials.length, subjects.length]);

  function handleOpenPreview(mat: StudyMaterial) {
    const subjName = subjectMap.get(mat.subjectId)?.name;
    onPreview({
      title: mat.title,
      subjectName: subjName,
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

  async function handleCopyMaterialShare(mat: StudyMaterial) {
    const subjName = subjectMap.get(mat.subjectId)?.name;
    const text = buildMaterialShareMessage(mat, activeRoom, subjName);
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

  return (
    <div ref={containerRef} className="space-y-6">
      {materialsUpdatedAt && (
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] px-1">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span>آخر تحديث للملازم والملفات: {formatRelativeTime(materialsUpdatedAt)}</span>
          </span>
          <span className="hidden sm:inline text-[var(--text-secondary)] tabular-nums">
            {materials.length} ملف متاح في الغرفة
          </span>
        </div>
      )}

      {/* Top Search & Filter Bar */}
      <div className="flex flex-col gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              selectedSubject
                ? `ابحث داخل ملازم ${selectedSubject.name}...`
                : 'ابحث عن ملزمة، ملخص، أو اسم مادة...'
            }
            className="w-full h-11 pr-10 pl-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--accent)] transition-colors"
          />
        </div>

        <SlidingTabs
          items={TYPE_FILTERS}
          value={typeFilter}
          onChange={setTypeFilter}
          ariaLabel="تصفية الملفات حسب النوع"
        />
      </div>

      {/* Subject Detail Header Breadcrumb */}
      {selectedSubject && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setSelectedSubjectId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer mb-1"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>جميع المواد الدراسية</span>
            </button>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]" dir="ltr">
                {selectedSubject.code}
              </span>
              <span aria-hidden="true">·</span>
              <span>{selectedSubject.instructor}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedSubject.term}</span>
            </div>
            <h2 className="text-lg md:text-xl font-bold text-[var(--text-primary)]">
              {selectedSubject.name}
            </h2>
            <p className="text-[15px] text-[var(--text-secondary)] leading-[1.75]">
              {selectedSubject.description}
            </p>
          </div>
          <div className="text-xs text-[var(--text-secondary)] shrink-0 tabular-nums">
            {filteredMaterials.length} ملف متاح
          </div>
        </div>
      )}

      {/* Subjects Grid (2-column comfortable reading grid inside 720px column) */}
      {!selectedSubject && !isGlobalSearchActive && (
        <section aria-label="المواد الدراسية" className="space-y-5">
          <IllustratedBanner
            title="مكتبة الملازم والمحاضرات"
            description="اختر أي مادة دراسية لاستعراض محاضراتها وملخصاتها مرتبة حسب الأحدث، أو استخدم شريط البحث للوصول السريع لأي ملف PDF."
            svgVariant="materials"
            icon={BookMarked}
            tips={[
              { icon: BookOpen, label: 'ملازم المحاضرات المعتمدة' },
              { icon: FileCheck2, label: 'بنوك الأسئلة والملخصات' },
              { icon: FlaskConical, label: 'أوراق المختبرات والواجبات' },
            ]}
          />

          {subjects.length === 0 ? (
            <EmptyStateIllustration
              variant="materials"
              title="لا توجد مواد دراسية مضافة بعد"
              description="يمكن لممثل الدفعة أو مساعده إضافة المواد الدراسية ورفع أولى الملازم من تبويب إدارة الممثل."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {subjects.map((subject) => {
                const subjectFiles = materials.filter((m) => m.subjectId === subject.id);
                const latestDate = subjectFiles.length
                  ? subjectFiles
                      .map((m) => m.uploadedAt)
                      .sort()
                      .reverse()[0]
                  : subject.updatedAt;

                return (
                  <button
                    key={subject.id}
                    type="button"
                    data-reveal=""
                    onClick={() => setSelectedSubjectId(subject.id)}
                    className="card-interactive group text-right bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]" dir="ltr">
                          <BookMarked className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          {subject.code}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3 text-[var(--text-secondary)] shrink-0" />
                          {subject.instructor}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors leading-snug">
                        {subject.name}
                      </h3>
                      <p className="text-sm text-[var(--text-secondary)] leading-[1.7] line-clamp-2">
                        {subject.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)] font-medium tabular-nums">
                        <FolderOpen className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <span>{subjectFiles.length} ملفات</span>
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <span>آخر تحديث {formatArabicDate(latestDate)}</span>
                        <ChevronLeft className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--accent)] transition-colors" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Files List (shown inside a subject OR when search/filter is active) */}
      {(selectedSubject || isGlobalSearchActive) && (
        <section aria-label="قائمة الملازم والملفات" className="space-y-3">
          {!selectedSubject && (
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] px-1">
              <span>نتائج البحث والتصفية ({filteredMaterials.length} ملف)</span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('all');
                }}
                className="text-[var(--accent)] font-semibold hover:opacity-80 cursor-pointer"
              >
                عرض جميع المواد
              </button>
            </div>
          )}

          {filteredMaterials.length === 0 ? (
            <EmptyStateIllustration
              variant="materials"
              title="لا توجد ملازم أو ملفات مطابقة"
              description="لم يتم العثور على ملفات ضمن هذا التصنيف أو عبارة البحث الحالية."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('all');
                  }}
                  className="btn-tactile inline-flex items-center px-4 py-2 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold transition-colors cursor-pointer"
                >
                  إعادة ضبط البحث
                </button>
              }
            />
          ) : (
            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
              {filteredMaterials.map((mat) => {
                const subj = subjectMap.get(mat.subjectId);
                const MatTypeIcon = MATERIAL_TYPE_ICONS[mat.type];
                const matchedContributor = findContributorByName(contributors, mat.authorName);
                return (
                  <div
                    key={mat.id}
                    data-reveal=""
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)] shrink-0 mt-0.5">
                        {mat.fileFormat === 'LINK' ? (
                          <ExternalLink className="w-4 h-4" />
                        ) : (
                          <MatTypeIcon className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <h4 className="text-[15.5px] font-semibold text-[var(--text-primary)] leading-[1.5]">
                          {mat.title}
                        </h4>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                          {subj && !selectedSubject && (
                            <>
                              <span className="text-[var(--text-primary)] font-medium">{subj.name}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>{MATERIAL_TYPE_LABELS[mat.type]}</span>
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
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleCopyMaterialShare(mat)}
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
                        onClick={() => handleOpenPreview(mat)}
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
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
