import { useState, FormEvent } from 'react';
import { Lock, X, AlertCircle, ShieldCheck, Building2 } from 'lucide-react';
import { RoomInfo, RoomRole } from '../types/hub';
import { AnimatedModal } from './AnimatedModal';

interface PasscodeModalProps {
  isOpen: boolean;
  activeRoom: RoomInfo | null;
  onClose: () => void;
  onVerify: (
    code: string,
    role?: RoomRole,
    displayName?: string
  ) => Promise<boolean>;
}

export function PasscodeModal({
  isOpen,
  activeRoom,
  onClose,
  onVerify,
}: PasscodeModalProps) {
  const [role, setRole] = useState<'representative' | 'department_head'>('representative');
  const [displayName, setDisplayName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      setError('يرجى إدخال الاسم الكامل للمتابعة.');
      return;
    }
    if (!code.trim()) {
      setError('يرجى إدخال رمز الدخول الخاص بالدور.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const valid = await onVerify(code.trim(), role, displayName.trim());
      if (valid) {
        setCode('');
        setDisplayName('');
        onClose();
      } else {
        setError('رمز الدخول غير صحيح أو لا يطابق الدور المختار لهذه الغرفة.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر التحقق من رمز الدخول.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="passcode-modal-title"
      maxWidthClass="max-w-md"
      panelClassName="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-[var(--modal-shadow)]"
    >
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 id="passcode-modal-title" className="text-base font-bold text-[var(--text-primary)]">
              دخول ممثل الشعبة أو رئيس القسم
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {activeRoom
                ? `${activeRoom.roomName} (${activeRoom.studentCode || activeRoom.roomCode})`
                : 'أدخل اسمك الكامل ورمز الدور الإداري لهذه الغرفة'}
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

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setRole('representative');
              setError('');
            }}
            className={`btn-tactile flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
              role === 'representative'
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>ممثل الشعبة</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('department_head');
              setError('');
            }}
            className={`btn-tactile flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
              role === 'department_head'
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>رئيس القسم</span>
          </button>
        </div>

        <div>
          <label htmlFor="admin-display-name" className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
            {role === 'department_head' ? 'الاسم الكامل واللقب العلمي' : 'الاسم الكامل لممثل الشعبة'}
          </label>
          <input
            id="admin-display-name"
            type="text"
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              if (error) setError('');
            }}
            placeholder={role === 'department_head' ? 'مثال: أ.د. مهند عبد الكريم' : 'مثال: عمر خالد الربيعي'}
            className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div>
          <label htmlFor="rep-pin-input" className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
            {role === 'department_head' ? 'رمز رئيس القسم (head_code)' : 'رمز ممثل الشعبة أو المساعد (rep_code)'}
          </label>
          <input
            id="rep-pin-input"
            type="password"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError('');
            }}
            placeholder={role === 'department_head' ? 'HEAD-••••' : 'REP-••••'}
            dir="ltr"
            className="w-full h-11 px-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-center text-base font-mono tracking-wider text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-primary)] bg-[var(--urgent-soft)] border border-[var(--urgent-border)] rounded-xl px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-[var(--urgent)]" />
            <span>{error}</span>
          </div>
        )}

        {activeRoom?.isDemo && (
          <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5">
            {role === 'department_head' ? 'رمز رئيس القسم التجريبي:' : 'رمز ممثل الشعبة التجريبي:'}{' '}
            <span className="font-mono font-semibold text-[var(--accent)] tabular-nums" dir="ltr">
              {role === 'department_head'
                ? activeRoom.headCode || 'HEAD-9026'
                : activeRoom.repCode || activeRoom.repPasscode}
            </span>
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile px-4 py-2.5 min-h-[44px] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-tactile px-5 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--accent-fg)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 rounded-xl cursor-pointer"
          >
            {submitting ? 'جارٍ التحقق...' : 'توثيق الدخول الإداري'}
          </button>
        </div>
      </form>
    </AnimatedModal>
  );
}
