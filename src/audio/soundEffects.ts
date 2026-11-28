const SOUND_KEY = 'skyjojo-sfx';

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delay = 0,
): void {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCardFlip(): void {
  playTone(520, 0.07, 'triangle', 0.07, 0);
  playTone(760, 0.06, 'sine', 0.05, 0.025);
}

export function playCardDraw(): void {
  playTone(340, 0.08, 'sine', 0.06, 0);
  playTone(460, 0.07, 'triangle', 0.05, 0.03);
}

export function playColumnClear(): void {
  playTone(523.25, 0.14, 'triangle', 0.1, 0);
  playTone(659.25, 0.14, 'triangle', 0.1, 0.08);
  playTone(783.99, 0.18, 'triangle', 0.11, 0.16);
  playTone(1046.5, 0.28, 'sine', 0.12, 0.24);
}

export function playFinalTurn(): void {
  playTone(440, 0.18, 'sawtooth', 0.06, 0);
  playTone(370, 0.26, 'sawtooth', 0.06, 0.16);
}

export function playVictory(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.24, 'triangle', 0.1, idx * 0.1);
  });
}
