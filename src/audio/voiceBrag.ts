const VOICE_MUTE_KEY = 'skyjojo-voice-muted';
const MAX_CLIP_MS = 5000;

let sharedAudioCtx: AudioContext | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let fallbackAudioEl: HTMLAudioElement | null = null;
let unlockInstalled = false;

type IosAudioSessionType = 'auto' | 'playback' | 'play-and-record';

function setIosAudioSession(mode: IosAudioSessionType): void {
  if (typeof navigator === 'undefined') return;
  // CRITICAL on iOS 17/18 WebKit:
  // - 'playback' FORBIDS microphone input and causes getUserMedia({audio:true}) to throw NotAllowedError!
  // - 'play-and-record' enables BOTH microphone capture AND loud speaker playback!
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) {
    try {
      nav.audioSession.type = mode;
    } catch {
      // Ignore if unsupported by browser
    }
  }
}

function getUnlockedAudioContext(): AudioContext | null {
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

export function playVoiceClip(
  audioDataUrl: string,
  forceEvenIfMuted = false,
  onDone?: () => void,
): void {
  if (!forceEvenIfMuted && isVoiceMuted()) {
    onDone?.();
    return;
  }

  setIosAudioSession('playback');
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
      const copy = parsed.buffer.slice(0);
      const audioBuffer = await ctx.decodeAudioData(copy);

      let peak = 0.01;
      const ch0 = audioBuffer.getChannelData(0);
      for (let i = 0; i < ch0.length; i += 1) {
        const abs = Math.abs(ch0[i] ?? 0);
        if (abs > peak) peak = abs;
      }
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

export type MicErrorCode = 'INSECURE_CONTEXT' | 'UNSUPPORTED' | 'PERMISSION_DENIED' | 'BUSY';

export class VoiceMicError extends Error {
  readonly code: MicErrorCode;
  constructor(code: MicErrorCode) {
    super(code);
    this.code = code;
  }
}

function encodeMonoWavBase64(samples: Float32Array, sampleRate: number): string {
  // Downsample to ~8000 Hz 8-bit PCM WAV so 4 seconds is ~32 KB (fits easily in WSS envelope!)
  const targetRate = 8000;
  const ratio = Math.max(1, Math.round(sampleRate / targetRate));
  const outRate = Math.round(sampleRate / ratio);
  const outLength = Math.floor(samples.length / ratio);

  const buffer = new ArrayBuffer(44 + outLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + outLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, outRate, true);
  view.setUint32(28, outRate, true); // 8-bit mono = 1 byte/sample
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8 bits per sample
  writeStr(36, 'data');
  view.setUint32(40, outLength, true);

  for (let i = 0; i < outLength; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i * ratio] ?? 0));
    // 8-bit WAV PCM is unsigned 0..255 (128 = silence)
    view.setUint8(44 + i, Math.round((s + 1) * 127.5));
  }

  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i] ?? 0);
  }
  return `data:audio/wav;base64,${btoa(bin)}`;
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

function createSafeMediaRecorder(stream: MediaStream): MediaRecorder | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates: MediaRecorderOptions[] = [
    { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 32_000 },
    { mimeType: 'audio/webm', audioBitsPerSecond: 32_000 },
    { mimeType: 'audio/mp4' },
    {},
  ];
  for (const opts of candidates) {
    if (opts.mimeType && !MediaRecorder.isTypeSupported(opts.mimeType)) continue;
    try {
      return new MediaRecorder(stream, opts);
    } catch {
      // Try next option
    }
  }
  return null;
}

