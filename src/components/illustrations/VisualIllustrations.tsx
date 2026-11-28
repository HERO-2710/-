import { Announcement } from '../../types/hub';

export type VisualBannerType =
  | 'announcements'
  | 'materials'
  | 'schedule'
  | 'calculator'
  | 'honors'
  | 'campus'
  | 'rep';

export type AnnouncementContextType = 'exam' | 'schedule_update' | 'assignment' | 'general';

export interface AnnouncementContextMeta {
  type: AnnouncementContextType;
  label: string;
  tone: 'urgent' | 'accent' | 'neutral';
}

/**
 * Classifies an announcement automatically into a contextual visual type & Arabic badge label.
 */
export function classifyAnnouncementVisual(
  ann: Pick<Announcement, 'category' | 'title' | 'body'>
): AnnouncementContextMeta {
  const haystack = `${ann.title} ${ann.body}`.toLowerCase();

  // 1. Assignment / report / deadline keywords
  if (
    /واجب|تقرير|تسليم|هوموورك|مشروع|بحث|تاسك|homework|assignment|report/i.test(haystack)
  ) {
    return {
      type: 'assignment',
      label: 'واجب دراسي',
      tone: 'accent',
    };
  }

  // 2. Exam / quiz / midterm / final keywords or exam category
  if (
    ann.category === 'exam' ||
    /امتحان|اختبار|كويز|quiz|midterm|final|المد|الفاينل|نهائي|تقييم/i.test(haystack)
  ) {
    return {
      type: 'exam',
      label: 'امتحان',
      tone: 'urgent',
    };
  }

  // 3. Schedule / hall / lecture time change keywords or lecture category
  if (
    ann.category === 'lecture' ||
    /قاعة|مختبر|محاضرة|تغيير|تأجيل|نقل|موعد|جدول|وقت|ساعة|hall|lab/i.test(haystack)
  ) {
    return {
      type: 'schedule_update',
      label: 'تحديث جدول',
      tone: 'accent',
    };
  }

  // 3.5 Official Department Head directive
  if (ann.category === 'official') {
    return {
      type: 'general',
      label: 'توجيه رسمي',
      tone: 'accent',
    };
  }

  // 4. General announcement fallback
  return {
    type: 'general',
    label: 'تبليغ عام',
    tone: ann.category === 'urgent' ? 'urgent' : 'neutral',
  };
}

/**
 * Mini contextual Inline SVG inside announcement cards & headers.
 */
