const VOICE_MUTE_KEY = 'skyjojo-voice-muted';
const MAX_CLIP_MS = 5000;

let sharedAudioCtx: AudioContext | null = null;
let currentAudioEl: HTMLAudioElement | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isVoiceMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(VOICE_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setVoiceMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  if (muted && currentAudioEl) {
    currentAudioEl.pause();
    currentAudioEl = null;
  }
}

export function playWalkieChirp(rising = true): void {
  if (isVoiceMuted()) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  const freqs = rising ? [660, 920] : [860, 620];
  freqs.forEach((f, idx) => {
    const start = ctx.currentTime + idx * 0.045;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.06, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.06);
  });
}

export function playBragStinger(reactionId: string): void {
  if (isVoiceMuted()) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  const patterns: Record<string, number[]> = {
    fire: [523.25, 659.25, 783.99],
    devil: [311.13, 293.66, 261.63],
    cry: [440, 392, 349.23],
    gg: [523.25, 783.99, 1046.5],
    ice: [880, 1174.66],
    bolt: [740, 987.77],
  };
  const notes = patterns[reactionId] ?? [587.33, 783.99];
  notes.forEach((freq, i) => {
    const start = ctx.currentTime + i * 0.07;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = reactionId === 'devil' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.065, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.14);
  });
}

export function playVoiceClip(
  audioDataUrl: string,
  forceEvenIfMuted = false,
  onDone?: () => void,
): void {
  if (!forceEvenIfMuted && isVoiceMuted()) {
    onDone?.();
    return;
  }
  try {
    if (currentAudioEl) {
      currentAudioEl.pause();
      currentAudioEl = null;
    }
    const audio = new Audio(audioDataUrl);
    audio.setAttribute('playsinline', 'true');
    currentAudioEl = audio;
    audio.onended = () => {
      if (currentAudioEl === audio) currentAudioEl = null;
      onDone?.();
    };
    audio.onerror = () => {
      if (currentAudioEl === audio) currentAudioEl = null;
      onDone?.();
    };
    void audio.play().catch(() => {
      onDone?.();
    });
  } catch {
    onDone?.();
  }
}

export interface ActiveVoiceRecorder {
  stopAndEncode: () => Promise<{ audioDataUrl: string; durationMs: number } | null>;
  cancel: () => void;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to encode audio'));
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function startVoiceBragRecorder(
  onAutoStop: (clip: { audioDataUrl: string; durationMs: number }) => void,
): Promise<ActiveVoiceRecorder> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('UNSUPPORTED');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
    video: false,
  });

  const mimeType = pickSupportedAudioMime();
  const recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    audioBitsPerSecond: 16_000,
  });

  const chunks: BlobPart[] = [];
  const startedAt = Date.now();
  let cancelled = false;
  let finished = false;

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  playWalkieChirp(true);
  recorder.start(150);

  const stopTracks = () => {
    stream.getTracks().forEach((t) => t.stop());
  };

  const encodeChunks = async (): Promise<{ audioDataUrl: string; durationMs: number } | null> => {
    const durationMs = Math.min(MAX_CLIP_MS, Math.max(200, Date.now() - startedAt));
    if (cancelled || chunks.length === 0) return null;
    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
    if (blob.size < 64 || blob.size > 38_000) return null;
    const audioDataUrl = await blobToDataUrl(blob);
    playWalkieChirp(false);
    return { audioDataUrl, durationMs };
  };

  const autoTimer = window.setTimeout(() => {
    if (finished || cancelled || recorder.state === 'inactive') return;
    finished = true;
    recorder.onstop = () => {
      stopTracks();
      void encodeChunks().then((clip) => {
        if (clip) onAutoStop(clip);
      });
    };
    recorder.stop();
  }, MAX_CLIP_MS);

  return {
    stopAndEncode: () =>
      new Promise((resolve) => {
        window.clearTimeout(autoTimer);
        if (finished || cancelled) {
          resolve(null);
          return;
        }
        finished = true;
        if (recorder.state === 'inactive') {
          stopTracks();
          void encodeChunks().then(resolve);
          return;
        }
        recorder.onstop = () => {
          stopTracks();
          void encodeChunks().then(resolve);
        };
        recorder.stop();
      }),
    cancel: () => {
      window.clearTimeout(autoTimer);
      cancelled = true;
      finished = true;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
      stopTracks();
    },
  };
}
