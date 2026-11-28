import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, X, Copy, Check, Download, Link2, Share2, ShieldAlert } from 'lucide-react';
import { RoomInfo } from '../types/hub';
import {
  buildRoomDeepLink,
  buildRoomInviteShareMessage,
  formatRoomExpiration,
} from '../services/dataService';
import { getStudyShiftLabel } from '../data/iraqHigherEd2026';
import { AnimatedModal } from './AnimatedModal';

interface RoomShareModalProps {
  isOpen: boolean;
  room: RoomInfo | null;
  onClose: () => void;
  onNotify: (text: string, tone?: 'success' | 'error') => void;
}

export function RoomShareModal({ isOpen, room, onClose, onNotify }: RoomShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'link' | 'code' | 'message' | null>(null);
  const lastRoomRef = useRef<RoomInfo | null>(room);
  if (room) lastRoomRef.current = room;
  const activeRoom = room ?? lastRoomRef.current;

  const studentCode = activeRoom ? activeRoom.studentCode || activeRoom.roomCode : '';
  const deepLink = activeRoom ? buildRoomDeepLink(studentCode) : '';

  useEffect(() => {
    if (!isOpen || !deepLink) return;
    let active = true;
    QRCode.toDataURL(deepLink, {
      width: 320,
      margin: 2,
      color: {
        dark: '#1C1917',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, deepLink]);

  if (!activeRoom) return null;

  const expMeta = formatRoomExpiration(activeRoom.expiresAt);

  async function handleCopy(text: string, kind: 'link' | 'code' | 'message', msg: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      onNotify(msg);
      window.setTimeout(() => {
        setCopiedType((prev) => (prev === kind ? null : prev));
      }, 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي؛ يمكنك التحديد والنسخ يدوياً.', 'error');
    }
  }

  function handleDownloadQr() {
    if (!qrDataUrl || !activeRoom) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `room-${studentCode}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify('تم تنزيل صورة رمز QR للغرفة.');
  }

  return (
    <AnimatedModal
      isOpen={Boolean(isOpen && room)}
      onClose={onClose}
      ariaLabelledBy="room-share-modal-title"
      maxWidthClass="max-w-lg"
      panelClassName="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 md:p-6 shadow-[var(--modal-shadow)] space-y-5 max-h-[90vh] overflow-y-auto"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h2 id="room-share-modal-title" className="text-base font-bold text-[var(--text-primary)]">
              مشاركة رمز دخول الطالب والوصول المباشر
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {activeRoom.roomName} · {activeRoom.department} ({activeRoom.section} ·{' '}
              {getStudyShiftLabel(activeRoom.studyShift)})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق"
          className="btn-tactile min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Security reminder */}
      <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[var(--text-primary)]">
        <ShieldAlert className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <span>
          يحتوي هذا الرابط على <strong className="font-semibold">رمز الطالب للقراءة فقط</strong>؛ تبقى رموز ممثل الشعبة ورئيس القسم سرية ولا تظهر للطلبة. (صلاحية الغرفة حتى {expMeta.dateLabel})
        </span>
      </div>

      {/* QR Code Preview */}
      <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-2xl p-5 flex flex-col items-center gap-4 text-center">
        {qrDataUrl ? (
          <div className="p-3 bg-white border border-[#E7E5E4] rounded-xl">
            <img
              src={qrDataUrl}
              alt={`رمز QR للدخول إلى غرفة ${activeRoom.roomName}`}
              className="w-44 h-44 sm:w-48 sm:h-48 block"
            />
          </div>
        ) : (
          <div className="w-48 h-48 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-xs text-[var(--text-secondary)]">
            جارٍ توليد رمز QR...
          </div>
        )}

        <div className="space-y-1">
          <p className="text-xs text-[var(--text-secondary)]">
            رمز دخول الطالب (للمشاركة مع طلبة الشعبة فقط)
          </p>
          <p className="text-base font-mono font-bold text-[var(--accent)] tabular-nums" dir="ltr">
            {studentCode}
          </p>
        </div>

        <button
          type="button"
          disabled={!qrDataUrl}
          onClick={handleDownloadQr}
          className="btn-tactile inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>تحميل رمز QR (PNG)</span>
        </button>
      </div>

      {/* Deep Link Row */}
      <div className="space-y-2">
        <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
          <Link2 className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>رابط دخول الطلبة المباشر</span>
        </label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={deepLink}
            dir="ltr"
            className="flex-1 h-10 px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] select-all"
          />
          <button
            type="button"
            onClick={() => handleCopy(deepLink, 'link', 'تم نسخ الرابط المباشر للغرفة.')}
            className="btn-tactile inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedType === 'link' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                <span>نُسخ</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>نسخ الرابط</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick Formatted Invite Share */}
      <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => handleCopy(studentCode, 'code', 'تم نسخ رمز دخول الطالب.')}
          className="btn-tactile inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
        >
          {copiedType === 'code' ? (
            <Check className="w-3.5 h-3.5 text-[var(--success)]" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          )}
          <span>نسخ رمز الطالب فقط</span>
        </button>

        <button
          type="button"
          onClick={() =>
            handleCopy(
              buildRoomInviteShareMessage(activeRoom),
              'message',
              'تم نسخ رسالة الدعوة الجاهزة لتيليكرام وواتساب.'
            )
          }
          className="btn-tactile inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[var(--accent-soft)] hover:opacity-90 border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] cursor-pointer"
        >
          {copiedType === 'message' ? (
            <Check className="w-3.5 h-3.5 text-[var(--success)]" />
          ) : (
            <Share2 className="w-3.5 h-3.5" />
          )}
          <span>نسخ رسالة دعوة جاهزة للمشاركة</span>
        </button>
      </div>
    </AnimatedModal>
  );
}