export function ContextualAnnouncementSvg({
  type,
  className = 'w-4 h-4',
}: {
  type: AnnouncementContextType;
  className?: string;
}) {
  if (type === 'exam') {
    // Exam paper + pencil
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <rect
          x="4"
          y="3"
          width="12"
          height="17"
          rx="2.5"
          fill="var(--urgent-soft)"
          stroke="var(--urgent)"
          strokeWidth="1.75"
        />
        <path
          d="M7.5 8h5M7.5 11.5h5M7.5 15h3"
          stroke="var(--urgent)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M15.5 19.5l4.2-4.2a1.4 1.4 0 0 0-2-2l-4.2 4.2-.6 2.6 2.6-.6Z"
          fill="var(--bg-surface)"
          stroke="var(--accent)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (type === 'schedule_update') {
    // Location pin + clock
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M9.5 20.5s5.5-4.6 5.5-9.2a5.5 5.5 0 1 0-11 0c0 4.6 5.5 9.2 5.5 9.2Z"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <circle cx="9.5" cy="11.2" r="1.8" fill="var(--accent)" />
        <circle
          cx="17.5"
          cy="16.5"
          r="4.5"
          fill="var(--bg-surface)"
          stroke="var(--urgent)"
          strokeWidth="1.6"
        />
        <path
          d="M17.5 14.5v2.2l1.4 1"
          stroke="var(--urgent)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (type === 'assignment') {
    // Document + submission clock
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M6 3.5h7.5L17 7v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13.5a2 2 0 0 1 2-2Z"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M8 10h6M8 13.5h4"
          stroke="var(--accent)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle
          cx="17.5"
          cy="17"
          r="4.2"
          fill="var(--bg-surface)"
          stroke="var(--urgent)"
          strokeWidth="1.6"
        />
        <path
          d="M17.5 15.2v2l1.2.8"
          stroke="var(--urgent)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // General announcement: sleek megaphone
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18.5 5.2L9.5 9H5.8A2.3 2.3 0 0 0 3.5 11.3v1.4A2.3 2.3 0 0 0 5.8 15H9.5l9 3.8V5.2Z"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M7.2 15.2l1.1 4.1a1.1 1.1 0 0 0 1.1.8h1a1 1 0 0 0 1-1.3l-.9-3.2"
        stroke="var(--accent)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21 9.5a4 4 0 0 1 0 5"
        stroke="var(--urgent)"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Hero & Section SVG Illustrations (unified clean flat vector style, theme CSS variable reactive).
 */
export function SectionHeroIllustration({
  variant,
  className = 'w-full h-full max-w-[260px] max-h-[175px]',
}: {
  variant: VisualBannerType;
  className?: string;
}) {
  switch (variant) {
    case 'announcements':
      // Student reading urgent notice on phone beside organized announcement board
      return (
        <svg viewBox="0 0 260 176" fill="none" className={className} aria-hidden="true">
          {/* Soft ambient backdrop */}
          <rect x="24" y="18" width="212" height="140" rx="22" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
          <circle cx="62" cy="46" r="24" fill="var(--accent-soft)" />
          <circle cx="204" cy="128" r="22" fill="var(--urgent-soft)" />

          {/* Organized Notice Board (left/back) */}
          <g className="svg-float-delayed">
            <rect x="38" y="34" width="110" height="96" rx="12" fill="var(--bg-inset)" stroke="var(--border-subtle)" strokeWidth="1.6" />
            {/* Board header bar */}
            <rect x="48" y="45" width="46" height="8" rx="4" fill="var(--accent)" />
            <circle cx="134" cy="49" r="5" fill="var(--urgent)" />
            {/* Pinned notice cards on board */}
            <rect x="48" y="62" width="90" height="24" rx="7" fill="var(--bg-surface)" stroke="var(--urgent-border)" strokeWidth="1.4" />
            <circle cx="58" cy="74" r="4" fill="var(--urgent)" />
            <rect x="67" y="69" width="56" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.75" />
            <rect x="67" y="77" width="38" height="3.5" rx="1.75" fill="var(--text-secondary)" fillOpacity="0.55" />

            <rect x="48" y="94" width="90" height="24" rx="7" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.4" />
            <circle cx="58" cy="106" r="4" fill="var(--accent)" />
            <rect x="67" y="101" width="50" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.65" />
            <rect x="67" y="109" width="34" height="3.5" rx="1.75" fill="var(--text-secondary)" fillOpacity="0.5" />
          </g>

          {/* Student silhouette + Smartphone reading urgent alert (right/front) */}
          <g className="svg-float">
            {/* Student stylized shoulder & head */}
            <circle cx="196" cy="54" r="14" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.8" />
            <path d="M174 102c0-12 10-21 22-21s22 9 22 21v20h-44v-20Z" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />

            {/* Smartphone in hand */}
            <rect x="148" y="64" width="48" height="82" rx="10" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" />
            <rect x="164" y="70" width="16" height="2.8" rx="1.4" fill="var(--border-subtle)" />
            {/* Urgent Notification pop inside phone */}
            <rect x="155" y="80" width="34" height="22" rx="6" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.4" />
            <circle cx="163" cy="91" r="3.5" fill="var(--urgent)" />
            <rect x="170" y="87" width="14" height="3" rx="1.5" fill="var(--text-primary)" />
            <rect x="170" y="93" width="10" height="2.5" rx="1.25" fill="var(--text-secondary)" />
            {/* Second message bar */}
            <rect x="155" y="108" width="34" height="16" rx="5" fill="var(--bg-inset)" />
            <rect x="160" y="114" width="22" height="3" rx="1.5" fill="var(--accent)" fillOpacity="0.7" />
            {/* Check confirmation button on phone */}
            <rect x="158" y="130" width="28" height="9" rx="4.5" fill="var(--accent)" />
          </g>

          {/* Floating notification bell badge */}
          <g className="svg-breathe">
            <circle cx="145" cy="36" r="14" fill="var(--bg-surface)" stroke="var(--urgent)" strokeWidth="1.75" />
            <path d="M145 29.5a4 4 0 0 1 4 4v2.6l1.1 1.6h-10.2l1.1-1.6v-2.6a4 4 0 0 1 4-4Z" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="145" cy="39.5" r="1.4" fill="var(--urgent)" />
          </g>
        </svg>
      );

    case 'materials':
      // Organized folders, digital textbooks, and clean PDF files
      return (
        <svg viewBox="0 0 260 176" fill="none" className={className} aria-hidden="true">
          <rect x="24" y="18" width="212" height="140" rx="22" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
          <circle cx="195" cy="48" r="24" fill="var(--accent-soft)" />
          <circle cx="66" cy="126" r="20" fill="var(--urgent-soft)" />

          {/* Back Folder */}
          <g className="svg-float-delayed">
            <path
              d="M42 54a8 8 0 0 1 8-8h32l8 9h54a8 8 0 0 1 8 8v60a8 8 0 0 1-8 8H50a8 8 0 0 1-8-8V54Z"
              fill="var(--accent-soft)"
              stroke="var(--accent)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <rect x="52" y="72" width="90" height="48" rx="8" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.4" />
            <rect x="62" y="83" width="52" height="4.5" rx="2.25" fill="var(--accent)" />
            <rect x="62" y="94" width="66" height="3.5" rx="1.75" fill="var(--text-secondary)" fillOpacity="0.6" />
            <rect x="62" y="103" width="46" height="3.5" rx="1.75" fill="var(--text-secondary)" fillOpacity="0.45" />
          </g>

          {/* Digital Book / Tablet (right) */}
          <g className="svg-float">
            <rect x="148" y="42" width="68" height="90" rx="12" fill="var(--bg-inset)" stroke="var(--accent)" strokeWidth="1.8" />
            <rect x="156" y="52" width="52" height="58" rx="6" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.3" />
            <path d="M182 56v50" stroke="var(--border-subtle)" strokeWidth="1.3" strokeDasharray="3 3" />
            <rect x="161" y="62" width="16" height="3.5" rx="1.75" fill="var(--accent)" />
            <rect x="161" y="71" width="14" height="3" rx="1.5" fill="var(--text-secondary)" fillOpacity="0.6" />
            <rect x="187" y="62" width="16" height="3.5" rx="1.75" fill="var(--urgent)" />
            <rect x="187" y="71" width="14" height="3" rx="1.5" fill="var(--text-secondary)" fillOpacity="0.6" />
            <rect x="168" y="118" width="28" height="6" rx="3" fill="var(--accent)" />
          </g>

          {/* Floating PDF Badge Card */}
          <g className="svg-breathe">
            <rect x="108" y="92" width="56" height="48" rx="10" fill="var(--bg-surface)" stroke="var(--urgent)" strokeWidth="1.75" />
            <rect x="116" y="101" width="26" height="13" rx="4" fill="var(--urgent-soft)" />
            <text
              x="129"
              y="110.5"
              textAnchor="middle"
              fill="var(--urgent)"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              PDF
            </text>
            <rect x="116" y="121" width="38" height="3.5" rx="1.75" fill="var(--text-primary)" fillOpacity="0.7" />
            <rect x="116" y="128" width="28" height="3" rx="1.5" fill="var(--text-secondary)" fillOpacity="0.5" />
          </g>
        </svg>
      );

    case 'schedule':
      // Weekly calendar grid, lecture clock, and hall pin
      return (
        <svg viewBox="0 0 260 176" fill="none" className={className} aria-hidden="true">
          <rect x="24" y="18" width="212" height="140" rx="22" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
          <circle cx="58" cy="48" r="22" fill="var(--accent-soft)" />
          <circle cx="204" cy="126" r="20" fill="var(--urgent-soft)" />

          {/* Weekly Calendar Card */}
          <g className="svg-float-delayed">
            <rect x="42" y="38" width="128" height="100" rx="13" fill="var(--bg-inset)" stroke="var(--accent)" strokeWidth="1.8" />
            <path d="M42 62h128" stroke="var(--accent-border)" strokeWidth="1.5" />
            {/* Calendar rings */}
            <rect x="66" y="31" width="6" height="14" rx="3" fill="var(--accent)" />
            <rect x="103" y="31" width="6" height="14" rx="3" fill="var(--accent)" />
            <rect x="140" y="31" width="6" height="14" rx="3" fill="var(--accent)" />
            {/* Day columns */}
            <rect x="52" y="72" width="32" height="22" rx="6" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.3" />
            <rect x="90" y="72" width="32" height="22" rx="6" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.5" />
            <rect x="128" y="72" width="32" height="22" rx="6" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.3" />
            <rect x="52" y="102" width="32" height="22" rx="6" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.3" />
            <rect x="90" y="102" width="32" height="22" rx="6" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.3" />
            <rect x="128" y="102" width="32" height="22" rx="6" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.5" />
          </g>

          {/* Floating Lecture Clock */}
          <g className="svg-float">
            <circle cx="192" cy="76" r="28" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" />
            <circle cx="192" cy="76" r="21" fill="var(--accent-soft)" />
            <path d="M192 63v14l9 6" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="192" cy="76" r="3" fill="var(--urgent)" />
          </g>

          {/* Hall / Classroom Pin Badge */}
          <g className="svg-breathe">
            <rect x="158" y="112" width="62" height="28" rx="9" fill="var(--bg-surface)" stroke="var(--urgent)" strokeWidth="1.6" />
            <circle cx="172" cy="126" r="4.5" fill="var(--urgent)" />
            <rect x="181" y="123" width="30" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.8" />
          </g>
        </svg>
      );

    case 'calculator':
      // Smart calculator + rising academic achievement chart
      return (
        <svg viewBox="0 0 260 176" fill="none" className={className} aria-hidden="true">
          <rect x="24" y="18" width="212" height="140" rx="22" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
          <circle cx="192" cy="52" r="24" fill="var(--accent-soft)" />
          <circle cx="68" cy="126" r="20" fill="var(--urgent-soft)" />

          {/* Rising GPA / Success Chart Card */}
          <g className="svg-float-delayed">
            <rect x="122" y="38" width="98" height="98" rx="14" fill="var(--bg-inset)" stroke="var(--border-subtle)" strokeWidth="1.6" />
            {/* Bars */}
            <rect x="137" y="92" width="14" height="30" rx="4" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.4" />
            <rect x="158" y="78" width="14" height="44" rx="4" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.4" />
            <rect x="179" y="64" width="14" height="58" rx="4" fill="var(--accent)" />
            <rect x="200" y="52" width="10" height="70" rx="4" fill="var(--urgent)" />
            {/* Upward Trend Curve */}
            <path d="M138 82l21-14 21-12 22-10" stroke="var(--urgent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="202" cy="46" r="4" fill="var(--urgent)" />
          </g>

          {/* Smart Calculator Body */}
          <g className="svg-float">
            <rect x="44" y="34" width="84" height="110" rx="14" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" />
            {/* Screen */}
            <rect x="54" y="45" width="64" height="26" rx="7" fill="var(--accent-soft)" stroke="var(--accent-border)" strokeWidth="1.3" />
            <text
              x="86"
              y="62"
              textAnchor="middle"
              fill="var(--accent)"
              fontSize="12"
              fontWeight="700"
              fontFamily="var(--font-mono)"
            >
              92% A+
            </text>
            {/* Keypad grid */}
            <rect x="54" y="80" width="18" height="14" rx="4" fill="var(--bg-inset)" />
            <rect x="77" y="80" width="18" height="14" rx="4" fill="var(--bg-inset)" />
            <rect x="100" y="80" width="18" height="14" rx="4" fill="var(--urgent-soft)" stroke="var(--urgent-border)" strokeWidth="1.2" />
            <rect x="54" y="100" width="18" height="14" rx="4" fill="var(--bg-inset)" />
            <rect x="77" y="100" width="18" height="14" rx="4" fill="var(--bg-inset)" />
            <rect x="100" y="100" width="18" height="14" rx="4" fill="var(--bg-inset)" />
            <rect x="54" y="120" width="41" height="14" rx="4" fill="var(--accent)" />
            <rect x="100" y="120" width="18" height="14" rx="4" fill="var(--urgent)" />
          </g>
        </svg>
      );

    case 'honors':
      // Trophy cup, stars, and collaborative student ribbons
      return (
        <svg viewBox="0 0 260 176" fill="none" className={className} aria-hidden="true">
          <rect x="24" y="18" width="212" height="140" rx="22" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
          <circle cx="130" cy="88" r="46" fill="var(--urgent-soft)" />
          <circle cx="64" cy="54" r="18" fill="var(--accent-soft)" />
          <circle cx="198" cy="122" r="18" fill="var(--accent-soft)" />

          {/* Collaborating student badge cards on left & right */}
          <g className="svg-float-delayed">
            <rect x="38" y="64" width="54" height="62" rx="11" fill="var(--bg-inset)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <circle cx="65" cy="84" r="10" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.6" />
            <rect x="48" y="102" width="34" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.7" />
            <rect x="53" y="111" width="24" height="3.5" rx="1.75" fill="var(--accent)" />

            <rect x="168" y="64" width="54" height="62" rx="11" fill="var(--bg-inset)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <circle cx="195" cy="84" r="10" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.6" />
            <rect x="178" y="102" width="34" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.7" />
            <rect x="183" y="111" width="24" height="3.5" rx="1.75" fill="var(--urgent)" />
          </g>

          {/* Center Trophy Cup */}
          <g className="svg-float">
            <path
              d="M104 48h52v28c0 15-11.5 26-26 26s-26-11-26-26V48Z"
              fill="var(--bg-surface)"
              stroke="var(--urgent)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M104 56H92a8 8 0 0 0 0 16h12" stroke="var(--urgent)" strokeWidth="2" strokeLinecap="round" />
            <path d="M156 56h12a8 8 0 0 1 0 16h-12" stroke="var(--urgent)" strokeWidth="2" strokeLinecap="round" />
            <path d="M130 102v20" stroke="var(--urgent)" strokeWidth="2.4" strokeLinecap="round" />
            <rect x="112" y="122" width="36" height="12" rx="5" fill="var(--accent)" />
            {/* Star inside cup */}
            <path
              d="M130 61l3.2 6.5 7.2 1-5.2 5 1.2 7.2-6.4-3.4-6.4 3.4 1.2-7.2-5.2-5 7.2-1L130 61Z"
              fill="var(--urgent)"
            />
          </g>

          {/* Twinkling Stars */}
          <g className="svg-breathe">
            <path d="M88 38l2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" fill="var(--accent)" />
            <path d="M174 36l2.5 5 5 2.5-5 2.5-2.5 5-2.5-5-5-2.5 5-2.5 2.5-5Z" fill="var(--urgent)" />
          </g>
        </svg>
      );

    case 'campus':
      // University campus building + connected cohort classroom nodes
      return (
        <svg viewBox="0 0 260 176" fill="none" className={className} aria-hidden="true">
          <rect x="24" y="18" width="212" height="140" rx="22" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
          <circle cx="130" cy="78" r="48" fill="var(--accent-soft)" />

          {/* Connection lines to cohort nodes */}
          <path d="M82 118l-28-24M178 118l28-24M130 42V28" stroke="var(--accent-border)" strokeWidth="1.8" strokeDasharray="4 4" />

          {/* University Building */}
          <g className="svg-float">
            {/* Roof pediment */}
            <path d="M74 72l56-30 56 30H74Z" fill="var(--accent)" />
            <circle cx="130" cy="60" r="5" fill="var(--urgent)" />
            {/* Main facade */}
            <rect x="82" y="72" width="96" height="62" rx="4" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="1.8" />
            {/* Pillars */}
            <rect x="94" y="80" width="8" height="44" rx="3" fill="var(--accent-soft)" stroke="var(--accent-border)" strokeWidth="1.3" />
            <rect x="114" y="80" width="8" height="44" rx="3" fill="var(--accent-soft)" stroke="var(--accent-border)" strokeWidth="1.3" />
            <rect x="138" y="80" width="8" height="44" rx="3" fill="var(--accent-soft)" stroke="var(--accent-border)" strokeWidth="1.3" />
            <rect x="158" y="80" width="8" height="44" rx="3" fill="var(--accent-soft)" stroke="var(--accent-border)" strokeWidth="1.3" />
            {/* Entrance arch */}
            <path d="M122 134v-16a8 8 0 0 1 16 0v16h-16Z" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.6" />
            {/* Base */}
            <rect x="72" y="134" width="116" height="8" rx="4" fill="var(--accent)" />
          </g>

          {/* Connected Room Nodes */}
          <g className="svg-float-delayed">
            <rect x="34" y="74" width="36" height="28" rx="8" fill="var(--bg-surface)" stroke="var(--urgent)" strokeWidth="1.6" />
            <circle cx="52" cy="84" r="4" fill="var(--urgent)" />
            <rect x="42" y="92" width="20" height="3.5" rx="1.75" fill="var(--text-primary)" fillOpacity="0.7" />

            <rect x="190" y="74" width="36" height="28" rx="8" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="1.6" />
            <circle cx="208" cy="84" r="4" fill="var(--accent)" />
            <rect x="198" y="92" width="20" height="3.5" rx="1.75" fill="var(--text-primary)" fillOpacity="0.7" />
          </g>
        </svg>
      );

    case 'rep':
      // Rep control portal shield & passkey
      return (
        <svg viewBox="0 0 260 176" fill="none" className={className} aria-hidden="true">
          <rect x="24" y="18" width="212" height="140" rx="22" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.5" />
          <circle cx="130" cy="88" r="44" fill="var(--accent-soft)" />
          <g className="svg-float">
            <path
              d="M130 38l46 16v34c0 30-20 50-46 58-26-8-46-28-46-58V54l46-16Z"
              fill="var(--bg-surface)"
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="130" cy="82" r="13" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.8" />
            <path d="M124 82l4 4 8-8" stroke="var(--urgent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="110" y="106" width="40" height="6" rx="3" fill="var(--accent)" />
          </g>
        </svg>
      );
  }
}

export type EmptyStateVariant =
  | 'announcements'
  | 'materials'
  | 'schedule'
  | 'exams'
  | 'grades'
  | 'rooms'
  | 'honors';

/**
 * Expressive Inline SVG Illustrations for Empty States.
 */
export function EmptyStateIllustration({
  variant,
  title,
  description,
  action,
}: {
  variant: EmptyStateVariant;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--card-shadow)] rounded-2xl px-6 py-8 sm:py-10 text-center flex flex-col items-center gap-3.5">
      <div className="w-36 h-28 flex items-center justify-center">
        {variant === 'materials' && (
          <svg viewBox="0 0 160 120" fill="none" className="w-full h-full svg-float" aria-hidden="true">
            {/* Empty neat school backpack / folder */}
            <circle cx="80" cy="62" r="46" fill="var(--accent-soft)" />
            <path d="M58 42a22 22 0 0 1 44 0" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="44" y="42" width="72" height="58" rx="16" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" />
            <rect x="54" y="64" width="52" height="24" rx="8" fill="var(--bg-inset)" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <circle cx="80" cy="54" r="4" fill="var(--urgent)" />
            <path d="M68 76h24" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
        {(variant === 'schedule' || variant === 'exams') && (
          <svg viewBox="0 0 160 120" fill="none" className="w-full h-full svg-float" aria-hidden="true">
            {/* Calm quiet desk with notebook and mug */}
            <circle cx="80" cy="60" r="46" fill="var(--accent-soft)" />
            <rect x="28" y="88" width="104" height="6" rx="3" fill="var(--accent)" />
            <rect x="44" y="56" width="48" height="32" rx="6" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="1.8" />
            <path d="M52 66h32M52 74h22" stroke="var(--text-secondary)" strokeOpacity="0.6" strokeWidth="1.8" strokeLinecap="round" />
            <rect x="100" y="64" width="20" height="24" rx="5" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.8" />
            <path d="M120 70h4a4 4 0 0 1 0 8h-4" stroke="var(--urgent)" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M107 52c0 4 5 4 5 8M114 50c0 4 4 4 4 8" stroke="var(--urgent)" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        )}
        {variant === 'announcements' && (
          <svg viewBox="0 0 160 120" fill="none" className="w-full h-full svg-float" aria-hidden="true">
            {/* Clean quiet clipboard */}
            <circle cx="80" cy="60" r="46" fill="var(--urgent-soft)" />
            <rect x="48" y="28" width="64" height="74" rx="12" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" />
            <rect x="66" y="22" width="28" height="12" rx="6" fill="var(--accent)" />
            <path d="M62 54h36M62 68h28M62 82h20" stroke="var(--border-subtle)" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="106" cy="84" r="13" fill="var(--bg-surface)" stroke="var(--urgent)" strokeWidth="1.8" />
            <path d="M101 84l3.5 3.5 6.5-6.5" stroke="var(--urgent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {variant === 'grades' && (
          <svg viewBox="0 0 160 120" fill="none" className="w-full h-full svg-float" aria-hidden="true">
            <circle cx="80" cy="60" r="46" fill="var(--accent-soft)" />
            <rect x="50" y="24" width="60" height="76" rx="12" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" />
            <rect x="58" y="34" width="44" height="18" rx="5" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.3" />
            <rect x="58" y="60" width="18" height="12" rx="4" fill="var(--bg-inset)" />
            <rect x="82" y="60" width="20" height="12" rx="4" fill="var(--bg-inset)" />
            <rect x="58" y="78" width="44" height="12" rx="4" fill="var(--accent)" />
          </svg>
        )}
        {variant === 'rooms' && (
          <svg viewBox="0 0 160 120" fill="none" className="w-full h-full svg-float" aria-hidden="true">
            <circle cx="80" cy="60" r="44" fill="var(--accent-soft)" />
            <path d="M52 28h56v68l-28-16-28 16V28Z" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
            <circle cx="80" cy="54" r="10" fill="var(--urgent-soft)" stroke="var(--urgent)" strokeWidth="1.8" />
          </svg>
        )}
        {variant === 'honors' && (
          <svg viewBox="0 0 160 120" fill="none" className="w-full h-full svg-float" aria-hidden="true">
            <circle cx="80" cy="60" r="44" fill="var(--urgent-soft)" />
            <path d="M62 36h36v20a18 18 0 0 1-36 0V36Z" fill="var(--bg-surface)" stroke="var(--urgent)" strokeWidth="2" />
            <path d="M80 74v14" stroke="var(--urgent)" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="66" y="88" width="28" height="9" rx="4.5" fill="var(--accent)" />
          </svg>
        )}
      </div>

      <div className="space-y-1.5 max-w-md">
        <h3 className="text-base font-bold text-[var(--text-primary)]">{title}</h3>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
          {description}
        </p>
      </div>

      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
