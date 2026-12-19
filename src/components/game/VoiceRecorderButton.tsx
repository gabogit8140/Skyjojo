import { Check, Loader2, Mic, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  startVoiceBragRecorder,
  VoiceMicError,
  type ActiveVoiceRecorder,
} from '../../audio/voiceBrag';
import { useI18n } from '../../i18n/LanguageContext';

interface VoiceRecorderButtonProps {
  onSendVoice: (audioDataUrl: string, durationMs: number) => void;
  compact?: boolean;
  testId?: string;
}

const BAR_THRESHOLDS = [10, 28, 52, 76];
const HOLD_TO_SEND_THRESHOLD_MS = 480;

export function VoiceRecorderButton({
  onSendVoice,
  compact = false,
  testId = 'btn-walkie-talkie',
}: VoiceRecorderButtonProps) {
  const { lang } = useI18n();
  const [recording, setRecording] = useState(false);
  const [encoding, setEncoding] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [elapsedTenths, setElapsedTenths] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  const recorderRef = useRef<ActiveVoiceRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const pressStartedAtRef = useRef<number | null>(null);
  const startingRef = useRef<boolean>(false);
  const suppressNextClickRef = useRef<boolean>(false);
  const pendingReleaseSendRef = useRef<boolean>(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimer();
      recorderRef.current?.cancel();
    };
  }, []);

  const showNotice = (msg: string) => {
    setErrorText(msg);
    window.setTimeout(() => {
      setErrorText((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const handleStart = async () => {
    if (recording || encoding || startingRef.current) return;
    startingRef.current = true;
    setErrorText(null);
    try {
      const rec = await startVoiceBragRecorder({
        onLevel: (lvl) => setMicLevel(lvl),
        onAutoStop: (clip) => {
          clearTimer();
          recorderRef.current = null;
          pressStartedAtRef.current = null;
          setRecording(false);
          setEncoding(false);
          setMicLevel(0);
          setElapsedTenths(0);
          onSendVoice(clip.audioDataUrl, clip.durationMs);
        },
      });
      recorderRef.current = rec;
      if (pendingReleaseSendRef.current) {
        pendingReleaseSendRef.current = false;
        recorderRef.current = null;
        setEncoding(true);
        try {
          const clip = await rec.stopAndEncode();
          if (clip) {
            onSendVoice(clip.audioDataUrl, clip.durationMs);
          } else {
            showNotice(lang === 'fr' ? 'Vocal trop court' : 'Voice clip too short');
          }
        } finally {
          setEncoding(false);
        }
        return;
      }
      suppressNextClickRef.current = false;
      setRecording(true);
      setElapsedTenths(0);
      timerRef.current = window.setInterval(() => {
        setElapsedTenths((prev) => Math.min(40, prev + 1));
      }, 100);
    } catch (err) {
      pressStartedAtRef.current = null;
      pendingReleaseSendRef.current = false;
      suppressNextClickRef.current = false;
      setRecording(false);
      const code = err instanceof VoiceMicError ? err.code : 'BUSY';
      if (code === 'PERMISSION_DENIED') {
        showNotice(
          lang === 'fr'
            ? 'Autorisez le micro (Réglages > Safari > Micro)'
            : 'Allow mic in Settings > Safari > Microphone',
        );
      } else if (code === 'INSECURE_CONTEXT') {
        showNotice(lang === 'fr' ? 'HTTPS requis pour le micro' : 'HTTPS required for mic');
      } else {
        showNotice(lang === 'fr' ? 'Micro indisponible' : 'Mic unavailable');
      }
    } finally {
      startingRef.current = false;
    }
  };

  const handleSend = async () => {
    clearTimer();
    pressStartedAtRef.current = null;
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    setMicLevel(0);
    setElapsedTenths(0);
    if (!rec) return;
    setEncoding(true);
    try {
      const clip = await rec.stopAndEncode();
      if (clip) {
        onSendVoice(clip.audioDataUrl, clip.durationMs);
      } else {
        showNotice(lang === 'fr' ? 'Vocal trop court' : 'Voice clip too short');
      }
    } finally {
      setEncoding(false);
    }
  };

  const handlePointerUpRef = useRef<() => void>(() => {});
  const handlePointerCancelRef = useRef<() => void>(() => {});

  const handleCancel = () => {
    clearTimer();
    pressStartedAtRef.current = null;
    pendingReleaseSendRef.current = false;
    suppressNextClickRef.current = false;
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setEncoding(false);
    setMicLevel(0);
    setElapsedTenths(0);
  };

  // Seamless dual UX:
  // - Quick tap (< 480ms): starts hands-free recording; tap "Send" when done!
  // - Press & hold (>= 480ms): walkie-talkie mode; releasing finger anywhere on screen auto-sends!
  const handlePointerUp = () => {
    const started = pressStartedAtRef.current;
    pressStartedAtRef.current = null;
    if (started === null) return;
    const heldMs = Date.now() - started;
    if (heldMs >= HOLD_TO_SEND_THRESHOLD_MS) {
      if (recorderRef.current) {
        void handleSend();
      } else if (startingRef.current) {
        pendingReleaseSendRef.current = true;
      }
    }
  };

  const handlePointerCancel = () => {
    pressStartedAtRef.current = null;
    pendingReleaseSendRef.current = false;
    suppressNextClickRef.current = false;
  };

  handlePointerUpRef.current = handlePointerUp;
  handlePointerCancelRef.current = handlePointerCancel;

  useEffect(() => {
    const onGlobalPointerUp = () => {
      if (pressStartedAtRef.current !== null) {
        handlePointerUpRef.current();
      }
    };
    const onGlobalPointerCancel = () => {
      handlePointerCancelRef.current();
    };
    window.addEventListener('pointerup', onGlobalPointerUp);
    window.addEventListener('pointercancel', onGlobalPointerCancel);
    return () => {
      window.removeEventListener('pointerup', onGlobalPointerUp);
      window.removeEventListener('pointercancel', onGlobalPointerCancel);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || recording || encoding) return;
    pressStartedAtRef.current = Date.now();
    pendingReleaseSendRef.current = false;
    suppressNextClickRef.current = true;
    void handleStart();
  };

  const handleClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    void handleStart();
  };

  if (recording) {
    return (
      <div
        className="inline-flex items-center gap-1.5 shrink-0 select-none"
        onPointerUp={handlePointerUp}
      >
        <button
          type="button"
          onClick={() => void handleSend()}
          data-testid="btn-send-voice-clip"
          className="min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-2 shadow-md select-none"
        >
          <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
            {BAR_THRESHOLDS.map((th, i) => {
              const active = micLevel >= th;
              const heights = ['h-1.5', 'h-2.5', 'h-3', 'h-3.5'];
              return (
                <span
                  key={th}
                  className={`w-[3px] rounded-full transition-all duration-75 ${heights[i]} ${
                    active ? 'bg-amber-300 scale-y-110' : 'bg-white/35'
                  }`}
                />
              );
            })}
          </span>
          <span>{(elapsedTenths / 10).toFixed(1)}s</span>
          <Check className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Envoyer' : 'Send'}</span>
        </button>
        <button
          type="button"
          onClick={handleCancel}
          aria-label="Cancel voice recording"
          className="min-w-[34px] min-h-[36px] rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1 shrink-0 select-none">
      {errorText && (
        <span
          data-testid="voice-mic-error"
          className="text-[10px] font-bold text-rose-200 bg-rose-950/90 border border-rose-500/50 rounded-lg px-1.5 py-0.5 max-w-[175px] truncate"
        >
          {errorText}
        </span>
      )}
      <button
        type="button"
        disabled={encoding}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onClick={handleClick}
        data-testid={testId}
        className={`min-h-[36px] ${
          compact ? 'px-2.5' : 'px-3'
        } rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-75 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-transform select-none touch-manipulation`}
      >
        {encoding ? (
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
        ) : (
          <Mic className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>
          {encoding
            ? lang === 'fr'
              ? 'Envoi...'
              : 'Sending...'
            : lang === 'fr'
              ? 'Vocal'
              : 'Voice'}
        </span>
      </button>
    </div>
  );
}
