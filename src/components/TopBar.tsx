import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Calendar,
  ShieldCheck,
  Lock,
  LockOpen,
  Cloud,
  HardDrive,
  WifiOff,
  ArrowLeftRight,
  Sun,
  Moon,
  GraduationCap,
} from 'lucide-react';
import {
  AuthenticatedRoomSession,
  NavTab,
  RepRole,
  RoomInfo,
  SyncStatus,
} from '../types/hub';
import { formatRelativeTime } from '../services/dataService';
import { BrandLogo } from './BrandLogo';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isRepUnlocked: boolean;
  repRole?: RepRole | null;
  roomSession?: AuthenticatedRoomSession | null;
  onRepButtonClick: () => void;
  syncStatus: SyncStatus;
  activeRoom: RoomInfo | null;
  onOpenRoomSelector: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

const BASE_NAV_ITEMS: { id: NavTab; label: string; mobileLabel: string; icon: typeof Bell }[] = [
  { id: 'announcements', label: 'التبليغات', mobileLabel: 'التبليغات', icon: Bell },
  { id: 'materials', label: 'الملازم والـ PDF', mobileLabel: 'الملازم', icon: BookOpen },
  { id: 'schedule', label: 'الجدول', mobileLabel: 'الجدول', icon: Calendar },
  { id: 'rep', label: 'إدارة الغرفة', mobileLabel: 'الإدارة', icon: ShieldCheck },
];

