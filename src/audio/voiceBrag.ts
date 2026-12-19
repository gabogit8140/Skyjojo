const VOICE_MUTE_KEY = 'skyjojo-voice-muted';
const MAX_CLIP_MS = 4000;
const TARGET_WAV_RATE = 8000; // W3C Web Audio mandatory baseline (8000..96000 Hz)

let sharedAudioCtx: AudioContext | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let activeCleanup: (() => void) | null = null;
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
      if (nav.audioSession.type !== mode) {
        nav.audioSession.type = mode;
      }
    } catch {
      // Ignore if unsupported by browser
    }
  }
}

function isContextRunning(ctx: AudioContext): boolean {
  // iOS WebKit uses non-standard 'interrupted' state in addition to 'suspended'!
  return (ctx.state as string) === 'running';
}

async function ensureContextRunning(ctx: AudioContext, timeoutMs = 400): Promise<boolean> {
  if (isContextRunning(ctx)) return true;
  try {
    await Promise.race([
      ctx.resume(),
      new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // Ignore resume rejection outside user gesture
  }
  return isContextRunning(ctx);
}

export function getUnlockedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx || (sharedAudioCtx.state as string) === 'closed') {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (!isContextRunning(sharedAudioCtx)) {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Installs a persistent, zero-cost Web Audio unlocker for iOS Safari & Home Screen PWAs.
 * Never removes the listener permanently, because iOS puts AudioContext into 'interrupted'
 * whenever the screen locks, the user switches apps, or getUserMedia stops!
 */
export function installGlobalAudioUnlock(): void {
  if (unlockInstalled || typeof window === 'undefined') return;
  unlockInstalled = true;

  let primedOnce = false;

  const unlock = () => {
    const ctx = getUnlockedAudioContext();
    if (!ctx) return;
    if (!isContextRunning(ctx)) {
      void ctx.resume().catch(() => {});
    }
    if (!primedOnce && isContextRunning(ctx)) {
      primedOnce = true;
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

  window.addEventListener('touchend', unlock, { passive: true });
  window.addEventListener('click', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && sharedAudioCtx && !isContextRunning(sharedAudioCtx)) {
      void sharedAudioCtx.resume().catch(() => {});
    }
  });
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
  if (activeCleanup) {
    const fn = activeCleanup;
    activeCleanup = null;
    fn();
  }
  if (activeSourceNode) {
    try {
      activeSourceNode.onended = null;
      activeSourceNode.stop();
    } catch {
      // Ignore
    }
    activeSourceNode = null;
  }
  if (fallbackAudioEl) {
    try {
      fallbackAudioEl.onended = null;
      fallbackAudioEl.onerror = null;
      fallbackAudioEl.pause();
    } catch {
      // Ignore
    }
    fallbackAudioEl = null;
  }
}

export function playWalkieChirp(rising = true): void {
  if (isVoiceMuted()) return;
  const ctx = getUnlockedAudioContext();
  if (!ctx || !isContextRunning(ctx)) return;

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
  if (!ctx || !isContextRunning(ctx)) return;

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

export function dataUrlToArrayBuffer(dataUrl: string): { buffer: ArrayBuffer; mime: string } | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx <= 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const mimeMatch = header.match(/^data:([^;,]+)/);
    const mime = mimeMatch?.[1] ?? 'audio/wav';
    const b64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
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

  // Keep 'play-and-record' or 'auto' rather than 'playback' if possible, or resume AudioContext
  // right after so iOS never leaves sharedAudioCtx in 'interrupted' state!
  stopActiveVoicePlayback();
  const parsed = dataUrlToArrayBuffer(audioDataUrl);
  if (!parsed) {
    onDone?.();
    return;
  }

  let finishedOnce = false;
  const finish = () => {
    if (!finishedOnce) {
      finishedOnce = true;
      onDone?.();
    }
  };

  const playViaElementFallback = () => {
    try {
      const blob = new Blob([parsed.buffer], { type: parsed.mime });
      const blobUrl = URL.createObjectURL(blob);
      const audio = new Audio(blobUrl);
      audio.volume = 1.0;
      audio.setAttribute('playsinline', 'true');
      fallbackAudioEl = audio;
      const safetyTimer = window.setTimeout(() => cleanup(), MAX_CLIP_MS + 1500);
      const cleanup = () => {
        window.clearTimeout(safetyTimer);
        if (activeCleanup === cleanup) activeCleanup = null;
        URL.revokeObjectURL(blobUrl);
        if (fallbackAudioEl === audio) fallbackAudioEl = null;
        finish();
      };
      activeCleanup = cleanup;
      audio.onended = cleanup;
      audio.onerror = cleanup;
      void audio.play().catch(cleanup);
    } catch {
      finish();
    }
  };

  const ctx = getUnlockedAudioContext();
  if (!ctx) {
    playViaElementFallback();
    return;
  }

  void (async () => {
    try {
      const ready = await ensureContextRunning(ctx, 450);
      if (!ready) {
        playViaElementFallback();
        return;
      }

      const copy = parsed.buffer.slice(0);
      const audioBuffer = await ctx.decodeAudioData(copy);

      let peak = 0.01;
      const ch0 = audioBuffer.getChannelData(0);
      for (let i = 0; i < ch0.length; i += 1) {
        const abs = Math.abs(ch0[i] ?? 0);
        if (abs > peak) peak = abs;
      }
      const autoGain = Math.min(4.5, Math.max(1.25, 0.95 / peak));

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
      const safetyTimer = window.setTimeout(() => {
        if (activeCleanup === cleanupSource) activeCleanup = null;
        if (activeSourceNode === source) activeSourceNode = null;
        finish();
      }, Math.ceil(audioBuffer.duration * 1000) + 600);
      const cleanupSource = () => {
        window.clearTimeout(safetyTimer);
        if (activeCleanup === cleanupSource) activeCleanup = null;
        if (activeSourceNode === source) activeSourceNode = null;
      };
      activeCleanup = cleanupSource;

      source.onended = () => {
        cleanupSource();
        finish();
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

export type MicErrorCode =
  | 'INSECURE_CONTEXT'
  | 'UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'TOO_SHORT'
  | 'BUSY';

export class VoiceMicError extends Error {
  readonly code: MicErrorCode;
  constructor(code: MicErrorCode) {
    super(code);
    this.code = code;
  }
}

/**
 * Encodes Float32 mono audio into a universal 16-bit signed PCM WAV at 8,000 Hz
 * with DC-offset removal and automatic voice normalization (up to 10x boost for quiet iOS mics).
 * Guaranteed 100% natively decodable by Chrome, Safari, iOS PWA, Firefox, and Android!
 */
export function encodeNormalizedWav16Base64(samples: Float32Array, sampleRate: number): string {
  const maxInputSamples = Math.floor(sampleRate * (MAX_CLIP_MS / 1000));
  const trimmed =
    samples.length > maxInputSamples ? samples.subarray(0, maxInputSamples) : samples;

  const ratio = Math.max(1, sampleRate / TARGET_WAV_RATE);
  const outRate = Math.max(8000, Math.round(sampleRate / Math.round(ratio)));
  const step = sampleRate / outRate;
  const outLength = Math.max(1, Math.floor(trimmed.length / step));

  // Downsample with box-filter anti-aliasing + measure DC offset & peak
  const downsampled = new Float32Array(outLength);
  let mean = 0;
  for (let i = 0; i < outLength; i += 1) {
    const startIdx = Math.floor(i * step);
    const endIdx = Math.min(trimmed.length, Math.max(startIdx + 1, Math.floor((i + 1) * step)));
    let acc = 0;
    for (let j = startIdx; j < endIdx; j += 1) {
      acc += trimmed[j] ?? 0;
    }
    const val = acc / (endIdx - startIdx);
    downsampled[i] = val;
    mean += val;
  }
  mean /= outLength;

  let peak = 0.001;
  for (let i = 0; i < outLength; i += 1) {
    const centered = (downsampled[i] ?? 0) - mean;
    downsampled[i] = centered;
    const abs = Math.abs(centered);
    if (abs > peak) peak = abs;
  }

  // Boost quiet microphones up to 10x toward 0.92 full-scale (avoiding noise boost on total silence)
  const normGain = peak > 0.003 ? Math.min(10.0, 0.92 / peak) : 1.0;

  const byteLength = outLength * 2; // 16-bit signed PCM = 2 bytes/sample
  const buffer = new ArrayBuffer(44 + byteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, outRate, true);
  view.setUint32(28, outRate * 2, true); // byteRate = sampleRate * 2
  view.setUint16(32, 2, true); // blockAlign = 2
  view.setUint16(34, 16, true); // 16 bits per sample
  writeStr(36, 'data');
  view.setUint32(40, byteLength, true);

  for (let i = 0; i < outLength; i += 1) {
    const s = Math.max(-1, Math.min(1, (downsampled[i] ?? 0) * normGain));
    const int16 = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    view.setInt16(44 + i * 2, int16, true);
  }

  const bytes = new Uint8Array(buffer);
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(bin)}`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        // Normalize iOS Safari occasional 'data:video/mp4' on audio-only MediaRecorder to 'data:audio/mp4'
        resolve(reader.result.replace(/^data:video\/mp4/, 'data:audio/mp4'));
      } else {
        reject(new Error('Failed to encode audio'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function createSafeMediaRecorder(stream: MediaStream): MediaRecorder | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates: MediaRecorderOptions[] = [
    { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24_000 },
    { mimeType: 'audio/webm', audioBitsPerSecond: 24_000 },
    { mimeType: 'audio/mp4', audioBitsPerSecond: 24_000 },
    { audioBitsPerSecond: 24_000 },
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
  let analyserNode: AnalyserNode | null = null;
  let silentGainNode: GainNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  const pcmChunks: Float32Array[] = [];

  // CRITICAL on iOS WebKit: getUserMedia often interrupts AudioContext; resume it AFTER acquiring mic!
  const ctx = getUnlockedAudioContext();
  if (ctx) {
    await ensureContextRunning(ctx, 350);
  }

  // Dual Capture Path 1 (Primary): Universal Web Audio PCM -> Normalized 16-bit 8kHz WAV!
  if (ctx) {
    try {
      meterSource = ctx.createMediaStreamSource(stream);
      analyserNode = ctx.createAnalyser();
      analyserNode.fftSize = 256;
      meterSource.connect(analyserNode);
      const samples = new Uint8Array(analyserNode.fftSize);
      meterTimer = window.setInterval(() => {
        if (!analyserNode) return;
        analyserNode.getByteTimeDomainData(samples);
        let sumSq = 0;
        for (let i = 0; i < samples.length; i += 1) {
          const centered = ((samples[i] ?? 128) - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / samples.length);
        options.onLevel?.(Math.min(100, Math.round(rms * 420)));
      }, 75);

      if (typeof ctx.createScriptProcessor === 'function') {
        scriptNode = ctx.createScriptProcessor(2048, 1, 1);
        scriptNode.onaudioprocess = (e) => {
          if (cancelled || finished) return;
          const input = e.inputBuffer.getChannelData(0);
          pcmChunks.push(new Float32Array(input));
        };
        silentGainNode = ctx.createGain();
        silentGainNode.gain.value = 0;
        meterSource.connect(scriptNode);
        scriptNode.connect(silentGainNode);
        silentGainNode.connect(ctx.destination);
      }
    } catch {
      // Fallback to MediaRecorder below if stream is synthetic
    }
  }

  // Dual Capture Path 2 (Backup): MediaRecorder with 200ms timeslice flush
  let recorder = createSafeMediaRecorder(stream);
  const mediaChunks: BlobPart[] = [];
  if (recorder) {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) mediaChunks.push(ev.data);
    };
    try {
      recorder.start(200);
    } catch {
      try {
        recorder.start();
      } catch {
        recorder = null;
      }
    }
  }

  playWalkieChirp(true);

  const cleanupMedia = () => {
    if (meterTimer !== null) {
      window.clearInterval(meterTimer);
      meterTimer = null;
    }
    try {
      if (scriptNode) scriptNode.onaudioprocess = null;
      scriptNode?.disconnect();
      silentGainNode?.disconnect();
      analyserNode?.disconnect();
      meterSource?.disconnect();
    } catch {
      // Ignore
    }
    stream.getTracks().forEach((t) => t.stop());
    // Restore default audio routing so iOS WebKit PWAs play back through the loudspeaker, not earpiece
    setIosAudioSession('auto');
    // Re-wake AudioContext after stopping mic tracks on iOS WebKit!
    if (ctx && !isContextRunning(ctx)) {
      void ctx.resume().catch(() => {});
    }
  };

  const finalizeClip = async (): Promise<{ audioDataUrl: string; durationMs: number } | null> => {
    const elapsed = Date.now() - startedAt;
    const durationMs = Math.min(MAX_CLIP_MS, Math.max(250, elapsed));
    if (cancelled || elapsed < 160) return null;

    // 1. Prefer live Web Audio PCM -> Universal 16-bit 8kHz WAV whenever non-empty signal was captured!
    if (ctx && pcmChunks.length > 0) {
      const totalLen = pcmChunks.reduce((acc, c) => acc + c.length, 0);
      if (totalLen >= 400) {
        const merged = new Float32Array(totalLen);
        let offset = 0;
        let peak = 0;
        for (const c of pcmChunks) {
          merged.set(c, offset);
          for (let i = 0; i < c.length; i += 1) {
            const a = Math.abs(c[i] ?? 0);
            if (a > peak) peak = a;
          }
          offset += c.length;
        }
        // Use PCM directly if it contains real signal (or if MediaRecorder didn't capture chunks)
        if (peak > 0.00015 || mediaChunks.length === 0) {
          const audioDataUrl = encodeNormalizedWav16Base64(merged, ctx.sampleRate);
          playWalkieChirp(false);
          return { audioDataUrl, durationMs };
        }
      }
    }

    // 2. Backup: transcode MediaRecorder Blob -> Universal 16-bit 8kHz WAV so ALL devices can decode it!
    if (mediaChunks.length > 0) {
      const mime = recorder?.mimeType || 'audio/mp4';
      const blob = new Blob(mediaChunks, { type: mime });
      if (blob.size >= 44) {
        if (ctx) {
          try {
            const arrBuf = await blob.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
            const audioDataUrl = encodeNormalizedWav16Base64(
              decoded.getChannelData(0),
              decoded.sampleRate,
            );
            playWalkieChirp(false);
            return { audioDataUrl, durationMs };
          } catch {
            // Fall through to raw DataURL if local decode unavailable in headless browser
          }
        }
        if (blob.size <= 95_000) {
          const audioDataUrl = await blobToDataUrl(blob);
          playWalkieChirp(false);
          return { audioDataUrl, durationMs };
        }
      }
    }

    return null;
  };

  const stopRecorderAndBuild = (): Promise<{ audioDataUrl: string; durationMs: number } | null> =>
    new Promise((resolve) => {
      if (!recorder || recorder.state === 'inactive') {
        cleanupMedia();
        void finalizeClip().then(resolve);
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        cleanupMedia();
        void finalizeClip().then(resolve);
      };
      const fallbackStopTimer = window.setTimeout(done, 450);
      recorder.onstop = () => {
        window.clearTimeout(fallbackStopTimer);
        done();
      };
      try {
        recorder.stop();
      } catch {
        window.clearTimeout(fallbackStopTimer);
        done();
      }
    });

  const autoTimer = window.setTimeout(() => {
    if (finished || cancelled) return;
    finished = true;
    void stopRecorderAndBuild().then((clip) => {
      if (clip) options.onAutoStop(clip);
    });
  }, MAX_CLIP_MS);

  return {
    stopAndEncode: () => {
      window.clearTimeout(autoTimer);
      if (finished || cancelled) return Promise.resolve(null);
      finished = true;
      return stopRecorderAndBuild();
    },
    cancel: () => {
      window.clearTimeout(autoTimer);
      cancelled = true;
      finished = true;
      if (recorder && recorder.state !== 'inactive') {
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
