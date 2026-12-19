import { Camera, ImageUp, QrCode, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/LanguageContext';
import { decodeInviteFromRgba, parseAnyInviteInput } from '../../network/invite';

interface QrScannerModalProps {
  open: boolean;
  onScanned: (roomCode: string, passphrase: string) => void;
  onClose: () => void;
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => NativeBarcodeDetector;
  }
}

export function QrScannerModal({ open, onScanned, onClose }: QrScannerModalProps) {
  const { lang, t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onScannedRef = useRef(onScanned);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    onScannedRef.current = onScanned;
  }, [onScanned]);

  useEffect(() => {
    if (!open) return;

    let active = true;
    let stream: MediaStream | null = null;
    let scanTimer: number | null = null;
    let busy = false;

    let nativeDetector: NativeBarcodeDetector | null = null;
    if (typeof window !== 'undefined' && window.BarcodeDetector) {
      try {
        nativeDetector = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        nativeDetector = null;
      }
    }

    const finishWithMatch = (roomCode: string, passphrase: string) => {
      if (!active) return;
      active = false;
      if (scanTimer !== null) window.clearInterval(scanTimer);
      stream?.getTracks().forEach((tr) => tr.stop());
      onScannedRef.current(roomCode, passphrase);
    };

    const startCamera = async () => {
      setErrorMsg(null);
      setStarting(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(
          lang === 'fr'
            ? 'Caméra non disponible dans ce navigateur. Utilisez le bouton photo ci-dessous.'
            : 'Camera not available in this browser. Use the photo button below.',
        );
        setStarting(false);
        return;
      }

      try {
        const [{ default: jsQR }, mediaStream] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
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
          video.setAttribute('playsinline', 'true');
          await video.play();
        }
        setStarting(false);

        scanTimer = window.setInterval(() => {
          if (!active || busy) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (!v || !c || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return;

          busy = true;
          void (async () => {
            try {
              // 1. Fast hardware BarcodeDetector pass when supported (Android Chrome / macOS / iOS 17+)
              if (nativeDetector) {
                try {
                  const codes = await nativeDetector.detect(v);
                  for (const item of codes) {
                    if (item.rawValue) {
                      const parsed = parseAnyInviteInput(item.rawValue);
                      if (parsed) {
                        finishWithMatch(parsed.roomCode, parsed.passphrase);
                        return;
                      }
                    }
                  }
                } catch {
                  // Fall through to universal jsQR pass
                }
              }

              // 2. Universal downscaled jsQR pass (max 640px width = 8x faster & crisp on glossy screens)
              const maxDim = 640;
              const scale = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
              const w = Math.max(1, Math.round(v.videoWidth * scale));
              const h = Math.max(1, Math.round(v.videoHeight * scale));
              c.width = w;
              c.height = h;
              const ctx = c.getContext('2d', { willReadFrequently: true });
              if (!ctx) return;

              ctx.drawImage(v, 0, 0, w, h);
              const imageData = ctx.getImageData(0, 0, w, h);
              const decoded = jsQR(imageData.data, w, h, {
                inversionAttempts: 'attemptBoth',
              });
              if (decoded?.data) {
                const parsed = parseAnyInviteInput(decoded.data);
                if (parsed) {
                  finishWithMatch(parsed.roomCode, parsed.passphrase);
                }
              }
            } finally {
              busy = false;
            }
          })();
        }, 140);
      } catch {
        if (!active) return;
        setErrorMsg(
          lang === 'fr'
            ? 'Accès caméra refusé. Autorisez la caméra ou importez une photo du QR code ci-dessous.'
            : 'Camera access denied. Allow camera permission or pick a photo of the QR code below.',
        );
        setStarting(false);
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (scanTimer !== null) window.clearInterval(scanTimer);
      stream?.getTracks().forEach((tr) => tr.stop());
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [lang, open]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const parsed = await decodeInviteFromRgba(imgData.data, w, h);
      if (parsed) {
        onScannedRef.current(parsed.roomCode, parsed.passphrase);
      } else {
        setErrorMsg(
          lang === 'fr'
            ? 'Aucun QR code Skyjojo valide détecté sur cette image.'
            : 'No valid Skyjojo room QR code found in that image.',
        );
      }
    } catch {
      setErrorMsg(
        lang === 'fr'
          ? 'Impossible de lire cette image.'
          : 'Could not read that image.',
      );
    } finally {
      bitmap?.close();
      e.target.value = '';
    }
  };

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
              {/* High-visibility Casino Scanning Reticle */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-52 h-52 rounded-2xl border-2 border-amber-300 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]" />
              </div>
              {starting && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-xs font-bold text-emerald-300">
                  {lang === 'fr' ? 'Ouverture de la caméra...' : 'Opening camera...'}
                </div>
              )}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhotoSelect(e)}
            data-testid="input-qr-photo"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-testid="btn-scan-qr-photo"
            className="w-full min-h-[42px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-2"
          >
            <ImageUp className="w-4 h-4 text-emerald-400" />
            {lang === 'fr' ? 'Ou choisir une photo / capture du QR' : 'Or pick a QR photo / screenshot'}
          </button>

          <p className="text-[11px] text-slate-400 text-center">
            {lang === 'fr'
              ? 'Visez le QR code affiché sur l’écran de l’hôte : le salon est détecté instantanément.'
              : 'Point at the host’s QR code — the room is recognized automatically.'}
          </p>
        </div>
      </div>
    </div>
  );
}
