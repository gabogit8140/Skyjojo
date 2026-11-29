import { Camera, QrCode, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/LanguageContext';

interface QrScannerModalProps {
  open: boolean;
  onScanned: (roomCode: string, passphrase: string) => void;
  onClose: () => void;
}

function parseScannedInvite(raw: string): { roomCode: string; passphrase: string } | null {
  try {
    const trimmed = raw.trim();
    const hashIdx = trimmed.indexOf('#');
    const queryPart = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : trimmed;
    const params = new URLSearchParams(queryPart);
    const roomCode = params.get('room')?.trim().toUpperCase();
    const passphrase = params.get('pass')?.trim();
    if (roomCode && passphrase && roomCode.length >= 4 && passphrase.length >= 4) {
      return { roomCode, passphrase };
    }
    return null;
  } catch {
    return null;
  }
}

export function QrScannerModal({ open, onScanned, onClose }: QrScannerModalProps) {
  const { lang, t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    if (!open) return;

    let active = true;
    let stream: MediaStream | null = null;
    let scanTimer: number | null = null;

    const startCamera = async () => {
      setErrorMsg(null);
      setStarting(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(
          lang === 'fr'
            ? 'Caméra non disponible dans ce navigateur.'
            : 'Camera is not available in this browser.',
        );
        setStarting(false);
        return;
      }

      try {
        const [{ default: jsQR }, mediaStream] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          }),
        ]);

        if (!active) {
          mediaStream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        stream = mediaStream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = mediaStream;
          await video.play();
        }
        setStarting(false);

        scanTimer = window.setInterval(() => {
          if (!active) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (!v || !c || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return;

          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;

          ctx.drawImage(v, 0, 0, c.width, c.height);
          const imageData = ctx.getImageData(0, 0, c.width, c.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded?.data) {
            const parsed = parseScannedInvite(decoded.data);
            if (parsed) {
              active = false;
              if (scanTimer !== null) window.clearInterval(scanTimer);
              stream?.getTracks().forEach((tr) => tr.stop());
              onScanned(parsed.roomCode, parsed.passphrase);
            }
          }
        }, 180);
      } catch {
        if (!active) return;
        setErrorMsg(
          lang === 'fr'
            ? 'Accès à la caméra refusé. Autorisez la caméra dans les réglages pour scanner le QR code.'
            : 'Camera access denied. Allow camera permission in settings to scan the QR code.',
        );
        setStarting(false);
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (scanTimer !== null) window.clearInterval(scanTimer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [lang, onScanned, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'fr' ? 'Scanner le QR code du salon' : 'Scan Room QR Code'}
      data-testid="qr-scanner-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-zoom w-full max-w-sm rounded-3xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-extrabold text-white">
              {lang === 'fr' ? 'Scanner le QR Code' : 'Scan Room QR Code'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.game.close}
            data-testid="btn-close-qr-scanner"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {errorMsg ? (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-xs font-semibold text-rose-300 text-center space-y-2">
              <Camera className="w-6 h-6 mx-auto" />
              <p>{errorMsg}</p>
            </div>
          ) : (
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-slate-950 border-2 border-emerald-400/60">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />
              {/* Scanning Reticle Overlay */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-48 h-48 rounded-2xl border-2 border-amber-300/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]" />
              </div>
              {starting && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-xs font-bold text-emerald-300">
                  {lang === 'fr' ? 'Ouverture de la caméra...' : 'Opening camera...'}
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-400 text-center">
            {lang === 'fr'
              ? 'Visez le QR code affiché sur l’écran de l’hôte pour remplir automatiquement le salon.'
              : 'Point your camera at the host’s QR code to automatically fill in the room credentials.'}
          </p>
        </div>
      </div>
    </div>
  );
}
