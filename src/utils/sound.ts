const SOUND_ENABLED_STORAGE_KEY = 'phone_manage_notification_sound_enabled';

let sharedAudioContext: AudioContext | null = null;

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextClass();
  if (!Ctor) return null;
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new Ctor();
  }
  return sharedAudioContext;
}

export function isNotificationSoundEnabled(): boolean {
  try {
    const saved = window.localStorage.getItem(SOUND_ENABLED_STORAGE_KEY);
    if (saved === null) return true;
    return saved === 'true';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_ENABLED_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // localStorage 접근 불가 환경에서는 무시
  }
}

export async function unlockNotificationAudio(): Promise<boolean> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === 'running';
}

/**
 * Web Audio API로 또렷하고 여운이 있는 4음 상승 차임벨 알림음(~1.3초)을 재생합니다.
 * 브라우저 자동재생 정책으로 차단된 경우 false를 반환합니다.
 */
export async function playNotificationSound(): Promise<boolean> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }

  if (ctx.state !== 'running') {
    return false;
  }

  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 783.99, start: 0.0, duration: 0.36, peak: 0.2 }, // G5
      { freq: 987.77, start: 0.14, duration: 0.38, peak: 0.21 }, // B5
      { freq: 1174.66, start: 0.28, duration: 0.42, peak: 0.22 }, // D6
      { freq: 1567.98, start: 0.44, duration: 0.8, peak: 0.24 }, // G6 (여운)
    ];

    for (const note of notes) {
      const mainOsc = ctx.createOscillator();
      const overtoneOsc = ctx.createOscillator();
      const mainGain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      mainOsc.type = 'sine';
      mainOsc.frequency.setValueAtTime(note.freq, now + note.start);

      overtoneOsc.type = 'triangle';
      overtoneOsc.frequency.setValueAtTime(note.freq * 2, now + note.start);

      mainGain.gain.setValueAtTime(0.0001, now + note.start);
      mainGain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.02);
      mainGain.gain.exponentialRampToValueAtTime(
        note.peak * 0.45,
        now + note.start + note.duration * 0.35
      );
      mainGain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      overtoneGain.gain.setValueAtTime(0.0001, now + note.start);
      overtoneGain.gain.exponentialRampToValueAtTime(
        note.peak * 0.22,
        now + note.start + 0.015
      );
      overtoneGain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + note.start + note.duration * 0.65
      );

      mainOsc.connect(mainGain);
      overtoneOsc.connect(overtoneGain);
      mainGain.connect(ctx.destination);
      overtoneGain.connect(ctx.destination);

      mainOsc.start(now + note.start);
      overtoneOsc.start(now + note.start);
      mainOsc.stop(now + note.start + note.duration + 0.03);
      overtoneOsc.stop(now + note.start + note.duration + 0.03);
    }

    return true;
  } catch {
    return false;
  }
}
