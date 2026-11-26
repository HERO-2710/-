import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Info,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { AnimatedModal } from './AnimatedModal';
import { BrandLogo } from './BrandLogo';

export const DEVELOPER_INFO = {
  creditLine: 'تصميم وتطوير: ابراهيم يونس باسل يونس © 2026',
  name: 'ابراهيم يونس باسل يونس',
  email: 'ibrahimyounis2710@gmail.com',
  instagramHandle: '@4i_jz',
  instagramUrl: 'https://instagram.com/4i_jz',
  phoneDisplay: '07715004009',
  phoneTel: 'tel:+9647715004009',
  whatsappUrl: 'https://wa.me/9647715004009',
};

function EmailSvg({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="3"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="1.75"
      />
      <path
        d="M4.5 7.2 12 13l7.5-5.8"
        stroke="var(--accent)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function InstagramSvg({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="3.5"
        y="3.5"
        width="17"
        height="17"
        rx="5"
        fill="var(--urgent-soft)"
        stroke="var(--urgent)"
        strokeWidth="1.75"
      />
      <circle
        cx="12"
        cy="12"
        r="3.8"
        stroke="var(--urgent)"
        strokeWidth="1.75"
      />
      <circle cx="17.2" cy="6.8" r="1.1" fill="var(--urgent)" />
    </svg>
  );
}

