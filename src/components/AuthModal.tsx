import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { useClub } from '../context/ClubContext';

export function AuthModal() {
  const {
    authModalOpen,
    authModalReason,
    authMode,
    separateAdminCode,
    closeAuthModal,
    unlockWithCode,
    claimInitialCode,
  } = useClub();

  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!authModalOpen) return null;

  const isClaimFlow = authMode === 'unclaimed';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = code.trim();
    if (!trimmed) {
      setError('Please enter an access code.');
      return;
    }

    if (isClaimFlow) {
      if (trimmed.length < 4) {
        setError('Access code must be at least 4 characters.');
        return;
      }
      if (trimmed !== confirmCode.trim()) {
        setError('Access codes do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isClaimFlow) {
        await claimInitialCode(trimmed);
      } else {
        await unlockWithCode(trimmed);
      }
      setCode('');
      setConfirmCode('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Authorization failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#24322A] bg-[#111714] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium">
              {isClaimFlow ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>
                {isClaimFlow
                  ? 'First-Run Access Setup'
                  : 'Green Club Access Authorization'}
              </span>
            </div>
            <h2
              id="auth-modal-title"
              className="text-lg font-semibold text-[#E8EFEA]"
            >
              {isClaimFlow
                ? 'Set Club Access Passcode'
                : 'Enter Access Passcode'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close authorization dialog"
            className="p-1.5 rounded-lg text-[#7D8F84] hover:text-[#E8EFEA] hover:bg-[#1A241E] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#9EB0A5] leading-relaxed">
          {authModalReason ||
            (isClaimFlow
              ? 'No APP_ACCESS_CODE environment variable is configured yet. Set an initial passcode for this session to protect student records and GitHub commits.'
              : separateAdminCode
              ? 'Enter your Member Access Code to log sessions, or your Administrator Access Code to manage settings and deletions.'
              : 'Enter the Green Club Access Code to verify authorization before committing updates.')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="club-access-code"
              className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
            >
              {isClaimFlow ? 'New Access Passcode' : 'Access Passcode'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#7D8F84] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="club-access-code"
                type="password"
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter passcode"
                className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] pl-9 pr-3 py-2.5 text-sm text-[#E8EFEA] placeholder:text-[#5B6D62] focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {isClaimFlow && (
            <div>
              <label
                htmlFor="club-access-code-confirm"
                className="block text-xs font-medium text-[#9EB0A5] mb-1.5"
              >
                Confirm Passcode
              </label>
              <input
                id="club-access-code-confirm"
                type="password"
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                placeholder="Re-enter passcode"
                className="w-full rounded-lg border border-[#24322A] bg-[#0B100E] px-3 py-2.5 text-sm text-[#E8EFEA] placeholder:text-[#5B6D62] focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={closeAuthModal}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[#9EB0A5] hover:text-[#E8EFEA] hover:bg-[#1A241E] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-emerald-500 text-[#07120C] hover:bg-emerald-400 disabled:opacity-50 text-xs font-semibold transition-colors"
            >
              {submitting
                ? 'Verifying...'
                : isClaimFlow
                ? 'Set Passcode & Unlock'
                : 'Unlock Access'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
