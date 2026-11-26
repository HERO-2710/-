import { useState, FormEvent } from 'react';
import { Lock, X, AlertCircle } from 'lucide-react';
import { RoomInfo } from '../types/hub';
import { AnimatedModal } from './AnimatedModal';

interface PasscodeModalProps {
  isOpen: boolean;
  activeRoom: RoomInfo | null;
  onClose: () => void;
  onVerify: (code: string) => Promise<boolean>;
}

export function PasscodeModal({ isOpen, activeRoom, onClose, onVerify }: PasscodeModalProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) {
      setError('يرجى إدخال رمز الدخول.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const valid = await onVerify(code);
      if (valid) {
        setCode('');
        onClose();
      } else {
        setError('رمز المرور غير صحيح لهذه الغرفة. تأكد من الرمز وحاول مجدداً.');
      }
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
              دخول ممثل أو مساعد الغرفة
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {activeRoom
                ? `${activeRoom.roomName} (${activeRoom.roomCode})`
                : 'أدخل رمز الممثل أو رمز المساعد الخاص بهذه الغرفة'}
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
        <div>
          <label htmlFor="rep-pin-input" className="block text-xs font-medium text-[var(--text-primary)] mb-2">
            رمز الممثل أو رمز المساعد (Passcode)
          </label>
          <input
            id="rep-pin-input"
            type="password"
            inputMode="numeric"
            autoFocus
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError('');
            }}
            placeholder="••••"
            dir="ltr"
            className="w-full h-12 px-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-center text-lg font-mono tracking-[0.35em] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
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
            رمز الممثل التجريبي لهذه الغرفة:{' '}
            <span className="font-mono font-semibold text-[var(--accent)] tabular-nums" dir="ltr">
              {activeRoom.repPasscode}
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
            {submitting ? 'جارٍ التحقق...' : 'فتح لوحة الإدارة'}
          </button>
        </div>
      </form>
    </AnimatedModal>
  );
}
