import { Check, Mic, X } from 'lucide-react';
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

export function VoiceRecorderButton({
  onSendVoice,
  compact = false,
  testId = 'btn-walkie-talkie',
}: VoiceRecorderButtonProps) {
  const { lang } = useI18n();
  const [recording, setRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [elapsedTenths, setElapsedTenths] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  const recorderRef = useRef<ActiveVoiceRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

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

  const handleStart = async () => {
    if (recording) return;
    setErrorText(null);
    try {
      const rec = await startVoiceBragRecorder({
        onLevel: (lvl) => setMicLevel(lvl),
        onAutoStop: (clip) => {
          clearTimer();
          recorderRef.current = null;
          setRecording(false);
          setMicLevel(0);
          setElapsedTenths(0);
          onSendVoice(clip.audioDataUrl, clip.durationMs);
        },
      });
      recorderRef.current = rec;
      setRecording(true);
      setElapsedTenths(0);
      timerRef.current = window.setInterval(() => {
        setElapsedTenths((prev) => Math.min(50, prev + 1));
      }, 100);
    } catch (err) {
      setRecording(false);
      const code = err instanceof VoiceMicError ? err.code : 'BUSY';
      if (code === 'PERMISSION_DENIED') {
        setErrorText(
          lang === 'fr'
            ? 'Autorisez le micro (Réglages > Safari > Micro)'
            : 'Allow mic in Settings > Safari > Microphone',
        );
      } else if (code === 'INSECURE_CONTEXT') {
        setErrorText(lang === 'fr' ? 'HTTPS requis pour le micro' : 'HTTPS required for mic');
      } else {
        setErrorText(lang === 'fr' ? 'Micro indisponible' : 'Mic unavailable');
      }
      window.setTimeout(() => setErrorText(null), 4200);
    }
  };

  const handleSend = async () => {
    clearTimer();
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    setMicLevel(0);
    setElapsedTenths(0);
    if (!rec) return;
    const clip = await rec.stopAndEncode();
    if (clip) {
      onSendVoice(clip.audioDataUrl, clip.durationMs);
    }
  };

  const handleCancel = () => {
    clearTimer();
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setMicLevel(0);
    setElapsedTenths(0);
  };

  if (recording) {
    return (
      <div className="inline-flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => void handleSend()}
          data-testid="btn-send-voice-clip"
          className="min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-2 shadow-md"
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
          className="min-w-[34px] min-h-[36px] rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1 shrink-0">
      {errorText && (
        <span
          data-testid="voice-mic-error"
          className="text-[10px] font-bold text-rose-400 px-1 max-w-[165px] truncate"
        >
          {errorText}
        </span>
      )}
      <button
        type="button"
        onClick={() => void handleStart()}
        data-testid={testId}
        className={`min-h-[36px] ${
          compact ? 'px-2.5' : 'px-3'
        } rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-transform`}
      >
        <Mic className="w-3.5 h-3.5 shrink-0" />
        <span>{lang === 'fr' ? 'Vocal' : 'Voice'}</span>
      </button>
    </div>
  );
}
