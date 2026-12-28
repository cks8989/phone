import React, { useId, useState } from 'react';
import { FirebaseOptions } from 'firebase/app';
import { AlertCircle, CheckCircle2, Cloud, KeyRound, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { readLocalFirebaseConfig } from '../services/firebase';
import { Modal } from './common/Modal';

interface FirebaseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReopen?: () => void;
}

function parseConfigSnippet(raw: string): FirebaseOptions | null {
  const keys = [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
  ] as const;

  const parsed: Record<string, string> = {};
  for (const key of keys) {
    const regex = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`);
    const match = raw.match(regex);
    if (match?.[1]) {
      parsed[key] = match[1].trim();
    }
  }

  if (!parsed.apiKey || !parsed.authDomain || !parsed.projectId) {
    return null;
  }

  return parsed as FirebaseOptions;
}

const inputClass =
  'w-full rounded-xl border border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function FirebaseConfigModal({
  isOpen,
  onClose,
  onReopen,
}: FirebaseConfigModalProps) {
  const formId = useId();
  const { configSource, saveConfigAndReload, resetLocalConfig } = useAuth();
  const existing = readLocalFirebaseConfig();

  const [snippet, setSnippet] = useState('');
  const [apiKey, setApiKey] = useState(existing?.apiKey || '');
  const [authDomain, setAuthDomain] = useState(existing?.authDomain || '');
  const [projectId, setProjectId] = useState(existing?.projectId || '');
  const [storageBucket, setStorageBucket] = useState(existing?.storageBucket || '');
  const [messagingSenderId, setMessagingSenderId] = useState(
    existing?.messagingSenderId || ''
  );
  const [appId, setAppId] = useState(existing?.appId || '');
  const [error, setError] = useState('');

  const handleParseSnippet = () => {
    setError('');
    const parsed = parseConfigSnippet(snippet);
    if (!parsed) {
      setError('apiKey, authDomain, projectId가 포함된 Firebase 설정 코드를 붙여넣어 주세요.');
      return;
    }
    setApiKey(parsed.apiKey || '');
    setAuthDomain(parsed.authDomain || '');
    setProjectId(parsed.projectId || '');
    setStorageBucket(parsed.storageBucket || '');
    setMessagingSenderId(parsed.messagingSenderId || '');
    setAppId(parsed.appId || '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim() || !authDomain.trim() || !projectId.trim()) {
      setError('apiKey, authDomain, projectId는 필수 입력 항목입니다.');
      return;
    }
    saveConfigAndReload({
      apiKey: apiKey.trim(),
      authDomain: authDomain.trim(),
      projectId: projectId.trim(),
      storageBucket: storageBucket.trim() || undefined,
      messagingSenderId: messagingSenderId.trim() || undefined,
      appId: appId.trim() || undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      historyId="firebase-config-modal"
      onReopen={onReopen}
      title="Google 로그인 (Firebase) 연동 설정"
      subtitle="Firebase 웹 앱 설정을 입력하면 Google 로그인과 Firestore 클라우드 동기화가 활성화됩니다."
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex items-center justify-between gap-2">
          {configSource === 'local' ? (
            <button
              type="button"
              onClick={resetLocalConfig}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-rose-300 bg-rose-500/15 hover:bg-rose-500/25"
            >
              <Trash2 className="w-3.5 h-3.5" />
              저장된 설정 지우기
            </button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700"
            >
              닫기
            </button>
            <button
              type="submit"
              form={formId}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500"
            >
              <KeyRound className="w-3.5 h-3.5" />
              설정 저장 후 연동
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {configSource === 'env' && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            현재 <code>.env</code> 파일의 Firebase 설정이 적용되어 있습니다.
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5 text-xs text-slate-300">
          <div className="font-semibold text-slate-100 flex items-center gap-1.5">
            <Cloud className="w-4 h-4 text-indigo-400" />
            연동 절차 안내
          </div>
          <ol className="list-decimal list-inside space-y-1 text-slate-400 leading-relaxed">
            <li>
              <strong className="text-slate-200">Firebase Console</strong>에서 프로젝트 생성 후{' '}
              <strong className="text-slate-200">웹 앱(&lt;/&gt;)</strong>을 추가합니다.
            </li>
            <li>
              <strong className="text-slate-200">Authentication → Sign-in method</strong>에서{' '}
              <strong className="text-slate-200">Google</strong> 로그인을 활성화합니다.
            </li>
            <li>
              <strong className="text-slate-200">Firestore Database</strong>를 생성하고, 프로젝트의{' '}
              <code>firestore.rules</code> 규칙을 적용합니다.
            </li>
            <li>
              아래에 Firebase Config를 붙여넣고 저장한 뒤 Google 계정으로 로그인하면
              클라우드(Firestore)에 본인 계정별로 데이터가 저장됩니다.
            </li>
          </ol>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {/* 빠른 붙여넣기 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">
              Firebase Config 코드 빠른 붙여넣기 (선택)
            </label>
            <button
              type="button"
              onClick={handleParseSnippet}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/25"
            >
              값 자동 채우기
            </button>
          </div>
          <textarea
            rows={4}
            placeholder={'const firebaseConfig = {\n  apiKey: "...",\n  authDomain: "...",\n  projectId: "..."\n};'}
            value={snippet}
            onChange={(e) => setSnippet(e.target.value)}
            className={`${inputClass} resize-y`}
          />
        </div>

        <form id={formId} onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                apiKey *
              </label>
              <input
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                authDomain *
              </label>
              <input
                type="text"
                value={authDomain}
                onChange={(e) => setAuthDomain(e.target.value)}
                placeholder="your-app.firebaseapp.com"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                projectId *
              </label>
              <input
                type="text"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                placeholder="your-app-id"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                appId (선택)
              </label>
              <input
                type="text"
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                placeholder="1:123456:web:abcdef"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                storageBucket (선택)
              </label>
              <input
                type="text"
                value={storageBucket}
                onChange={(e) => setStorageBucket(e.target.value)}
                placeholder="your-app.firebasestorage.app"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                messagingSenderId (선택)
              </label>
              <input
                type="text"
                value={messagingSenderId}
                onChange={(e) => setMessagingSenderId(e.target.value)}
                placeholder="1234567890"
                className={inputClass}
              />
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}
