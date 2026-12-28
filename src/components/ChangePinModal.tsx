import React, { useEffect, useId, useState } from 'react';
import { AlertTriangle, KeyRound } from 'lucide-react';
import { isValidSixDigitPin } from '../utils/crypto';
import { Modal } from './common/Modal';

interface ChangePinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReopen?: () => void;
  onChangePin: (currentPin: string, newPin: string) => Promise<void>;
}

export function ChangePinModal({
  isOpen,
  onClose,
  onReopen,
  onChangePin,
}: ChangePinModalProps) {
  const formId = useId();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setError('');
    setSubmitting(false);
  }, [isOpen]);

  const handleDigitChange = (val: string, setter: (v: string) => void) => {
    setError('');
    setter(val.replace(/\D/g, '').slice(0, 6));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isValidSixDigitPin(currentPin)) {
      setError('현재 PIN 번호 6자리를 입력해 주세요.');
      return;
    }
    if (!isValidSixDigitPin(newPin)) {
      setError('새 PIN 번호는 숫자 6자리로 입력해 주세요.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('새 PIN 번호 두 칸이 일치하지 않습니다.');
      return;
    }
    if (currentPin === newPin) {
      setError('현재 사용 중인 PIN과 다른 번호를 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      await onChangePin(currentPin, newPin);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PIN 변경 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      historyId="change-pin-modal"
      onReopen={onReopen}
      title="보안 PIN 번호 변경"
      subtitle="6자리 보안 PIN을 변경하고 저장된 회선 데이터를 새 키로 다시 암호화합니다."
      maxWidthClass="max-w-md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2.5 sm:py-2 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors"
          >
            취소
          </button>
          <button
            type="submit"
            form={formId}
            disabled={
              submitting ||
              currentPin.length !== 6 ||
              newPin.length !== 6 ||
              confirmPin.length !== 6
            }
            className="inline-flex items-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 transition-colors shadow-sm"
          >
            <KeyRound className="w-4 h-4" />
            {submitting ? '재암호화 중...' : 'PIN 변경 저장'}
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-xs text-amber-200 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-amber-300">
              주의: 변경한 PIN 번호를 잊어버리면 복구할 수 없습니다.
            </div>
            <p className="text-[11px] text-amber-200/80 mt-0.5">
              관리자도 분실한 PIN이나 데이터를 복구할 수 없습니다. 다른 기기에서 이용
              중이었다면 새 PIN으로 다시 잠금 해제해야 합니다.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium text-center">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            현재 PIN 번호 (6자리)
          </label>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoFocus
            autoComplete="off"
            placeholder="••••••"
            value={currentPin}
            onChange={(e) => handleDigitChange(e.target.value, setCurrentPin)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            새 PIN 번호 (숫자 6자리)
          </label>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete="off"
            placeholder="••••••"
            value={newPin}
            onChange={(e) => handleDigitChange(e.target.value, setNewPin)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            새 PIN 번호 다시 입력
          </label>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete="off"
            placeholder="••••••"
            value={confirmPin}
            onChange={(e) => handleDigitChange(e.target.value, setConfirmPin)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-600 px-4 py-2.5 text-center text-lg font-mono tracking-[0.55em] focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </form>
    </Modal>
  );
}