function PhoneWhatsAppSvg({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.6 4.5h3l1.3 3.7-1.9 1.6a12.5 12.5 0 0 0 5.2 5.2l1.6-1.9 3.7 1.3v3a2 2 0 0 1-2.2 2A14.8 14.8 0 0 1 4.6 6.7a2 2 0 0 1 2-2.2Z"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DeveloperCraftIllustration({ className = 'w-32 h-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 132" fill="none" className={className} aria-hidden="true">
      <rect
        x="14"
        y="12"
        width="172"
        height="108"
        rx="18"
        fill="var(--bg-surface)"
        stroke="var(--border-subtle)"
        strokeWidth="1.5"
      />
      <circle cx="52" cy="40" r="20" fill="var(--accent-soft)" />
      <circle cx="152" cy="94" r="18" fill="var(--urgent-soft)" />

      {/* Laptop / Studio Screen */}
      <g className="svg-float">
        <rect
          x="44"
          y="28"
          width="112"
          height="68"
          rx="10"
          fill="var(--bg-inset)"
          stroke="var(--accent)"
          strokeWidth="1.8"
        />
        <rect
          x="52"
          y="36"
          width="96"
          height="50"
          rx="6"
          fill="var(--bg-surface)"
          stroke="var(--border-subtle)"
          strokeWidth="1.2"
        />
        {/* Code brackets & UI lines */}
        <path
          d="M72 54l-8 7 8 7M96 54l8 7-8 7M87 52l-6 18"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="112" y="52" width="26" height="4.5" rx="2.25" fill="var(--urgent)" />
        <rect x="112" y="61" width="20" height="3.5" rx="1.75" fill="var(--text-primary)" fillOpacity="0.65" />
        <rect x="112" y="69" width="24" height="3.5" rx="1.75" fill="var(--accent)" fillOpacity="0.6" />
        {/* Laptop base */}
        <rect x="34" y="96" width="132" height="8" rx="4" fill="var(--accent)" />
      </g>

      {/* Graduation accent badge */}
      <g className="svg-breathe">
        <circle
          cx="154"
          cy="34"
          r="13"
          fill="var(--bg-surface)"
          stroke="var(--urgent)"
          strokeWidth="1.6"
        />
        <path
          d="M146 34l8-4 8 4-8 4-8-4Z"
          fill="var(--urgent-soft)"
          stroke="var(--urgent)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M150 36.5v3.2c0 1.2 8 1.2 8 0v-3.2"
          stroke="var(--urgent)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

interface DeveloperFooterProps {
  onOpenAbout: () => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
  hasBottomNav?: boolean;
  maxWidthClass?: string;
}

export function DeveloperFooter({
  onOpenAbout,
  onNotify,
  hasBottomNav = true,
  maxWidthClass = 'max-w-[752px]',
}: DeveloperFooterProps) {
  const [copiedField, setCopiedField] = useState<'email' | 'phone' | null>(null);

  async function handleCopy(value: string, field: 'email' | 'phone', message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      onNotify(message);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي؛ يمكنك التحديد والنسخ يدوياً.', 'error');
    }
  }

  return (
    <footer
      className={`border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] transition-colors duration-250 ${
        hasBottomNav ? 'pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8' : 'pb-8'
      }`}
    >
      <div className={`${maxWidthClass} mx-auto px-4 sm:px-6 pt-6`}>
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 sm:p-5 space-y-4">
          {/* Top Brand + About Modal Trigger */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
            <div className="flex items-start gap-3">
              <BrandLogo size="md" framed />
              <div className="space-y-1">
                <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  {DEVELOPER_INFO.creditLine}
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  للدعم الفني أو طلب إضافة جامعات وأقسام وشعب جديدة، تواصل مباشرة مع المطور:
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenAbout}
              className="btn-tactile inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>حول المنصة / المطور</span>
            </button>
          </div>

          {/* Direct Contact Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Email */}
            <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] transition-colors p-2.5 flex items-center justify-between gap-2 min-w-0">
              <a
                href={`mailto:${DEVELOPER_INFO.email}`}
                className="flex items-center gap-2 min-w-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg"
                title="إرسال بريد إلكتروني"
              >
                <span className="w-8 h-8 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <EmailSvg className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10px] text-[var(--text-secondary)]">البريد الإلكتروني</span>
                  <span
                    className="block text-xs font-mono font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] truncate transition-colors"
                    dir="ltr"
                  >
                    {DEVELOPER_INFO.email}
                  </span>
                </span>
              </a>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    DEVELOPER_INFO.email,
                    'email',
                    `تم نسخ البريد الإلكتروني: ${DEVELOPER_INFO.email}`
                  )
                }
                aria-label="نسخ البريد الإلكتروني"
                title="نسخ البريد الإلكتروني"
                className="btn-tactile min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-secondary)] hover:text-[var(--accent)] shrink-0 cursor-pointer"
              >
                {copiedField === 'email' ? (
                  <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Instagram */}
            <a
              href={DEVELOPER_INFO.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-tactile group rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--urgent-border)] transition-colors p-2.5 flex items-center justify-between gap-2 min-w-0"
              title="فتح حساب إنستغرام"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <InstagramSvg className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10px] text-[var(--text-secondary)]">إنستغرام</span>
                  <span
                    className="block text-xs font-mono font-semibold text-[var(--text-primary)] group-hover:text-[var(--urgent)] truncate transition-colors"
                    dir="ltr"
                  >
                    {DEVELOPER_INFO.instagramHandle}
                  </span>
                </span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--urgent)] shrink-0 transition-colors" />
            </a>

            {/* Phone & WhatsApp */}
            <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] transition-colors p-2.5 flex items-center justify-between gap-1.5 min-w-0">
              <a
                href={DEVELOPER_INFO.phoneTel}
                className="flex items-center gap-2 min-w-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg"
                title="اتصال هاتفي مباشر"
              >
                <span className="w-8 h-8 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <PhoneWhatsAppSvg className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10px] text-[var(--text-secondary)]">هاتف / واتساب</span>
                  <span
                    className="block text-xs font-mono font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] tabular-nums truncate transition-colors"
                    dir="ltr"
                  >
                    {DEVELOPER_INFO.phoneDisplay}
                  </span>
                </span>
              </a>
              <div className="flex items-center gap-1 shrink-0">
                <a
                  href={DEVELOPER_INFO.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="مراسلة عبر واتساب"
                  title="مراسلة عبر واتساب"
                  className="btn-tactile min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--accent)] cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      DEVELOPER_INFO.phoneDisplay,
                      'phone',
                      `تم نسخ رقم الهاتف: ${DEVELOPER_INFO.phoneDisplay}`
                    )
                  }
                  aria-label="نسخ رقم الهاتف"
                  title="نسخ رقم الهاتف"
                  className="btn-tactile min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                >
                  {copiedField === 'phone' ? (
                    <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Quiet Platform Tagline */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-1.5 text-[11px] text-[var(--text-secondary)] pt-1">
            <span>منصة الدفعة — بوابة التبليغات والملازم الجامعية المعزولة</span>
            <span>نظام تصميم 70-20-10 · قراءة مريحة للطلبة</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

interface AboutDeveloperModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

export function AboutDeveloperModal({
  isOpen,
  onClose,
  onNotify,
}: AboutDeveloperModalProps) {
  const [copiedField, setCopiedField] = useState<'email' | 'phone' | null>(null);

  async function handleCopy(value: string, field: 'email' | 'phone', message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      onNotify(message);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي؛ يمكنك التحديد والنسخ يدوياً.', 'error');
    }
  }

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="about-developer-title"
      maxWidthClass="max-w-lg"
      panelClassName="max-h-[90vh] flex flex-col bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden shadow-[var(--modal-shadow)]"
    >
      {/* Modal Header */}
      <div className="px-5 py-4 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] flex items-start justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo size="md" framed />
          <div className="min-w-0">
            <h2
              id="about-developer-title"
              className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate"
            >
              حول المنصة والمطور
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              منصة الدفعة · نظام الغرف المعزولة
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة معلومات المطور"
          className="btn-tactile min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* Developer Intro Card */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4">
          <DeveloperCraftIllustration className="w-36 h-24 shrink-0" />
          <div className="space-y-1.5 text-center sm:text-right">
            <p className="text-xs font-semibold text-[var(--accent)]">
              منصة الدفعة الجامعية
            </p>
            <h3 className="text-base font-bold text-[var(--text-primary)] leading-snug">
              {DEVELOPER_INFO.name}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              صُممت المنصة لتنظيم التبليغات العاجلة، الملازم الدراسية، الجداول وحاسبة السعي داخل غرف معزولة لكل جامعة وقسم وشعبة.
            </p>
          </div>
        </div>

        {/* Contact Channels */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl p-4 space-y-3">
          <div className="space-y-0.5">
            <h4 className="text-sm font-bold text-[var(--text-primary)]">
              وسائل التواصل المباشرة
            </h4>
            <p className="text-xs text-[var(--text-secondary)]">
              يمكن للطلبة وممثلي الشعب التواصل لطلب الدعم الفني أو إضافة جامعات وأقسام جديدة.
            </p>
          </div>

          <div className="space-y-2.5">
            {/* Email */}
            <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] transition-colors p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                  <EmailSvg className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    البريد الإلكتروني
                  </span>
                  <a
                    href={`mailto:${DEVELOPER_INFO.email}`}
                    className="block text-xs sm:text-sm font-mono font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] truncate transition-colors"
                    dir="ltr"
                  >
                    {DEVELOPER_INFO.email}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={`mailto:${DEVELOPER_INFO.email}`}
                  className="btn-tactile inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] cursor-pointer"
                >
                  <span>مراسلة</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      DEVELOPER_INFO.email,
                      'email',
                      `تم نسخ البريد الإلكتروني: ${DEVELOPER_INFO.email}`
                    )
                  }
                  className="btn-tactile inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedField === 'email' ? (
                    <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[var(--accent)]" />
                  )}
                  <span>{copiedField === 'email' ? 'نُسخ' : 'نسخ'}</span>
                </button>
              </div>
            </div>

            {/* Instagram */}
            <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--urgent-border)] transition-colors p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                  <InstagramSvg className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] text-[var(--text-secondary)]">إنستغرام</span>
                  <span
                    className="block text-xs sm:text-sm font-mono font-semibold text-[var(--text-primary)]"
                    dir="ltr"
                  >
                    {DEVELOPER_INFO.instagramHandle}
                  </span>
                </div>
              </div>

              <a
                href={DEVELOPER_INFO.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-lg bg-[var(--urgent-soft)] border border-[var(--urgent-border)] text-xs font-semibold text-[var(--urgent)] cursor-pointer shrink-0"
              >
                <span>زيارة الحساب</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>

            {/* Phone / WhatsApp */}
            <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] transition-colors p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                  <PhoneWhatsAppSvg className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    رقم الهاتف / واتساب
                  </span>
                  <span
                    className="block text-xs sm:text-sm font-mono font-semibold text-[var(--text-primary)] tabular-nums"
                    dir="ltr"
                  >
                    {DEVELOPER_INFO.phoneDisplay}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <a
                  href={DEVELOPER_INFO.phoneTel}
                  className="btn-tactile inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>اتصال</span>
                </a>
                <a
                  href={DEVELOPER_INFO.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-tactile inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>واتساب</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      DEVELOPER_INFO.phoneDisplay,
                      'phone',
                      `تم نسخ رقم الهاتف: ${DEVELOPER_INFO.phoneDisplay}`
                    )
                  }
                  className="btn-tactile inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedField === 'phone' ? (
                    <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[var(--accent)]" />
                  )}
                  <span>{copiedField === 'phone' ? 'نُسخ' : 'نسخ'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Credits Strip inside Modal */}
      <div className="px-5 py-3.5 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {DEVELOPER_INFO.creditLine}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="btn-tactile px-4 py-2 min-h-[38px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--accent-fg)] cursor-pointer shrink-0"
        >
          إغلاق
        </button>
      </div>
    </AnimatedModal>
  );
}
