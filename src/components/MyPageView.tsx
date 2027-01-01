import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Cloud,
  Database,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Type,
  Upload,
  User as UserIcon,
  UserX,
  ZoomIn,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BackupPayload } from '../types/line';
import { EncryptedBackupPayload, isValidSixDigitPin } from '../utils/crypto';
import { PushResetNotice, isAndroidDevice, isIosDevice } from '../services/push';
import type { PushDeviceEntry } from '../services/storage';
import {
  MOBILE_FONT_SIZE_OPTIONS,
  MobileDisplaySettings,
  MobileFontSizePreset,
  isMobileTouchDevice,
} from '../utils/mobileDisplay';
import { Modal } from './common/Modal';

export interface PendingBackupRestore {
  fileName: string;
  isEncrypted: boolean;
  rawPayload: EncryptedBackupPayload | BackupPayload;
}

interface MyPageViewProps {
  user: User | null;
  isAdmin: boolean;
  isFirestoreMode: boolean;
  isPinUnlocked: boolean;
  carrierCount: number;
  mvnoCount: number;
  appVersion: string;
  checkingUpdate: boolean;
  autoPinLockEnabled: boolean;
  biometricSupported: boolean;
  biometricEnabled: boolean;
  biometricToggling: boolean;
  pushSupported: boolean;
  pushEnabled: boolean;
  pushToggling: boolean;
  pushStatusHint?: string | null;
  pushResetNotice?: PushResetNotice | null;
  pushDevices: PushDeviceEntry[];
  pushDevicesLoading: boolean;
  deletingPushDeviceId: string | null;
  isSubmittingPinAction: boolean;
  pendingBackupRestore: PendingBackupRestore | null;
  onOpenChangePin: () => void;
  onToggleAutoPinLock: (pin?: string) => Promise<void>;
  onToggleBiometric: (pin?: string) => Promise<void>;
  onTogglePushNotifications: () => Promise<void>;
  onRefreshPushDevices: () => Promise<void>;
  onDeletePushDevice: (device: PushDeviceEntry) => Promise<void>;
  onDismissPushResetNotice?: () => void;
  onExportJSON: (pin: string) => Promise<void>;
  onImportClick: () => void;
  onConfirmRestoreBackup: (currentPin: string, backupFilePin?: string) => Promise<void>;
  onCancelRestoreBackup: () => void;
  onClearAll: (pin?: string) => Promise<void>;
  onSignOut: () => void;
  onWithdrawAccount: (pin: string) => Promise<void>;
  onCheckUpdate: () => void;
  mobileDisplaySettings: MobileDisplaySettings;
  onChangeMobileFontSize: (fontSize: MobileFontSizePreset) => void;
  onToggleMobileZoom: () => void;
}

