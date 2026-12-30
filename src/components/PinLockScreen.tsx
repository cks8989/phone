import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { isValidSixDigitPin } from '../utils/crypto';

interface PinLockScreenProps {
  mode: 'setup' | 'unlock';
  userEmail: string;
  existingCarrierCount: number;
  existingMvnoCount: number;
  isSubmitting: boolean;
  canBiometricUnlock?: boolean;
  autoPromptBiometric?: boolean;
  isCheckingBiometric?: boolean;
  noticeMessage?: string | null;
  onBiometricUnlock?: () => Promise<void>;
  onSetupPin: (pin: string) => Promise<void>;
  onUnlockPin: (pin: string) => Promise<void>;
  onResetPinData: () => Promise<void>;
  onSignOut: () => void;
}

export function PinLockScreen({
  mode,
  userEmail,
  existingCarrierCount,
  existingMvnoCount,
  isSubmitting,
  canBiometricUnlock = false,
  autoPromptBiometric = false,
  isCheckingBiometric = false,
  noticeMessage = null,
  onBiometricUnlock,
  onSetupPin,
  onUnlockPin,
  onResetPinData,
  onSignOut,
}: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [unlockMethod, setUnlockMethod] = useState<'biometric' | 'pin'>(() =>
    mode === 'unlock' && canBiometricUnlock ? 'biometric' : 'pin'
  );
  const pinInputRef = useRef<HTMLInputElement>(null);
  const confirmInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const onBiometricUnlockRef = useRef(onBiometricUnlock);
  onBiometricUnlockRef.current = onBiometricUnlock;
  const autoAttemptedRef = useRef(false);

  const showBiometricPrompt =
    mode === 'unlock' && canBiometricUnlock && Boolean(onBiometricUnlock) && unlockMethod === 'biometric';

  const runBiometricUnlock = async (isAutoAttempt: boolean) => {
    if (!onBiometricUnlockRef.current || submittingRef.current) return;
    submittingRef.current = true;
    setError('');
    const startedAt = Date.now();
    try {
      await onBiometricUnlockRef.current();
    } catch (err) {
      const elapsedMs = Date.now() - startedAt;
      const msg =
        err instanceof Error
          ? err.message
          : '생체 인증에 실패했습니다. PIN 번호로 해제하거나 다시 시도해 주세요.';

      // iOS Safari/PWA 등에서 사용자 탭 없는 자동 WebAuthn 호출이 즉시 거부된 경우
      // '취소되었습니다' 오류를 띄우지 않고 생체 인증 버튼 화면을 유지합니다.
      if (isAutoAttempt && elapsedMs < 350) {
        setError('');
        setUnlockMethod('biometric');
        return;
      }

      setError(msg);
      setUnlockMethod('pin');
    } finally {
      submittingRef.current = false;
    }
  };

  useEffect(() => {
    setPin('');
    setConfirmPin('');
    setError('');
    submittingRef.current = false;
    const canBio =
      mode === 'unlock' && canBiometricUnlock && Boolean(onBiometricUnlockRef.current);
    setUnlockMethod(canBio ? 'biometric' : 'pin');
    autoAttemptedRef.current = false;

    if (!canBio || !autoPromptBiometric || isCheckingBiometric) return;

    const timerId = window.setTimeout(() => {
      if (autoAttemptedRef.current || submittingRef.current || isSubmitting || isCheckingBiometric) {
        return;
      }
      autoAttemptedRef.current = true;
      void runBiometricUnlock(true);
    }, 30);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [mode, canBiometricUnlock, autoPromptBiometric, isCheckingBiometric]);

  useEffect(() => {
    if (showBiometricPrompt) return;

    const focusInput = () => {
      pinInputRef.current?.focus({ preventScroll: true });
    };
    focusInput();
    const rafId = window.requestAnimationFrame(focusInput);
    const timerId = window.setTimeout(focusInput, 60);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [mode, showBiometricPrompt]);

  const handleBiometricClick = async () => {
    if (isSubmitting || isCheckingBiometric) return;
    await runBiometricUnlock(false);
  };

  const submitUnlock = async (targetPin: string) => {
    if (submittingRef.current || isSubmitting) return;
    submittingRef.current = true;
    setError('');
    try {
      await onUnlockPin(targetPin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PIN 확인 중 오류가 발생했습니다.');
      setPin('');
      window.setTimeout(() => {
        pinInputRef.current?.focus();
      }, 0);
    } finally {
      submittingRef.current = false;
    }
  };

  const handleMainPinChange = (value: string) => {
    const next = value.replace(/\D/g, '').slice(0, 6);
    setError('');
    setPin(next);

    if (mode === 'unlock' && next.length === 6) {
      void submitUnlock(next);
    } else if (mode === 'setup' && next.length === 6) {
      confirmInputRef.current?.focus();
    }
  };

  const handleConfirmPinChange = (value: string) => {
    setError('');
    setConfirmPin(value.replace(/\D/g, '').slice(0, 6));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isValidSixDigitPin(pin)) {
      setError('숫자 6자리 PIN 번호를 입력해 주세요.');
      return;
    }

    if (mode === 'setup') {
      if (pin !== confirmPin) {
        setError('입력한 두 PIN 번호가 일치하지 않습니다.');
        return;
      }
      try {
        await onSetupPin(pin);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'PIN 설정 중 오류가 발생했습니다.');
      }
      return;
    }

    await submitUnlock(pin);
  };

  const handleForgotPinClick = async () => {
    if (
      !window.confirm(
        'PIN을 분실하면 기존 암호화된 회선 데이터는 복구할 수 없습니다.\n저장된 회선 데이터를 모두 삭제하고 새 PIN을 설정하시겠습니까?'
      )
    ) {
      return;
    }
    setError('');
    try {
      await onResetPinData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '초기화 중 오류가 발생했습니다.');
    }
  };

  const existingTotal = existingCarrierCount + existingMvnoCount;

  return (
    <div className="w-full flex items-center justify-center">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl px-3 py-4 sm:p-5 space-y-4 shadow-xl">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto">
            {mode === 'setup' ? (
              <ShieldCheck className="w-7 h-7" />
            ) : showBiometricPrompt ? (
              <Fingerprint className="w-7 h-7 text-emerald-400" />
            ) : (
              <Lock className="w-7 h-7" />
            )}
          </div>
          {mode === 'setup' && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              회원가입 마지막 단계 · 보안 PIN 설정
            </div>
          )}
          <h2 className="text-xl font-bold text-slate-100">
            {mode === 'setup' ? '6자리 보안 PIN 설정' : '회선 매니저 잠금 해제'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            {mode === 'setup'
              ? `${userEmail ? `${userEmail} 계정의 ` : ''}회원가입을 완료하려면 6자리 보안 PIN을 설정해 주세요. 입력한 PIN으로 회선 정보가 암호화되어 저장됩니다.`
              : showBiometricPrompt
                ? `${userEmail} 계정의 잠긴 세션을 생체 인증으로 해제하세요.`
                : `${userEmail} 계정의 암호화된 회선 정보를 열람하려면 PIN 6자리를 입력하세요.`}
          </p>
        </div>

        {mode === 'setup' && existingTotal > 0 && (
          <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs text-indigo-200 leading-relaxed">
            기존 회선 데이터(일반 {existingCarrierCount}건 · 쌀먹 {existingMvnoCount}건)가
            설정하시는 6자리 PIN으로 안전하게 암호화 전환됩니다.
          </div>
        )}

        {mode === 'unlock' && noticeMessage && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium text-center">
            {error}
          </div>
        )}

        {showBiometricPrompt ? (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isSubmitting || isCheckingBiometric}
              onClick={() => void handleBiometricClick()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <Fingerprint className="w-4 h-4" />
              {isCheckingBiometric
                ? '보안 상태 확인 중...'
                : isSubmitting
                  ? '생체 인증 확인 중...'
                  : '생체 인증으로 해제'}
            </button>
            <button
              type="button"
              disabled={isSubmitting || isCheckingBiometric}
              onClick={() => {
                setError('');
                setUnlockMethod('pin');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
              PIN으로 해제
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {mode === 'setup' ? '보안 PIN (숫자 6자리)' : 'PIN 번호 6자리'}
            </label>
            <input
              ref={pinInputRef}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoFocus
              autoComplete="off"
              placeholder="••••••"
              value={pin}
              onChange={(e) => handleMainPinChange(e.target.value)}
              disabled={isSubmitting}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-3 text-center text-xl font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
            />
          </div>

          {mode === 'setup' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                보안 PIN 다시 입력
              </label>
              <input
                ref={confirmInputRef}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoComplete="off"
                placeholder="••••••"
                value={confirmPin}
                onChange={(e) => handleConfirmPinChange(e.target.value)}
                disabled={isSubmitting}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-3 text-center text-xl font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
              />
            </div>
          )}

          {mode === 'setup' && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-xs text-amber-200 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-amber-300">
                  주의: PIN 번호를 잊어버리면 복구할 수 없습니다.
                </div>
                <p className="text-[11px] text-amber-200/80 mt-0.5">
                  관리자도 PIN이나 회선 데이터를 복구해 드릴 수 없습니다. 분실 시 데이터를
                  초기화하고 다시 설정해야 합니다.
                </p>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || pin.length !== 6 || (mode === 'setup' && confirmPin.length !== 6)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            <KeyRound className="w-4 h-4" />
            {isSubmitting
              ? mode === 'setup'
                ? '회원가입 처리 중...'
                : '암호화 처리 중...'
              : mode === 'setup'
                ? 'PIN 설정 및 회원가입 완료'
                : '잠금 해제'}
          </button>

          {mode === 'unlock' && canBiometricUnlock && onBiometricUnlock && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setUnlockMethod('biometric');
                void handleBiometricClick();
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors"
            >
              <Fingerprint className="w-3.5 h-3.5" />
              생체 인증으로 해제
            </button>
          )}
        </form>
        )}

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
          {mode === 'unlock' ? (
            <button
              type="button"
              onClick={handleForgotPinClick}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-300 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              PIN 분실 시 초기화
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">{userEmail}</span>
          )}
          <button
            type="button"
            onClick={onSignOut}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {mode === 'setup' ? '가입 취소 (로그아웃)' : '로그아웃'}
          </button>
        </div>
      </div>
    </div>
  );
}
