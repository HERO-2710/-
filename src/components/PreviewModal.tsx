import { useRef } from 'react';
import { X, Download, ExternalLink, FileText } from 'lucide-react';
import { formatArabicDate, triggerMaterialDownload } from '../services/dataService';
import { AnimatedModal } from './AnimatedModal';

export interface PreviewTarget {
  title: string;
  subjectName?: string;
  uploadedAt?: string;
  sizeLabel?: string;
  fileFormat?: 'PDF' | 'LINK';
  url?: string;
  dataUrl?: string;
  previewSections?: string[];
}

interface PreviewModalProps {
  item: PreviewTarget | null;
  onClose: () => void;
  onDownloadSuccess?: () => void;
}

export function PreviewModal({ item, onClose, onDownloadSuccess }: PreviewModalProps) {
  const lastItemRef = useRef<PreviewTarget | null>(item);
  if (item) lastItemRef.current = item;
  const activeItem = item ?? lastItemRef.current;

  if (!activeItem) return null;

  const hasEmbeddedPdf = Boolean(
    activeItem.dataUrl && activeItem.dataUrl.startsWith('data:application/pdf')
  );
  const hasExternalUrl = Boolean(activeItem.url && !activeItem.url.startsWith('#'));

  function handleDownload() {
    if (!activeItem) return;
    triggerMaterialDownload({
      title: activeItem.title,
      url: activeItem.url,
      dataUrl: activeItem.dataUrl,
      previewSections: activeItem.previewSections,
      uploadedAt: activeItem.uploadedAt ?? '',
      sizeLabel: activeItem.sizeLabel ?? '',
    });
    onDownloadSuccess?.();
  }

  return (
    <AnimatedModal
      isOpen={Boolean(item)}
      onClose={onClose}
      ariaLabelledBy="preview-modal-title"
      maxWidthClass="max-w-[752px]"
      panelClassName="max-h-[88vh] flex flex-col bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden shadow-[var(--modal-shadow)]"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mb-1">
            {activeItem.subjectName && <span>{activeItem.subjectName}</span>}
            {activeItem.subjectName && activeItem.uploadedAt && <span aria-hidden="true">·</span>}
            {activeItem.uploadedAt && (
              <span className="tabular-nums">{formatArabicDate(activeItem.uploadedAt)}</span>
            )}
            {activeItem.sizeLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums" dir="ltr">
                  {activeItem.sizeLabel}
                </span>
              </>
            )}
          </div>
          <h2 id="preview-modal-title" className="text-base md:text-lg font-bold text-[var(--text-primary)] leading-snug">
            {activeItem.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق المعاينة"
          className="btn-tactile min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 bg-[var(--bg-canvas)]">
        {hasEmbeddedPdf ? (
          <iframe
            src={activeItem.dataUrl}
            title={activeItem.title}
            className="w-full h-[60vh] rounded-xl border border-[var(--border-subtle)] bg-white"
          />
        ) : hasExternalUrl ? (
          <div className="py-10 px-6 text-center max-w-md mx-auto space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] mx-auto">
              <ExternalLink className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">مورد خارجي مرتبط</h3>
            <p className="text-sm text-[var(--text-secondary)] leading-[1.75]">
              هذا الملف مستضاف على رابط خارجي. يمكنك فتحه مباشرة في تبويب جديد أو حفظ نسخة.
            </p>
            <a
              href={activeItem.url}
              target="_blank"
              rel="noopener noreferrer"
              data-ripple="true"
              className="btn-tactile inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold"
            >
              <ExternalLink className="w-4 h-4" />
              <span>فتح الرابط الخارجي</span>
            </a>
          </div>
        ) : (
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-[var(--border-subtle)]">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">ملخص محاور الملف</p>
                <p className="text-xs text-[var(--text-secondary)]">معاينة سريعة لمحتويات الملزمة قبل التحميل</p>
              </div>
            </div>

            {activeItem.previewSections && activeItem.previewSections.length > 0 ? (
              <ul className="space-y-3 text-[15px] text-[var(--text-primary)] leading-[1.8]">
                {activeItem.previewSections.map((sec, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 p-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)]"
                  >
                    <span className="font-mono text-xs font-semibold text-[var(--accent)] tabular-nums mt-1 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{sec}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15px] text-[var(--text-secondary)] leading-[1.8]">
                هذا المستند جاهز للتحميل بصيغة رقمية واضحة ومرتبط بمنهاج الدفعة المعتمد.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="btn-tactile px-4 py-2 min-h-[42px] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          إغلاق
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="btn-tactile inline-flex items-center gap-2 px-5 py-2 min-h-[42px] text-sm font-semibold text-[var(--accent-fg)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-xl cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>تحميل الملف</span>
        </button>
      </div>
    </AnimatedModal>
  );
}
