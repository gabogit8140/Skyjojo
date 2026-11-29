const VOICE_MUTE_KEY = 'skyjojo-voice-muted';
const MAX_CLIP_MS = 5000;

let sharedAudioCtx: AudioContext | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let fallbackAudioEl: HTMLAudioElement | null = null;
let unlockInstalled = false;

function configureIosPlaybackSession(): void {
  if (typeof navigator === 'undefined') return;
  // iOS 17+ WebKit AudioSession API: 'playback' plays voice notes even when the iPhone hardware Silent switch is ON!
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) {
    try {
      nav.audioSession.type = 'playback';
    } catch {
      // Ignore if unsupported
    }
  }
}

function getUnlockedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  configureIosPlaybackSession();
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

/**
 * Installs a one-time global gesture listener so the shared Web Audio context
 * is unlocked on the user's very first tap/click anywhere in the app.
 */
export function installGlobalAudioUnlock(): void {
  if (unlockInstalled || typeof window === 'undefined') return;
  unlockInstalled = true;

  const unlock = () => {
    const ctx = getUnlockedAudioContext();
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('keydown', unlock);
    } else if (ctx) {
      // Play a 1-sample silent buffer to unlock iOS WebKit audio hardware
      try {
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // Ignore
      }
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchend', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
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
  if (muted) {
    stopActiveVoicePlayback();
  }
}

export function stopActiveVoicePlayback(): void {
  if (activeSourceNode) {
    try {
      activeSourceNode.stop();
    } catch {
      // Ignore
    }
    activeSourceNode = null;
  }
  if (fallbackAudioEl) {
    fallbackAudioEl.pause();
    fallbackAudioEl = null;
  }
}

export function playWalkieChirp(rising = true): void {
  if (isVoiceMuted()) return;
  const ctx = getUnlockedAudioContext();
  if (!ctx) return;

  const freqs = rising ? [660, 920] : [860, 620];
  freqs.forEach((f, idx) => {
    const start = ctx.currentTime + idx * 0.045;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.09, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.065);
  });
}

export function playBragStinger(reactionId: string): void {
  if (isVoiceMuted()) return;
  const ctx = getUnlockedAudioContext();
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
    gain.gain.exponentialRampToValueAtTime(0.08, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.14);
  });
}

function dataUrlToArrayBuffer(dataUrl: string): { buffer: ArrayBuffer; mime: string } | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx <= 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const mimeMatch = header.match(/^data:([^;]+)/);
    const mime = mimeMatch?.[1] ?? 'audio/mp4';
    const b64 = dataUrl.slice(commaIdx + 1);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return { buffer: bytes.buffer, mime };
  } catch {
    return null;
  }
}

/**
 * Decodes and plays a voice brag through the unlocked Web Audio API (`GainNode` 1.7x boost
 * + DynamicsCompressor so quiet phone microphones sound loud, punchy, and clear on iOS/Android/Desktop),
 * with Blob URL `<audio>` fallback if `decodeAudioData` rejects a codec.
 */
export function playVoiceClip(
  audioDataUrl: string,
  forceEvenIfMuted = false,
  onDone?: () => void,
): void {
  if (!forceEvenIfMuted && isVoiceMuted()) {
    onDone?.();
    return;
  }

  stopActiveVoicePlayback();
  const parsed = dataUrlToArrayBuffer(audioDataUrl);
  if (!parsed) {
    onDone?.();
    return;
  }

  const playViaElementFallback = () => {
    try {
      const blob = new Blob([parsed.buffer], { type: parsed.mime });
      const blobUrl = URL.createObjectURL(blob);
      const audio = new Audio(blobUrl);
      audio.volume = 1.0;
      audio.setAttribute('playsinline', 'true');
      fallbackAudioEl = audio;
      const cleanup = () => {
        URL.revokeObjectURL(blobUrl);
        if (fallbackAudioEl === audio) fallbackAudioEl = null;
        onDone?.();
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      void audio.play().catch(cleanup);
    } catch {
      onDone?.();
    }
  };

  const ctx = getUnlockedAudioContext();
  if (!ctx) {
    playViaElementFallback();
    return;
  }

  void (async () => {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      // Clone buffer because decodeAudioData detaches the ArrayBuffer
      const copy = parsed.buffer.slice(0);
      const audioBuffer = await ctx.decodeAudioData(copy);

      // Normalize / boost quiet mobile microphone recordings cleanly
      let peak = 0.01;
      const ch0 = audioBuffer.getChannelData(0);
      for (let i = 0; i < ch0.length; i += 1) {
        const abs = Math.abs(ch0[i] ?? 0);
        if (abs > peak) peak = abs;
      }
      // Target peak ~0.92 (up to 4x gain for quiet mics, clamped safely)
      const autoGain = Math.min(4.0, Math.max(1.2, 0.92 / peak));

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;

      const gainNode = ctx.createGain();
      gainNode.gain.value = autoGain;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.ratio.value = 4;

      source.connect(gainNode);
      gainNode.connect(compressor);
      compressor.connect(ctx.destination);

      activeSourceNode = source;
      source.onended = () => {
        if (activeSourceNode === source) activeSourceNode = null;
        onDone?.();
      };
      source.start(0);
    } catch {
      playViaElementFallback();
    }
  })();
}