export async function startVoiceBragRecorder(options: {
  onLevel?: (level0to100: number) => void;
  onAutoStop: (clip: { audioDataUrl: string; durationMs: number }) => void;
}): Promise<ActiveVoiceRecorder> {
  if (!navigator.mediaDevices?.getUserMedia) {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      throw new VoiceMicError('INSECURE_CONTEXT');
    }
    throw new VoiceMicError('UNSUPPORTED');
  }

  // Stop any playing clip and switch iOS WebKit AudioSession to 'play-and-record' BEFORE requesting the mic!
  stopActiveVoicePlayback();
  setIosAudioSession('play-and-record');

  let stream: MediaStream;
  try {
    // Use simple { audio: true } fallback if advanced constraints are rejected on older iOS PWAs
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (firstErr) {
      const errName = (firstErr as DOMException)?.name;
      if (errName === 'NotAllowedError' || errName === 'SecurityError') {
        throw new VoiceMicError('PERMISSION_DENIED');
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
  } catch (err) {
    setIosAudioSession('auto');
    if (err instanceof VoiceMicError) throw err;
    const errName = (err as DOMException)?.name;
    if (errName === 'NotAllowedError' || errName === 'SecurityError') {
      throw new VoiceMicError('PERMISSION_DENIED');
    }
    throw new VoiceMicError('BUSY');
  }

  const startedAt = Date.now();
  let cancelled = false;
  let finished = false;
  let meterTimer: number | null = null;
  let meterSource: MediaStreamAudioSourceNode | null = null;

  const ctx = getUnlockedAudioContext();
  const pcmChunks: Float32Array[] = [];
  let scriptNode: ScriptProcessorNode | null = null;

  let recorder = createSafeMediaRecorder(stream);
  const chunks: BlobPart[] = [];
  if (recorder) {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    try {
      recorder.start();
    } catch {
      recorder = null;
    }
  }

  // Attach Web Audio level meter (and universal WAV fallback if MediaRecorder is unavailable in iOS PWA!)
  if (ctx) {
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
        options.onLevel?.(Math.min(100, Math.round(rms * 380)));
      }, 80);

      if (!recorder) {
        scriptNode = ctx.createScriptProcessor(2048, 1, 1);
        scriptNode.onaudioprocess = (e) => {
          if (cancelled || finished) return;
          const input = e.inputBuffer.getChannelData(0);
          pcmChunks.push(new Float32Array(input));
        };
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        meterSource.connect(scriptNode);
        scriptNode.connect(silentGain);
        silentGain.connect(ctx.destination);
      }
    } catch {
      // Ignore Web Audio graph warning
    }
  }

  const cleanupMedia = () => {
    if (meterTimer !== null) {
      window.clearInterval(meterTimer);
      meterTimer = null;
    }
    try {
      scriptNode?.disconnect();
      meterSource?.disconnect();
    } catch {
      // Ignore
    }
    stream.getTracks().forEach((t) => t.stop());
    setIosAudioSession('playback');
  };

  // Fallback path when MediaRecorder is absent in standalone WebKit PWA
  if (!recorder) {
    playWalkieChirp(true);
    const buildWavClip = (): { audioDataUrl: string; durationMs: number } | null => {
      const durationMs = Math.min(MAX_CLIP_MS, Math.max(300, Date.now() - startedAt));
      if (cancelled || pcmChunks.length === 0 || !ctx) return null;
      const totalLen = pcmChunks.reduce((acc, c) => acc + c.length, 0);
      const merged = new Float32Array(totalLen);
      let offset = 0;
      for (const c of pcmChunks) {
        merged.set(c, offset);
        offset += c.length;
      }
      const audioDataUrl = encodeMonoWavBase64(merged, ctx.sampleRate);
      playWalkieChirp(false);
      return { audioDataUrl, durationMs };
    };

    const wavTimer = window.setTimeout(() => {
      if (finished || cancelled) return;
      finished = true;
      cleanupMedia();
      const clip = buildWavClip();
      if (clip) options.onAutoStop(clip);
    }, MAX_CLIP_MS);

    return {
      stopAndEncode: () => {
        window.clearTimeout(wavTimer);
        if (finished || cancelled) return Promise.resolve(null);
        finished = true;
        cleanupMedia();
        return Promise.resolve(buildWavClip());
      },
      cancel: () => {
        window.clearTimeout(wavTimer);
        cancelled = true;
        finished = true;
        cleanupMedia();
      },
    };
  }

  const activeRecorder = recorder;
  playWalkieChirp(true);

  const encodeChunks = async (): Promise<{ audioDataUrl: string; durationMs: number } | null> => {
    const durationMs = Math.min(MAX_CLIP_MS, Math.max(300, Date.now() - startedAt));
    if (cancelled || chunks.length === 0) return null;
    const blob = new Blob(chunks, { type: activeRecorder.mimeType || 'audio/mp4' });
    if (blob.size < 80 || blob.size > 72_000) return null;
    const audioDataUrl = await blobToDataUrl(blob);
    playWalkieChirp(false);
    return { audioDataUrl, durationMs };
  };

  const autoTimer = window.setTimeout(() => {
    if (finished || cancelled || activeRecorder.state === 'inactive') return;
    finished = true;
    activeRecorder.onstop = () => {
      cleanupMedia();
      void encodeChunks().then((clip) => {
        if (clip) options.onAutoStop(clip);
      });
    };
    activeRecorder.stop();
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
        if (activeRecorder.state === 'inactive') {
          cleanupMedia();
          void encodeChunks().then(resolve);
          return;
        }
        activeRecorder.onstop = () => {
          cleanupMedia();
          void encodeChunks().then(resolve);
        };
        activeRecorder.stop();
      }),
    cancel: () => {
      window.clearTimeout(autoTimer);
      cancelled = true;
      finished = true;
      if (activeRecorder.state !== 'inactive') {
        try {
          activeRecorder.stop();
        } catch {
          // Ignore
        }
      }
      cleanupMedia();
    },
  };
}