export function TopBar({
  activeTab,
  onSelectTab,
  isRepUnlocked,
  repRole,
  roomSession,
  onRepButtonClick,
  syncStatus,
  activeRoom,
  onOpenRoomSelector,
  isDark,
  onToggleTheme,
}: TopBarProps) {
  const isStudentMode = roomSession?.role === 'student' && !isRepUnlocked;
  const isDepartmentHead =
    repRole === 'department_head' || roomSession?.role === 'department_head';

  const navItems = useMemo(() => {
    if (isStudentMode) {
      return BASE_NAV_ITEMS.filter((item) => item.id !== 'rep');
    }
    return BASE_NAV_ITEMS.map((item) =>
      item.id === 'rep'
        ? {
            ...item,
            label: isDepartmentHead ? 'إشراف القسم' : 'إدارة الممثل',
            mobileLabel: isDepartmentHead ? 'القسم' : 'الممثل',
          }
        : item
    );
  }, [isStudentMode, isDepartmentHead]);

  const desktopNavRef = useRef<HTMLElement>(null);
  const desktopTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [desktopIndicator, setDesktopIndicator] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  const mobileNavRef = useRef<HTMLElement>(null);
  const mobileTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [mobileIndicator, setMobileIndicator] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  const measureIndicators = useCallback(() => {
    const dEl = desktopTabRefs.current[activeTab];
    if (dEl && dEl.offsetWidth > 0) {
      setDesktopIndicator({
        left: dEl.offsetLeft + 4,
        width: Math.max(0, dEl.offsetWidth - 8),
        ready: true,
      });
    } else {
      setDesktopIndicator((prev) => ({ ...prev, ready: false }));
    }

    const mEl = mobileTabRefs.current[activeTab];
    if (mEl && mEl.offsetWidth > 0) {
      setMobileIndicator({
        left: mEl.offsetLeft + 6,
        width: Math.max(0, mEl.offsetWidth - 12),
        ready: true,
      });
    } else {
      setMobileIndicator((prev) => ({ ...prev, ready: false }));
    }
  }, [activeTab]);

  useLayoutEffect(() => {
    measureIndicators();
  }, [measureIndicators, navItems.length]);

  useEffect(() => {
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => measureIndicators());
      if (desktopNavRef.current) ro.observe(desktopNavRef.current);
      if (mobileNavRef.current) ro.observe(mobileNavRef.current);
    }

    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(() => measureIndicators());
    }

    window.addEventListener('resize', measureIndicators, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureIndicators);
    };
  }, [measureIndicators]);

  const SyncIcon =
    syncStatus.mode === 'cloud'
      ? Cloud
      : syncStatus.mode === 'offline'
      ? WifiOff
      : HardDrive;

  const badgeToneClasses =
    syncStatus.mode === 'cloud'
      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
      : syncStatus.mode === 'offline'
      ? 'bg-[var(--urgent-soft)] border-[var(--urgent-border)] text-[var(--urgent)]'
      : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)]';

  const iconToneClass =
    syncStatus.mode === 'offline' ? 'text-[var(--urgent)]' : 'text-[var(--accent)]';

  const activeRoleShortLabel =
    repRole === 'department_head'
      ? 'رئيس القسم'
      : repRole === 'assistant'
      ? 'مساعد الممثل'
      : 'ممثل الشعبة';

  return (
    <>
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-[var(--surface-glass)] backdrop-blur-md border-b border-[var(--border-subtle)] shadow-[var(--card-shadow)] transition-colors duration-250">
        <div className="max-w-[752px] lg:max-w-[1080px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2 md:gap-6">
          {/* Zone 1: Brand Mark + Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('announcements')}
            className="btn-tactile inline-flex items-center gap-2 font-display text-base sm:text-lg font-bold tracking-tight text-[var(--text-primary)] hover:text-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-md px-1"
          >
            <BrandLogo size="sm" />
            <span>منصة الدفعة</span>
          </button>

          {/* Zone 2: Desktop Single-Line Text Navigation with Sliding Indicator */}
          <nav
            ref={desktopNavRef}
            className="relative hidden md:flex items-center gap-5 lg:gap-6"
            aria-label="التنقل الرئيسي"
          >
            <span
              aria-hidden="true"
              style={{
                width: `${desktopIndicator.width}px`,
                transform: `translate3d(${desktopIndicator.left}px, 0, 0)`,
              }}
              className={`pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-[var(--accent)] transition-[transform,width,opacity] duration-260 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                desktopIndicator.ready ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    desktopTabRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`btn-tactile relative py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-md px-1 ${
                    isActive
                      ? 'text-[var(--accent)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle, Room Switcher, Connectivity Indicator & Role Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'التبديل إلى الوضع الفاتح الورقي' : 'التبديل إلى الوضع الليلي'}
              title={isDark ? 'الوضع الفاتح (Paper Mode)' : 'الوضع الليلي (Dark Mode)'}
              className="btn-tactile inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[40px] min-w-[40px] text-xs font-semibold rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {isDark ? (
                <Sun key="sun" className="w-4 h-4 text-[var(--urgent)] shrink-0 theme-icon-pop" />
              ) : (
                <Moon key="moon" className="w-4 h-4 text-[var(--accent)] shrink-0 theme-icon-pop" />
              )}
              <span className="hidden lg:inline">{isDark ? 'نهاري' : 'ليلي'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenRoomSelector}
              title={activeRoom ? `${activeRoom.roomName} (${activeRoom.studentCode || activeRoom.roomCode}) — تبديل الغرفة أو الدور` : 'بوابة الغرف والأدوار'}
              className="btn-tactile inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="hidden sm:inline">الغرفة / الدور</span>
              {activeRoom && (
                <span className="font-mono text-[11px] text-[var(--accent)] tabular-nums" dir="ltr">
                  {activeRoom.studentCode || activeRoom.roomCode}
                </span>
              )}
            </button>

            <div className="relative group">
              <button
                type="button"
                data-no-ripple="true"
                aria-label={`حالة البيانات: ${syncStatus.label}`}
                aria-describedby="sync-status-tooltip"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${badgeToneClasses}`}
              >
                <SyncIcon className={`w-3.5 h-3.5 shrink-0 ${iconToneClass}`} />
                <span className="hidden xl:inline">{syncStatus.label}</span>
              </button>

              {/* Hover & Focus Tooltip */}
              <div
                id="sync-status-tooltip"
                role="tooltip"
                className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-150 absolute top-full left-0 mt-2 w-64 max-w-[calc(100vw-2rem)] p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] z-50 text-right"
              >
                <div className="flex items-center gap-2 mb-1">
                  <SyncIcon className={`w-3.5 h-3.5 shrink-0 ${iconToneClass}`} />
                  <p className="text-xs font-bold text-[var(--text-primary)]">{syncStatus.tooltipTitle}</p>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{syncStatus.tooltipBody}</p>
                {syncStatus.lastSyncedAt && (
                  <p className="mt-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] tabular-nums">
                    آخر تحديث محفوظ: {formatRelativeTime(syncStatus.lastSyncedAt)}
                  </p>
                )}
              </div>
            </div>

            {isStudentMode ? (
              <button
                type="button"
                onClick={onOpenRoomSelector}
                title="أنت مسجل بصفة طالب (للقراءة فقط) — اضغط لتبديل الدور أو الغرفة"
                className="btn-tactile inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg bg-[var(--bg-inset)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <GraduationCap className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="hidden sm:inline">طالب (قراءة فقط)</span>
                <span className="sm:hidden">طالب</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRepButtonClick}
                className={`btn-tactile inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  isRepUnlocked
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                    : 'bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)]'
                }`}
              >
                {isRepUnlocked ? (
                  <>
                    <LockOpen className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">قفل ({activeRoleShortLabel})</span>
                    <span className="sm:hidden">قفل</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span className="hidden sm:inline">دخول الإدارة</span>
                    <span className="sm:hidden">الإدارة</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation with Sliding Pill Indicator */}
      <nav
        ref={mobileNavRef}
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 min-h-[58px] pb-[env(safe-area-inset-bottom)] bg-[var(--surface-glass)] backdrop-blur-md border-t border-[var(--border-subtle)] transition-colors duration-250 grid ${
          navItems.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
        }`}
        aria-label="التنقل السفلي"
      >
        <span
          aria-hidden="true"
          style={{
            width: `${mobileIndicator.width}px`,
            transform: `translate3d(${mobileIndicator.left}px, 0, 0)`,
          }}
          className={`pointer-events-none absolute top-1.5 bottom-[calc(0.375rem+env(safe-area-inset-bottom))] left-0 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] transition-[transform,width,opacity] duration-260 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            mobileIndicator.ready ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                mobileTabRefs.current[item.id] = el;
              }}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`btn-tactile relative z-10 flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
                isActive
                  ? 'text-[var(--accent)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className={`w-5 h-5 shrink-0 transition-transform duration-200 ${isActive ? 'scale-105' : ''}`} />
              <span className="text-[11px] font-medium whitespace-nowrap">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
