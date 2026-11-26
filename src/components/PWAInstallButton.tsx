import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AnimatedModal } from './AnimatedModal';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span>تثبيت على iOS</span>
        </button>

        <AnimatedModal
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          ariaLabelledBy="ios-install-title"
          maxWidthClass="max-w-sm"
          panelClassName="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-[var(--modal-shadow)] space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 id="ios-install-title" className="text-base font-bold text-[var(--text-primary)]">
              تثبيت منصة الدفعة على الآيفون
            </h3>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              aria-label="إغلاق"
              className="btn-tactile min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <ol className="text-xs sm:text-sm text-[var(--text-secondary)] space-y-2 leading-relaxed list-decimal list-inside">
            <li>اضغط على زر «مشاركة» (Share) في شريط سفاري.</li>
            <li>اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).</li>
            <li>اضغط «إضافة» لتشغيل المنصة كتطبيق مستقل يعمل دون إنترنت.</li>
          </ol>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            className="btn-tactile w-full py-2.5 min-h-[42px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
          >
            فهمت
          </button>
        </AnimatedModal>
      </>
    );
  }

  return null;
}