export interface ActiveVoiceRecorder {
  stopAndEncode: () => Promise<{ audioDataUrl: string; durationMs: number } | null>;
  cancel: () => void;
}

function pickSupportedAudioMime(): { mimeType: string; bitsPerSecond?: number } {
  if (typeof MediaRecorder === 'undefined') return { mimeType: '' };
  // Prefer Opus in WebM/OGG on Chrome/Firefox/Android; use native unthrottled AAC MP4 on iOS/macOS Safari!
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
    return { mimeType: 'audio/webm;codecs=opus', bitsPerSecond: 32_000 };
  }
  if (MediaRecorder.isTypeSupported('audio/webm')) {
    return { mimeType: 'audio/webm', bitsPerSecond: 32_000 };
  }
  if (MediaRecorder.isTypeSupported('audio/mp4')) {
    // CRITICAL on iOS Safari: DO NOT pass low audioBitsPerSecond (16k silences WebKit's AAC encoder!)
    return { mimeType: 'audio/mp4' };
  }
  if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
    return { mimeType: 'audio/ogg;codecs=opus', bitsPerSecond: 32_000 };
  }
  return { mimeType: '' };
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

export async function startVoiceBragRecorder(options: {
  onLevel?: (level0to100: number) => void;
  onAutoStop: (clip: { audioDataUrl: string; durationMs: number }) => void;
}): Promise<ActiveVoiceRecorder> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('UNSUPPORTED');
  }

  configureIosPlaybackSession();

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  });

  // Set up real-time microphone level meter via Web Audio AnalyserNode
  let meterTimer: number | null = null;
  let meterSource: MediaStreamAudioSourceNode | null = null;
  const ctx = getUnlockedAudioContext();
  if (ctx && options.onLevel) {
    try {
      meterSource = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      meterSource.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      meterTimer = window.setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        let sumSq = 0;
        for (let i = 0; i < samples.length; i += 1) {
          const centered = ((samples[i] ?? 128) - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / samples.length);
        const pct = Math.min(100, Math.round(rms * 380));
        options.onLevel?.(pct);
      }, 80);
    } catch {
      // Ignore meter error
    }
  }

  const { mimeType, bitsPerSecond } = pickSupportedAudioMime();
  const recorderOptions: MediaRecorderOptions = {};
  if (mimeType) recorderOptions.mimeType = mimeType;
  if (bitsPerSecond) recorderOptions.audioBitsPerSecond = bitsPerSecond;

  const recorder = new MediaRecorder(stream, recorderOptions);
  const chunks: BlobPart[] = [];
  const startedAt = Date.now();
  let cancelled = false;
  let finished = false;

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  playWalkieChirp(true);
  // CRITICAL on iOS Safari: call start() WITHOUT timeslice so MP4 moov/mdat atoms are intact!
  recorder.start();

  const cleanupMedia = () => {
    if (meterTimer !== null) {
      window.clearInterval(meterTimer);
      meterTimer = null;
    }
    try {
      meterSource?.disconnect();
    } catch {
      // Ignore
    }
    stream.getTracks().forEach((t) => t.stop());
  };

  const encodeChunks = async (): Promise<{ audioDataUrl: string; durationMs: number } | null> => {
    const durationMs = Math.min(MAX_CLIP_MS, Math.max(300, Date.now() - startedAt));
    if (cancelled || chunks.length === 0) return null;
    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/mp4' });
    if (blob.size < 100 || blob.size > 68_000) return null;
    const audioDataUrl = await blobToDataUrl(blob);
    playWalkieChirp(false);
    return { audioDataUrl, durationMs };
  };

  const autoTimer = window.setTimeout(() => {
    if (finished || cancelled || recorder.state === 'inactive') return;
    finished = true;
    recorder.onstop = () => {
      cleanupMedia();
      void encodeChunks().then((clip) => {
        if (clip) options.onAutoStop(clip);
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
          cleanupMedia();
          void encodeChunks().then(resolve);
          return;
        }
        recorder.onstop = () => {
          cleanupMedia();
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
      cleanupMedia();
    },
  };
}