export function MyPageView({
  user,
  isAdmin,
  isFirestoreMode,
  isPinUnlocked,
  carrierCount,
  mvnoCount,
  appVersion,
  checkingUpdate,
  autoPinLockEnabled,
  biometricSupported,
  biometricEnabled,
  biometricToggling,
  pushSupported,
  pushEnabled,
  pushToggling,
  pushStatusHint = null,
  pushResetNotice = null,
  pushDevices,
  pushDevicesLoading,
  deletingPushDeviceId,
  isSubmittingPinAction,
  pendingBackupRestore,
  onOpenChangePin,
  onToggleAutoPinLock,
  onToggleBiometric,
  onTogglePushNotifications,
  onRefreshPushDevices,
  onDeletePushDevice,
  onDismissPushResetNotice,
  onExportJSON,
  onImportClick,
  onConfirmRestoreBackup,
  onCancelRestoreBackup,
  onClearAll,
  onSignOut,
  onWithdrawAccount,
  onCheckUpdate,
  mobileDisplaySettings,
  onChangeMobileFontSize,
  onToggleMobileZoom,
}: MyPageViewProps) {
  const showMobileDisplaySection = isMobileTouchDevice();
  const withdrawFormId = useId();
  const securityConfirmFormId = useId();
  const exportPinFormId = useId();
  const restorePinFormId = useId();
  const clearAllFormId = useId();
  const securityPinInputRef = useRef<HTMLInputElement>(null);
  const exportPinInputRef = useRef<HTMLInputElement>(null);
  const restorePinInputRef = useRef<HTMLInputElement>(null);
  const restoreBackupPinInputRef = useRef<HTMLInputElement>(null);
  const clearAllPinInputRef = useRef<HTMLInputElement>(null);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawAgreed, setWithdrawAgreed] = useState(false);
  const [withdrawPin, setWithdrawPin] = useState('');
  const [withdrawError, setWithdrawError] = useState('');
  const [disableSecurityTarget, setDisableSecurityTarget] = useState<
    'autoLock' | 'biometric' | null
  >(null);
  const [securityConfirmPin, setSecurityConfirmPin] = useState('');
  const [securityConfirmError, setSecurityConfirmError] = useState('');
  const [isVerifyingSecurityPin, setIsVerifyingSecurityPin] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportPin, setExportPin] = useState('');
  const [exportError, setExportError] = useState('');
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [restorePin, setRestorePin] = useState('');
  const [restoreBackupFilePin, setRestoreBackupFilePin] = useState('');
  const [needsSeparateBackupPin, setNeedsSeparateBackupPin] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState(false);
  const [clearAllPin, setClearAllPin] = useState('');
  const [clearAllError, setClearAllError] = useState('');
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [isAndroidPushConfirmOpen, setIsAndroidPushConfirmOpen] = useState(false);

  useEffect(() => {
    if (!isWithdrawModalOpen) return;
    setWithdrawAgreed(false);
    setWithdrawPin('');
    setWithdrawError('');
  }, [isWithdrawModalOpen]);

  useEffect(() => {
    if (!disableSecurityTarget) return;
    setSecurityConfirmPin('');
    setSecurityConfirmError('');
    const timer = window.setTimeout(() => {
      securityPinInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [disableSecurityTarget]);

  useEffect(() => {
    if (!isExportModalOpen) return;
    setExportPin('');
    setExportError('');
    const timer = window.setTimeout(() => {
      exportPinInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isExportModalOpen]);

  useEffect(() => {
    if (!pendingBackupRestore) return;
    setRestorePin('');
    setRestoreBackupFilePin('');
    setNeedsSeparateBackupPin(false);
    setRestoreError('');
    const timer = window.setTimeout(() => {
      restorePinInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [pendingBackupRestore]);

  useEffect(() => {
    if (!isClearAllModalOpen) return;
    setClearAllPin('');
    setClearAllError('');
    if (!isFirestoreMode) return;
    const timer = window.setTimeout(() => {
      clearAllPinInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isClearAllModalOpen, isFirestoreMode]);

  const handleClearAllSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClearingAll) return;
    setClearAllError('');

    if (isFirestoreMode && !isValidSixDigitPin(clearAllPin)) {
      setClearAllError('현재 사용 중인 6자리 PIN 번호를 입력해 주세요.');
      return;
    }

    setIsClearingAll(true);
    try {
      await onClearAll(isFirestoreMode ? clearAllPin : undefined);
      setIsClearAllModalOpen(false);
    } catch (err) {
      setClearAllPin('');
      setClearAllError(
        err instanceof Error ? err.message : '전체 데이터 삭제 중 오류가 발생했습니다.'
      );
      window.setTimeout(() => {
        clearAllPinInputRef.current?.focus();
      }, 30);
    } finally {
      setIsClearingAll(false);
    }
  };

  const handleExportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExportingBackup) return;
    setExportError('');

    if (!isValidSixDigitPin(exportPin)) {
      setExportError('숫자 6자리 PIN 번호를 입력해 주세요.');
      return;
    }

    setIsExportingBackup(true);
    try {
      await onExportJSON(exportPin);
      setIsExportModalOpen(false);
    } catch (err) {
      setExportPin('');
      setExportError(
        err instanceof Error ? err.message : '암호화 백업 생성 중 오류가 발생했습니다.'
      );
      window.setTimeout(() => {
        exportPinInputRef.current?.focus();
      }, 30);
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingBackupRestore || isRestoringBackup) return;
    setRestoreError('');

    if (!isValidSixDigitPin(restorePin)) {
      setRestoreError('현재 6자리 PIN 번호를 입력해 주세요.');
      return;
    }
    if (needsSeparateBackupPin && !isValidSixDigitPin(restoreBackupFilePin)) {
      setRestoreError('백업 파일 암호화 당시의 6자리 PIN 번호를 입력해 주세요.');
      return;
    }

    setIsRestoringBackup(true);
    try {
      await onConfirmRestoreBackup(
        restorePin,
        needsSeparateBackupPin ? restoreBackupFilePin : undefined
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '백업 복원 중 오류가 발생했습니다.';
      if (msg.startsWith('SEPARATE_BACKUP_PIN_REQUIRED:')) {
        setNeedsSeparateBackupPin(true);
        setRestoreBackupFilePin('');
        setRestoreError(msg.slice('SEPARATE_BACKUP_PIN_REQUIRED:'.length));
        window.setTimeout(() => {
          restoreBackupPinInputRef.current?.focus();
        }, 30);
      } else {
        if (needsSeparateBackupPin) {
          setRestoreBackupFilePin('');
          window.setTimeout(() => {
            restoreBackupPinInputRef.current?.focus();
          }, 30);
        } else {
          setRestorePin('');
          window.setTimeout(() => {
            restorePinInputRef.current?.focus();
          }, 30);
        }
        setRestoreError(msg);
      }
    } finally {
      setIsRestoringBackup(false);
    }
  };

  const handleSecurityDisableSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disableSecurityTarget || isVerifyingSecurityPin) return;
    setSecurityConfirmError('');

    if (!isValidSixDigitPin(securityConfirmPin)) {
      setSecurityConfirmError('현재 사용 중인 6자리 PIN 번호를 입력해 주세요.');
      return;
    }

    setIsVerifyingSecurityPin(true);
    try {
      if (disableSecurityTarget === 'autoLock') {
        await onToggleAutoPinLock(securityConfirmPin);
      } else {
        await onToggleBiometric(securityConfirmPin);
      }
      setDisableSecurityTarget(null);
    } catch (err) {
      setSecurityConfirmPin('');
      setSecurityConfirmError(
        err instanceof Error ? err.message : 'PIN 번호 확인 중 오류가 발생했습니다.'
      );
      window.setTimeout(() => {
        securityPinInputRef.current?.focus();
      }, 30);
    } finally {
      setIsVerifyingSecurityPin(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError('');

    if (!withdrawAgreed) {
      setWithdrawError('모든 데이터 즉시 삭제 및 복구 불가 안내에 동의해 주세요.');
      return;
    }
    if (!isValidSixDigitPin(withdrawPin)) {
      setWithdrawError('현재 사용 중인 6자리 PIN 번호를 입력해 주세요.');
      return;
    }

    try {
      await onWithdrawAccount(withdrawPin);
      setIsWithdrawModalOpen(false);
    } catch (err) {
      setWithdrawPin('');
      setWithdrawError(
        err instanceof Error ? err.message : '회원탈퇴 처리 중 오류가 발생했습니다.'
      );
    }
  };

  return (
    <div className="w-full space-y-3.5">
      {/* 상단 헤더 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <UserIcon className="w-5 h-5 text-indigo-400" />
            마이페이지
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            계정 정보, 보안 잠금 설정 및 데이터 백업·관리를 한곳에서 관리합니다.
          </p>
        </div>
        <button
          type="button"
          disabled={checkingUpdate}
          onClick={onCheckUpdate}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold hover:bg-slate-700 disabled:opacity-50 transition-colors self-start sm:self-auto"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
          <span className="font-mono">v{appVersion}</span>
          <span>업데이트 확인</span>
        </button>
      </div>

      {/* 계정 정보 요약 카드 */}
      <section className="bg-slate-900 rounded-2xl border border-slate-800 px-2.5 py-3 sm:p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {user ? (
            <div className="flex items-center gap-3.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || '프로필'}
                  className="w-12 h-12 rounded-full border border-slate-700 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-base font-bold shrink-0">
                  {(user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-bold text-slate-100 truncate">
                    {user.displayName || 'Google 사용자'}
                  </span>
                </div>
                <div className="text-xs text-slate-300 truncate">{user.email}</div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Cloud Firestore (users/{user.uid.slice(0, 8)}...) 동기화 중
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="text-sm font-bold text-slate-100">로컬 브라우저 저장 모드</div>
              <p className="text-xs text-slate-400">
                현재 브라우저 localStorage에 회선 데이터가 저장되고 있습니다.
              </p>
            </div>
          )}

          {user && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                로그아웃
              </button>
              {!isAdmin && isFirestoreMode && (
                <button
                  type="button"
                  disabled={isSubmittingPinAction}
                  onClick={() => setIsWithdrawModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/10 border border-rose-500/25 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition-colors"
                >
                  <UserX className="w-3.5 h-3.5" />
                  회원탈퇴
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 보안 관리 + 데이터 관리 2열 그리드 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 items-stretch">
        {/* 보안 관리 섹션 */}
        <section className="bg-slate-900 rounded-2xl border border-slate-800 px-2.5 py-3 sm:p-4 shadow-sm flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-100">보안 관리</h3>
                <p className="text-[11px] sm:text-xs text-slate-400">
                  6자리 PIN 변경, 자동 잠금 및 생체 인증 잠금 해제를 설정합니다.
                </p>
              </div>
            </div>

            {isFirestoreMode && user && isPinUnlocked ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onOpenChangePin}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500/40 hover:bg-slate-800/70 transition-colors text-left"
                >
                  <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-slate-100">
                      PIN 변경
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      6자리 보안 PIN 재설정 및 저장 데이터 재암호화
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPinLockEnabled}
                  disabled={isVerifyingSecurityPin}
                  onClick={() => {
                    if (autoPinLockEnabled) {
                      setDisableSecurityTarget('autoLock');
                    } else {
                      void onToggleAutoPinLock();
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:bg-slate-800/60 disabled:opacity-50 transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-100">
                        10분 미사용 자동 잠금
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {autoPinLockEnabled
                          ? '10분 이상 활동이 없으면 자동으로 잠금 전환 (켜짐)'
                          : '자동 잠금 꺼짐 — 앱 즉시 잠금 버튼으로만 잠금 (기본값)'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      autoPinLockEnabled ? 'bg-indigo-600' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        autoPinLockEnabled ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={biometricEnabled && biometricSupported}
                  disabled={!biometricSupported || biometricToggling || isVerifyingSecurityPin}
                  onClick={() => {
                    if (biometricEnabled) {
                      setDisableSecurityTarget('biometric');
                    } else {
                      void onToggleBiometric();
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:bg-slate-800/60 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0">
                      <Fingerprint className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-100">
                        생체 인증 잠금 해제
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {!biometricSupported
                          ? '이 기기 또는 브라우저에서는 플랫폼 생체 인증을 지원하지 않습니다.'
                          : biometricToggling
                            ? '생체 인증 등록 확인 중...'
                            : biometricEnabled
                              ? '10분 자동·앱 즉시 잠금 시 Face ID / 지문 사용 (켜짐)'
                              : 'Face ID / 지문으로 간편하게 잠금 해제 (꺼짐)'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      biometricEnabled && biometricSupported ? 'bg-emerald-600' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        biometricEnabled && biometricSupported
                          ? 'translate-x-4.5'
                          : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={pushEnabled && pushSupported}
                  disabled={!pushSupported || pushToggling}
                  onClick={() => {
                    if (isAndroidDevice() && !pushEnabled) {
                      setIsAndroidPushConfirmOpen(true);
                      return;
                    }
                    void onTogglePushNotifications();
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:bg-slate-800/60 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400 shrink-0">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-100">
                        백그라운드 푸시 알림
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {pushStatusHint
                          ? pushStatusHint
                          : pushToggling
                            ? '푸시 알림 설정 적용 중...'
                            : pushEnabled
                              ? '앱이 닫혀 있어도 비식별 일정 요약 푸시 수신 (켜짐)'
                              : '개인정보 없이 일정 요약 및 안내 백그라운드 푸시 받기 (꺼짐)'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      pushEnabled && pushSupported ? 'bg-sky-600' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        pushEnabled && pushSupported ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>

                {isAndroidDevice() && (
                  <p className="px-1 text-[11px] text-amber-300/90 leading-relaxed">
                    * 주의: Chrome 브라우저나 Chrome 브라우저로 설치한 앱만 가능하며, 설정에서
                    Chrome 또는 회선 매니저 앱의 알림을 허용해야 합니다.
                  </p>
                )}

                {/* 푸시 알림 등록 기기 목록 */}
                <div className="px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-slate-200 truncate">
                        푸시 알림 등록 기기
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/25 shrink-0">
                        {pushDevices.length}대
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={pushDevicesLoading}
                      onClick={() => void onRefreshPushDevices()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-50 transition-colors shrink-0"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${pushDevicesLoading ? 'animate-spin' : ''}`}
                      />
                      새로고침
                    </button>
                  </div>

                  {pushDevicesLoading && pushDevices.length === 0 ? (
                    <p className="text-[11px] text-slate-500 py-1.5">
                      등록된 기기 목록을 불러오는 중입니다...
                    </p>
                  ) : pushDevices.length === 0 ? (
                    <p className="text-[11px] text-slate-500 py-1.5">
                      현재 등록된 푸시 알림 기기가 없습니다.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-800/80">
                      {pushDevices.map((device) => {
                        const isPc = device.platform === 'PC';
                        const isDeleting = deletingPushDeviceId === device.id;
                        const updatedLabel = (() => {
                          if (!device.updatedAt) return '등록 시각 미확인';
                          const d = new Date(device.updatedAt);
                          if (Number.isNaN(d.getTime())) return '등록 시각 미확인';
                          const yyyy = d.getFullYear();
                          const mm = String(d.getMonth() + 1).padStart(2, '0');
                          const dd = String(d.getDate()).padStart(2, '0');
                          const hh = String(d.getHours()).padStart(2, '0');
                          const min = String(d.getMinutes()).padStart(2, '0');
                          return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
                        })();
                        return (
                          <li
                            key={device.id}
                            className="py-2 first:pt-1 last:pb-0.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 shrink-0">
                                {isPc ? (
                                  <Monitor className="w-3.5 h-3.5" />
                                ) : (
                                  <Smartphone className="w-3.5 h-3.5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-medium text-slate-200 truncate">
                                    {device.deviceLabel}
                                  </span>
                                  {device.isCurrentDevice && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                                      현재 기기
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono truncate">
                                  최근 등록 {updatedLabel} · ID {device.id.slice(0, 8)}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={Boolean(deletingPushDeviceId)}
                              onClick={() => void onDeletePushDevice(device)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-rose-500/10 text-rose-300 border border-rose-500/25 hover:bg-rose-500/20 disabled:opacity-50 transition-colors shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              {isDeleting ? '삭제 중' : '삭제'}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {!pushEnabled && pushResetNotice && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-bold text-amber-200">
                          푸시 알림 토큰이 삭제·만료되어 재설정이 필요합니다
                        </div>
                        <p className="text-[11px] text-amber-200/85 leading-relaxed">
                          {pushResetNotice.reason}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap pl-6">
                      {pushSupported && (
                        <button
                          type="button"
                          disabled={pushToggling}
                          onClick={() => {
                            if (isAndroidDevice()) {
                              setIsAndroidPushConfirmOpen(true);
                              return;
                            }
                            void onTogglePushNotifications();
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          푸시 알림 다시 켜기
                        </button>
                      )}
                      {onDismissPushResetNotice && (
                        <button
                          type="button"
                          onClick={onDismissPushResetNotice}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                        >
                          닫기
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {!pushEnabled && pushStatusHint && !isIosDevice() && !isAndroidDevice() && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-2">
                    <p className="text-[11px] text-amber-200/90 leading-relaxed">
                      브라우저 사이트 알림 권한을 허용한 뒤 아래 버튼으로 다시 확인해 주세요.
                    </p>
                    {pushSupported && (
                      <button
                        type="button"
                        disabled={pushToggling}
                        onClick={() => void onTogglePushNotifications()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-500/30 disabled:opacity-50 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        권한 다시 확인 및 켜기
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="px-2.5 py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400 leading-relaxed">
                Google 로그인 및 Firebase 연동 상태에서 6자리 보안 PIN과 생체 인증 잠금 해제
                기능을 사용할 수 있습니다.
              </div>
            )}
          </div>
        </section>

        {/* 모바일 화면 설정 (모바일 기기에서 데이터 백업 관리 위쪽에 표시) */}
        {showMobileDisplaySection && (
          <section className="xl:order-3 xl:col-span-2 bg-slate-900 rounded-2xl border border-slate-800 px-2.5 py-3 sm:p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-100">모바일 화면 설정</h3>
                <p className="text-[11px] sm:text-xs text-slate-400">
                  현재 모바일 기기의 글자 크기와 핀치 확대를 설정합니다.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {/* 폰트 크기 설정 */}
              <div className="px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
                      <Type className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-100">
                        폰트 크기
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        앱 전체 글자 크기를 선택합니다.
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    미리보기: 010-1234-5678 · 33,000원
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="폰트 크기">
                  {MOBILE_FONT_SIZE_OPTIONS.map((opt) => {
                    const selected = mobileDisplaySettings.fontSize === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onChangeMobileFontSize(opt.value)}
                        className={`px-2 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                          selected
                            ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                            : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 화면 확대 허용 스위치 */}
              <button
                type="button"
                role="switch"
                aria-checked={mobileDisplaySettings.allowZoom}
                onClick={onToggleMobileZoom}
                className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:bg-slate-800/60 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400 shrink-0">
                    <ZoomIn className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-slate-100">
                      화면 확대 허용
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      {mobileDisplaySettings.allowZoom
                        ? '두 손가락 핀치로 화면 확대·축소가 가능합니다 (켜짐)'
                        : '화면 크기 고정 — 실수 확대 방지 (꺼짐)'}
                    </div>
                  </div>
                </div>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    mobileDisplaySettings.allowZoom ? 'bg-sky-600' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      mobileDisplaySettings.allowZoom ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>
          </section>
        )}

        {/* 데이터 관리 섹션 */}
        <section className="xl:order-2 bg-slate-900 rounded-2xl border border-slate-800 px-2.5 py-3 sm:p-4 shadow-sm flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-sky-500/15 text-sky-400">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-100">
                    데이터 백업 및 관리
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400">
                    등록된 회선 데이터를 JSON 파일로 백업·복원하거나 초기화합니다.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 font-medium">
                일반 {carrierCount}건 · 쌀먹 {mvnoCount}건
              </span>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setIsExportModalOpen(true)}
                className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/70 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-slate-800 text-slate-200 shrink-0">
                    <Download className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-slate-100">
                      데이터 내보내기 (PIN 암호화 백업)
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      6자리 PIN 확인 후 회선 데이터를 PIN으로 암호화해 저장합니다.
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onImportClick}
                className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/70 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-slate-800 text-slate-200 shrink-0">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-slate-100">
                      데이터 가져오기 (JSON 복원)
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      6자리 PIN 확인 후 암호화(또는 기존) 백업 파일을 복원합니다.
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsClearAllModalOpen(true)}
                className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 hover:bg-rose-500/20 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-rose-500/20 text-rose-400 shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-rose-300">
                      전체 회선 데이터 삭제
                    </div>
                    <div className="text-[11px] text-rose-300/75 mt-0.5">
                      {isFirestoreMode
                        ? '6자리 PIN 확인 후 등록된 모든 일반·쌀먹 회선 데이터를 삭제합니다. (복구 불가)'
                        : '등록된 모든 일반·쌀먹 회선 데이터를 삭제합니다. (복구 불가)'}
                    </div>
                  </div>
                </div>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* 회원탈퇴 확인 모달 (동의 체크 + 6자리 PIN 확인) */}
      <Modal
        isOpen={isWithdrawModalOpen}
        onClose={() => {
          if (!isSubmittingPinAction) {
            setIsWithdrawModalOpen(false);
          }
        }}
        title="회원탈퇴 확인"
        subtitle="탈퇴 시 저장된 모든 회선 데이터와 보안 PIN이 즉시 삭제됩니다."
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSubmittingPinAction}
              onClick={() => setIsWithdrawModalOpen(false)}
              className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              취소
            </button>
            <button
              type="submit"
              form={withdrawFormId}
              disabled={
                isSubmittingPinAction || !withdrawAgreed || withdrawPin.length !== 6
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <UserX className="w-4 h-4" />
              {isSubmittingPinAction ? '탈퇴 처리 중...' : '최종 회원탈퇴'}
            </button>
          </div>
        }
      >
        <form id={withdrawFormId} onSubmit={handleWithdrawSubmit} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-200 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-rose-300">
                모든 회선 및 설정 데이터가 즉시 삭제됩니다.
              </div>
              <p className="text-[11px] text-rose-200/80 mt-0.5">
                일반 약정 회선, 쌀먹 회선, 6자리 PIN 설정, 버그 제보 내역이 영구 삭제되며
                어떠한 방법으로도 복구할 수 없습니다.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={withdrawAgreed}
              disabled={isSubmittingPinAction}
              onChange={(e) => {
                setWithdrawAgreed(e.target.checked);
                setWithdrawError('');
              }}
              className="w-4 h-4 mt-0.5 rounded border-slate-600 bg-slate-900 accent-rose-500 shrink-0 cursor-pointer"
            />
            <span className="text-xs text-slate-200 leading-relaxed">
              회원탈퇴 시 모든 데이터가 즉시 삭제되며 복구할 수 없음을 확인하고 동의합니다.
            </span>
          </label>

          {withdrawError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium text-center">
              {withdrawError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              본인 확인용 6자리 보안 PIN 입력
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="off"
              placeholder="••••••"
              value={withdrawPin}
              disabled={isSubmittingPinAction}
              onChange={(e) => {
                setWithdrawError('');
                setWithdrawPin(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-60"
            />
          </div>
        </form>
      </Modal>

      {/* 보안 설정(자동 잠금 / 생체 인증) 해제 시 PIN 확인 모달 */}
      <Modal
        isOpen={disableSecurityTarget !== null}
        onClose={() => {
          if (!isVerifyingSecurityPin) {
            setDisableSecurityTarget(null);
          }
        }}
        title={
          disableSecurityTarget === 'biometric'
            ? '생체 인증 잠금 해제 끄기'
            : '10분 미사용 자동 잠금 해제'
        }
        subtitle="보안 잠금 설정을 해제하려면 현재 6자리 보안 PIN을 입력해 주세요."
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isVerifyingSecurityPin}
              onClick={() => setDisableSecurityTarget(null)}
              className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              취소
            </button>
            <button
              type="submit"
              form={securityConfirmFormId}
              disabled={isVerifyingSecurityPin || securityConfirmPin.length !== 6}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              {isVerifyingSecurityPin ? 'PIN 확인 중...' : '확인 후 해제'}
            </button>
          </div>
        }
      >
        <form
          id={securityConfirmFormId}
          onSubmit={handleSecurityDisableSubmit}
          className="space-y-4"
        >
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
            <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              {disableSecurityTarget === 'biometric' ? (
                <>
                  <div className="font-semibold text-amber-300">
                    생체 인증 잠금 해제를 비활성화합니다.
                  </div>
                  <p className="text-[11px] text-amber-200/80 mt-0.5">
                    이 기기에 등록된 생체 인증 정보가 삭제되며, 이후 잠금 해제 시 6자리 PIN
                    입력이 필요합니다.
                  </p>
                </>
              ) : (
                <>
                  <div className="font-semibold text-amber-300">
                    10분 미사용 자동 잠금을 비활성화합니다.
                  </div>
                  <p className="text-[11px] text-amber-200/80 mt-0.5">
                    장시간 사용하지 않아도 자동으로 잠금 화면으로 전환되지 않으며, 앱 즉시 잠금
                    버튼을 누른 경우에만 잠깁니다.
                  </p>
                </>
              )}
            </div>
          </div>

          {securityConfirmError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium text-center">
              {securityConfirmError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              현재 6자리 보안 PIN 입력
            </label>
            <input
              ref={securityPinInputRef}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="off"
              placeholder="••••••"
              value={securityConfirmPin}
              disabled={isVerifyingSecurityPin}
              onChange={(e) => {
                setSecurityConfirmError('');
                setSecurityConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
            />
          </div>
        </form>
      </Modal>

      {/* 데이터 백업 시 PIN 확인 및 암호화 모달 */}
      <Modal
        isOpen={isExportModalOpen}
        onClose={() => {
          if (!isExportingBackup) {
            setIsExportModalOpen(false);
          }
        }}
        title="PIN 암호화 백업 생성"
        subtitle={
          isFirestoreMode
            ? '현재 6자리 보안 PIN 확인 후 백업 파일을 암호화하여 저장합니다.'
            : '백업 파일 암호화에 사용할 6자리 PIN 번호를 입력해 주세요.'
        }
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isExportingBackup}
              onClick={() => setIsExportModalOpen(false)}
              className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              취소
            </button>
            <button
              type="submit"
              form={exportPinFormId}
              disabled={isExportingBackup || exportPin.length !== 6}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <Download className="w-4 h-4" />
              {isExportingBackup ? '암호화 중...' : '확인 후 백업 다운로드'}
            </button>
          </div>
        }
      >
        <form id={exportPinFormId} onSubmit={handleExportSubmit} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-start gap-2.5 text-xs text-indigo-200 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-indigo-300">
                백업 파일도 6자리 PIN으로 암호화됩니다.
              </div>
              <p className="text-[11px] text-indigo-200/80 mt-0.5">
                내보내는 JSON 파일은 입력한 6자리 PIN으로 암호화되며, 추후 복구 시에도 동일한 PIN
                확인이 필요합니다.
              </p>
            </div>
          </div>

          {exportError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium text-center">
              {exportError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {isFirestoreMode ? '현재 6자리 보안 PIN 입력' : '암호화용 6자리 PIN 입력'}
            </label>
            <input
              ref={exportPinInputRef}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="off"
              placeholder="••••••"
              value={exportPin}
              disabled={isExportingBackup}
              onChange={(e) => {
                setExportError('');
                setExportPin(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
            />
          </div>
        </form>
      </Modal>

      {/* 데이터 복구 시 PIN 확인 및 복호화 모달 */}
      <Modal
        isOpen={pendingBackupRestore !== null}
        onClose={() => {
          if (!isRestoringBackup) {
            onCancelRestoreBackup();
          }
        }}
        title="백업 데이터 복원 확인"
        subtitle="데이터를 덮어쓰기 전에 6자리 PIN 번호 확인을 진행합니다."
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isRestoringBackup}
              onClick={onCancelRestoreBackup}
              className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              취소
            </button>
            <button
              type="submit"
              form={restorePinFormId}
              disabled={
                isRestoringBackup ||
                restorePin.length !== 6 ||
                (needsSeparateBackupPin && restoreBackupFilePin.length !== 6)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <Upload className="w-4 h-4" />
              {isRestoringBackup ? '복원 중...' : 'PIN 확인 후 복원'}
            </button>
          </div>
        }
      >
        <form id={restorePinFormId} onSubmit={handleRestoreSubmit} className="space-y-4">
          {pendingBackupRestore && (
            <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/25 flex items-start gap-2.5 text-xs text-sky-200 leading-relaxed">
              <Database className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-semibold text-sky-300 truncate">
                  {pendingBackupRestore.fileName}
                </div>
                <p className="text-[11px] text-sky-200/80 mt-0.5">
                  {pendingBackupRestore.isEncrypted
                    ? 'PIN으로 암호화된 백업 파일입니다. 복원 시 현재 회선 데이터가 백업 내용으로 대체됩니다.'
                    : '기존 JSON 백업 파일입니다. PIN 확인 후 현재 회선 데이터가 백업 내용으로 대체됩니다.'}
                </p>
              </div>
            </div>
          )}

          {restoreError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium text-center leading-relaxed">
              {restoreError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {isFirestoreMode
                ? '현재 계정 6자리 보안 PIN 입력'
                : '백업 파일 복호화용 6자리 PIN 입력'}
            </label>
            <input
              ref={restorePinInputRef}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="off"
              placeholder="••••••"
              value={restorePin}
              disabled={isRestoringBackup}
              onChange={(e) => {
                setRestoreError('');
                setRestorePin(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
            />
          </div>

          {needsSeparateBackupPin && (
            <div>
              <label className="block text-xs font-medium text-amber-300 mb-1.5">
                백업 파일 암호화 당시의 6자리 PIN 입력
              </label>
              <input
                ref={restoreBackupPinInputRef}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoComplete="off"
                placeholder="••••••"
                value={restoreBackupFilePin}
                disabled={isRestoringBackup}
                onChange={(e) => {
                  setRestoreError('');
                  setRestoreBackupFilePin(e.target.value.replace(/\D/g, '').slice(0, 6));
                }}
                className="w-full rounded-xl border border-amber-500/40 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
              />
            </div>
          )}
        </form>
      </Modal>

      {/* 전체 회선 데이터 삭제 시 PIN 확인 모달 */}
      <Modal
        isOpen={isClearAllModalOpen}
        onClose={() => {
          if (!isClearingAll) {
            setIsClearAllModalOpen(false);
          }
        }}
        title="전체 회선 데이터 삭제 확인"
        subtitle={
          isFirestoreMode
            ? '모든 회선 데이터를 삭제하려면 현재 6자리 보안 PIN을 입력해 주세요.'
            : '등록된 모든 일반·쌀먹 회선 데이터를 삭제하고 빈 상태로 만듭니다.'
        }
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isClearingAll}
              onClick={() => setIsClearAllModalOpen(false)}
              className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              취소
            </button>
            <button
              type="submit"
              form={clearAllFormId}
              disabled={isClearingAll || (isFirestoreMode && clearAllPin.length !== 6)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <Trash2 className="w-4 h-4" />
              {isClearingAll ? '삭제 중...' : '확인 후 전체 삭제'}
            </button>
          </div>
        }
      >
        <form id={clearAllFormId} onSubmit={handleClearAllSubmit} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-200 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-rose-300">
                모든 일반·쌀먹 회선 데이터가 삭제됩니다.
              </div>
              <p className="text-[11px] text-rose-200/80 mt-0.5">
                현재 저장된 일반 약정 회선 {carrierCount}건과 쌀먹 회선 {mvnoCount}건이 모두
                삭제되며 되돌릴 수 없습니다. 필요하면 먼저 암호화 백업을 저장해 주세요.
              </p>
            </div>
          </div>

          {clearAllError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium text-center">
              {clearAllError}
            </div>
          )}

          {isFirestoreMode && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                현재 6자리 보안 PIN 입력
              </label>
              <input
                ref={clearAllPinInputRef}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoComplete="off"
                placeholder="••••••"
                value={clearAllPin}
                disabled={isClearingAll}
                onChange={(e) => {
                  setClearAllError('');
                  setClearAllPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-60"
              />
            </div>
          )}
        </form>
      </Modal>

      <Modal
        isOpen={isAndroidPushConfirmOpen}
        onClose={() => setIsAndroidPushConfirmOpen(false)}
        title="푸시 알림 이용 안내"
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAndroidPushConfirmOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
            >
              취소
            </button>
            <button
              type="button"
              disabled={pushToggling}
              onClick={() => {
                setIsAndroidPushConfirmOpen(false);
                void onTogglePushNotifications();
              }}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 transition-colors"
            >
              확인하고 켜기
            </button>
          </div>
        }
      >
        <div className="space-y-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
          <p>
            • <strong className="text-slate-100">Chrome 브라우저</strong> 또는{' '}
            <strong className="text-slate-100">Chrome에서 설치한 회선 매니저 앱</strong>에서만
            푸시 알림이 동작합니다. (삼성 인터넷 설치 앱 불가)
          </p>
          <p>
            • 스마트폰 설정에서 <strong className="text-slate-100">Chrome</strong> 또는{' '}
            <strong className="text-slate-100">회선 관리자</strong> 앱의 알림을 허용해 주세요.
          </p>
        </div>
      </Modal>
    </div>
  );
}
