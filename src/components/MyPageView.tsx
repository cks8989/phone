import {
  Cloud,
  Database,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
  UserX,
} from 'lucide-react';
import type { User } from 'firebase/auth';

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
  isSubmittingPinAction: boolean;
  onOpenChangePin: () => void;
  onLockSession: () => void;
  onToggleAutoPinLock: () => void;
  onToggleBiometric: () => Promise<void>;
  onExportJSON: () => Promise<void>;
  onImportClick: () => void;
  onClearAll: () => Promise<void>;
  onSignOut: () => void;
  onWithdrawAccount: () => Promise<void>;
  onCheckUpdate: () => void;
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
  isSubmittingPinAction,
  onOpenChangePin,
  onLockSession,
  onToggleAutoPinLock,
  onToggleBiometric,
  onExportJSON,
  onImportClick,
  onClearAll,
  onSignOut,
  onWithdrawAccount,
  onCheckUpdate,
}: MyPageViewProps) {
  return (
    <div className="w-full space-y-5">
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
      <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    <ShieldCheck className="w-3 h-3" />
                    6자리 PIN 종단간 암호화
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
                  onClick={() => void onWithdrawAccount()}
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
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        {/* 보안 관리 섹션 */}
        <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-100">보안 관리</h3>
                  <p className="text-[11px] sm:text-xs text-slate-400">
                    6자리 PIN 변경, 즉시 잠금, 자동 잠금 및 생체 인증을 설정합니다.
                  </p>
                </div>
              </div>
            </div>

            {isFirestoreMode && user && isPinUnlocked ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenChangePin}
                    className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500/40 hover:bg-slate-800/70 transition-colors text-left"
                  >
                    <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-100">
                        PIN 변경
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        6자리 보안 PIN 재설정
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onLockSession}
                    className="flex items-center gap-3 p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 hover:bg-indigo-500/20 transition-colors text-left"
                  >
                    <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-300 shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-indigo-200">
                        PIN 잠금
                      </div>
                      <div className="text-[11px] text-indigo-300/80 mt-0.5">
                        현재 세션 즉시 잠그기
                      </div>
                    </div>
                  </button>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPinLockEnabled}
                  onClick={onToggleAutoPinLock}
                  className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:bg-slate-800/60 transition-colors text-left"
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
                          : '자동 잠금 꺼짐 — 즉시 잠금 버튼으로만 잠금 (기본값)'}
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
                  disabled={!biometricSupported || biometricToggling}
                  onClick={() => void onToggleBiometric()}
                  className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:bg-slate-800/60 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-left"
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
                              ? '10분 자동·즉시 잠금 시 Face ID / 지문 사용 (켜짐)'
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
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400 leading-relaxed">
                Google 로그인 및 Firebase 연동 상태에서 6자리 보안 PIN과 생체 인증 잠금 해제
                기능을 사용할 수 있습니다.
              </div>
            )}
          </div>
        </section>

        {/* 데이터 관리 섹션 */}
        <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-4">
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
                onClick={() => void onExportJSON()}
                className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/70 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-slate-800 text-slate-200 shrink-0">
                    <Download className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-slate-100">
                      데이터 내보내기 (JSON 백업)
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      일반 약정 회선과 쌀먹 회선 전체를 JSON 파일로 다운로드합니다.
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onImportClick}
                className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/70 transition-colors text-left"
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
                      백업해 둔 JSON 파일을 불러와 현재 계정 데이터를 복원합니다.
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void onClearAll()}
                className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 hover:bg-rose-500/20 transition-colors text-left"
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
                      등록된 모든 일반·쌀먹 회선 데이터를 삭제합니다. (복구 불가)
                    </div>
                  </div>
                </div>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
