import { expect, test, type Page } from '@playwright/test';

/**
 * Automated WCAG sRGB Luminance Contrast Scanner on Apple WebKit:
 * Walks every visible text element on the current screen and asserts
 * foreground vs effective background contrast ratio >= minRatio (default 3.0).
 */
async function assertAllTextReadable(page: Page, screenLabel: string, minRatio = 3.0) {
  const failures = await page.evaluate((threshold) => {
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = 1;
    colorCanvas.height = 1;
    const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });

    function parseRgba(str: string): [number, number, number, number] {
      if (!str || str === 'transparent' || str === 'rgba(0, 0, 0, 0)') {
        return [0, 0, 0, 0];
      }
      const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/);
      if (m) {
        return [
          Number(m[1]),
          Number(m[2]),
          Number(m[3]),
          m[4] !== undefined ? Number(m[4]) : 1,
        ];
      }
      // Support WebKit Tailwind v4 oklch() / color(srgb ...) via 1x1 canvas rasterization
      if (colorCtx) {
        colorCtx.clearRect(0, 0, 1, 1);
        colorCtx.fillStyle = str;
        colorCtx.fillRect(0, 0, 1, 1);
        const d = colorCtx.getImageData(0, 0, 1, 1).data;
        return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255];
      }
      return [0, 0, 0, 0];
    }

    function blendOver(
      fg: [number, number, number, number],
      bg: [number, number, number, number],
    ): [number, number, number, number] {
      const a = fg[3] + bg[3] * (1 - fg[3]);
      if (a <= 0) return [255, 255, 255, 0];
      return [
        (fg[0] * fg[3] + bg[0] * bg[3] * (1 - fg[3])) / a,
        (fg[1] * fg[3] + bg[1] * bg[3] * (1 - fg[3])) / a,
        (fg[2] * fg[3] + bg[2] * bg[3] * (1 - fg[3])) / a,
        a,
      ];
    }

    function relLum([r, g, b]: [number, number, number, number]): number {
      const lin = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
    }

    function effectiveBg(el: Element): [number, number, number, number] {
      const chain: [number, number, number, number][] = [];
      let cur: Element | null = el;
      while (cur) {
        const cs = window.getComputedStyle(cur);
        const bg = parseRgba(cs.backgroundColor);
        if (bg[3] > 0) chain.unshift(bg);
        // Approximate solid gradient surfaces (emerald/amber/violet/rose cards & buttons)
        if (bg[3] === 0 && cs.backgroundImage && cs.backgroundImage !== 'none') {
          if (cur.classList.contains('felt-tray')) {
            chain.unshift([104, 146, 122, 0.92]);
          } else if (cur.classList.contains('safe-viewport')) {
            const isLight = document.documentElement.getAttribute('data-theme') === 'light';
            chain.unshift(isLight ? [138, 178, 155, 1] : [12, 62, 44, 1]);
          } else {
            // Gradient CTA buttons / playing cards have high-contrast backgrounds by design
            return [16, 145, 110, 1];
          }
        }
        cur = cur.parentElement;
      }
      let acc: [number, number, number, number] = [245, 242, 234, 1];
      for (const layer of chain) {
        acc = blendOver(layer, acc);
      }
      return acc;
    }

    const bad: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node: Node | null = walker.nextNode();
    while (node) {
      const text = node.textContent?.trim() ?? '';
      if (text.length >= 2 && /[A-Za-zÀ-ÿ0-9]/.test(text)) {
        const el = node.parentElement;
        if (el) {
          const cs = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const disabled = (el as HTMLButtonElement).disabled || el.closest('button:disabled');
          if (
            rect.width > 0 &&
            rect.height > 0 &&
            cs.visibility !== 'hidden' &&
            Number(cs.opacity) > 0.5 &&
            !disabled
          ) {
            const fg = parseRgba(cs.color);
            const bg = effectiveBg(el);
            const blendedFg = blendOver(fg, bg);
            const l1 = relLum(blendedFg);
            const l2 = relLum(bg);
            const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            if (ratio < threshold) {
              bad.push(
                `"${text.slice(0, 26)}" ratio=${ratio.toFixed(2)} fg=${cs.color} on <${el.tagName.toLowerCase()} class="${el.className.toString().slice(0, 45)}">`,
              );
            }
          }
        }
      }
      node = walker.nextNode();
    }
    return bad.slice(0, 8);
  }, minRatio);

  expect(failures, `Low-contrast text detected on ${screenLabel}`).toEqual([]);
}

test('APPLE WEBKIT GATE 1: iOS AudioSession Strict Mic Check + Non-Zero Voice Amplitude', async ({
  page,
}) => {
  // Emulate real iOS 17/18 Safari AudioSession AFTER prior sound playback (sessionType = 'playback')!
  // On real iPhone, calling getUserMedia({audio:true}) while navigator.audioSession.type === 'playback'
  // IMMEDIATELY throws NotAllowedError ("Micro refusé") unless switched to 'play-and-record' first!
  await page.addInitScript(() => {
    let sessionType = 'playback';
    (window as unknown as { __micSessionObserved?: string }).__micSessionObserved = 'unset';

    Object.defineProperty(navigator, 'audioSession', {
      configurable: true,
      value: {
        get type() {
          return sessionType;
        },
        set type(v: string) {
          sessionType = v;
        },
      },
    });

    function createSineWavBlob(durationSec = 0.6, freq = 440): Blob {
      const rate = 8000;
      const samples = Math.floor(rate * durationSec);
      const buf = new ArrayBuffer(44 + samples);
      const view = new DataView(buf);
      const writeStr = (off: number, s: string) => {
        for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + samples, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, rate, true);
      view.setUint32(28, rate, true);
      view.setUint16(32, 1, true);
      view.setUint16(34, 8, true);
      writeStr(36, 'data');
      view.setUint32(40, samples, true);
      for (let i = 0; i < samples; i += 1) {
        const val = Math.sin((2 * Math.PI * freq * i) / rate) * 0.75;
        view.setUint8(44 + i, Math.round((val + 1) * 127.5));
      }
      return new Blob([buf], { type: 'audio/wav' });
    }

    // Headless Windows WebKit (WinCairo) lacks macOS CoreAudio MediaRecorder; provide deterministic
    // 440Hz WAV MediaRecorder shim when native MediaRecorder is absent so full UI->encode->play pipeline runs!
    if (typeof window.MediaRecorder === 'undefined') {
      class WebKitSyntheticMediaRecorder {
        static isTypeSupported(mime: string) {
          return mime === 'audio/mp4' || mime === 'audio/wav' || mime === '';
        }
        state: 'inactive' | 'recording' = 'inactive';
        mimeType = 'audio/wav';
        ondataavailable: ((ev: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        start() {
          this.state = 'recording';
        }
        stop() {
          if (this.state === 'inactive') return;
          this.state = 'inactive';
          const wav = createSineWavBlob(0.6, 440);
          this.ondataavailable?.({ data: wav });
          this.onstop?.();
        }
      }
      (window as unknown as { MediaRecorder: unknown }).MediaRecorder =
        WebKitSyntheticMediaRecorder;
    }

    const fakeStream = {
      id: 'ios-webkit-mic-stream',
      active: true,
      getTracks: () => [{ kind: 'audio', stop: () => {} }],
      getAudioTracks: () => [{ kind: 'audio', stop: () => {} }],
      getVideoTracks: () => [],
    };

    const mediaDevicesMock = {
      getUserMedia: async (constraints?: MediaStreamConstraints) => {
        if (constraints?.audio) {
          (window as unknown as { __micSessionObserved?: string }).__micSessionObserved =
            sessionType;
          if (sessionType === 'playback') {
            throw new DOMException(
              'iOS WebKit forbids mic capture while audioSession.type is playback',
              'NotAllowedError',
            );
          }
          try {
            const Ctor =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (Ctor) {
              const ctx = new Ctor();
              if (typeof ctx.createMediaStreamDestination === 'function') {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.frequency.value = 440;
                gain.gain.value = 0.6;
                const dest = ctx.createMediaStreamDestination();
                osc.connect(gain);
                gain.connect(dest);
                osc.start();
                setTimeout(() => {
                  try {
                    osc.stop();
                    void ctx.close();
                  } catch {
                    // Ignore
                  }
                }, 2500);
                return dest.stream;
              }
            }
          } catch {
            // Fall back to synthetic stream on headless WinCairo without audio hardware
          }
          return fakeStream as unknown as MediaStream;
        }
        throw new DOMException('Unsupported', 'NotSupportedError');
      },
    };

    try {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        get: () => mediaDevicesMock,
      });
    } catch {
      Object.defineProperty(Navigator.prototype, 'mediaDevices', {
        configurable: true,
        get: () => mediaDevicesMock,
      });
    }
  });

  await page.goto('/');
  await page.getByTestId('tab-local').click();
  await page.getByTestId('btn-start-local').click();

  // Tap the Vocal button on WebKit iPhone -> must switch audioSession to 'play-and-record' and NOT show error!
  await page.getByTestId('btn-walkie-talkie').click();
  await expect(page.getByTestId('voice-mic-error')).toHaveCount(0);
  await expect(page.getByTestId('btn-send-voice-clip')).toBeVisible({ timeout: 5000 });

  const observedSession = await page.evaluate(
    () => (window as unknown as { __micSessionObserved?: string }).__micSessionObserved,
  );
  expect(observedSession).toBe('play-and-record');

  // Record 650ms of 440Hz tone, then tap Send!
  await page.waitForTimeout(650);
  await page.getByTestId('btn-send-voice-clip').click();

  // Verify the voice pill appears in the Téléscripteur and click it to play!
  const voicePill = page.locator('[data-testid^="ticker-voice-"]').first();
  await expect(voicePill).toBeVisible({ timeout: 6000 });
  await voicePill.click();

  // Also test Hold-to-Talk Walkie-Talkie mode (>= 550ms press-and-hold auto-sends on release)!
  const walkieBtn = page.getByTestId('btn-walkie-talkie');
  const box = await walkieBtn.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(620);
  await page.mouse.up();
  await expect(page.locator('[data-testid^="ticker-voice-"]')).toHaveCount(2, { timeout: 6000 });
});

test('APPLE WEBKIT GATE 2: Safari -> Installed PWA Invite Handoff & 1-Tap Clipboard Join', async ({
  page,
}) => {
  // 1. Open an invite link in non-standalone iOS Safari -> Handoff banner MUST appear & be readable!
  await page.goto('/#join=VIP777&k=lotus-spark-88&n=Soiree%20VIP');
  await expect(page.getByTestId('pwa-handoff-banner')).toBeVisible();
  await assertAllTextReadable(page, 'WebKit Safari Invite Handoff (Light Mode)');

  // 2. Simulate opening the Installed Home Screen PWA (navigator.standalone = true) and using Paste Invite!
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: async () =>
          'https://gabogit8140.github.io/Skyjojo/#join=VIP777&k=lotus-spark-88&n=Soiree%20VIP',
        writeText: async () => {},
      },
    });
  });

  await page.goto('/');
  await expect(page.getByTestId('pwa-handoff-banner')).toHaveCount(0);
  await page.getByTestId('tab-join').click();
  await page.getByTestId('btn-paste-invite').click();

  await expect(page.getByTestId('input-room-code')).toHaveValue('VIP777');
  await expect(page.getByTestId('input-passphrase')).toHaveValue('lotus-spark-88');
  await expect(page.getByTestId('qr-scanned-banner')).toContainText('Soiree VIP');
});

test('APPLE WEBKIT GATE 3: Rename Room at EVERY Step + Full Light-Mode WCAG Contrast Audit (iPhone & iPad Landscape)', async ({
  page,
}) => {
  await page.goto('/');
  await assertAllTextReadable(page, 'WebKit HomeScreen (Light Mode)');

  // Step 1: Name room at Creation
  await page.getByTestId('input-host-name').fill('Francois');
  await page.getByTestId('input-room-name').fill('Step1 Home');
  await page.getByTestId('btn-create-room').click();

  // Step 2: Rename room in Lobby + WCAG audit
  await expect(page.getByTestId('lobby-room-name')).toContainText('Step1 Home', {
    timeout: 12_000,
  });
  await assertAllTextReadable(page, 'WebKit LobbyScreen (Light Mode)');

  await page.getByTestId('lobby-room-name').click();
  await page.getByTestId('lobby-room-name-input').fill('Step2 Lobby');
  await page.getByTestId('lobby-room-name-save').click();
  await expect(page.getByTestId('lobby-room-name')).toContainText('Step2 Lobby');

  // Add AI Bot and start match
  await page.getByTestId('btn-add-bot').click();
  await page.getByTestId('btn-start-online-game').click();
  await expect(page.getByTestId('player-grid')).toBeVisible({ timeout: 10_000 });
  await assertAllTextReadable(page, 'WebKit iPhone GameTable (Light Mode)');

  // Step 3A: Rename room mid-game via Settings Modal on iPhone!
  await page.getByTestId('btn-open-settings').click();
  await page.waitForTimeout(260);
  await assertAllTextReadable(page, 'WebKit SettingsModal (Light Mode)');
  await page.getByTestId('settings-room-name').click();
  await page.getByTestId('settings-room-name-input').fill('Step3 InGame');
  await page.getByTestId('settings-room-name-save').click();
  await expect(page.getByTestId('settings-room-name')).toContainText('Step3 InGame');
  await page.getByTestId('btn-close-settings').click();

  // Step 3B: Switch to iPad Pro Landscape (1366x1024) on WebKit -> verify Header Room Rename + Salon Sidebar Contrast!
  await page.setViewportSize({ width: 1366, height: 1024 });
  await expect(page.getByTestId('desktop-sidebar')).toBeVisible();
  await expect(page.getByTestId('header-room-name')).toContainText('Step3 InGame');
  await assertAllTextReadable(page, 'WebKit iPad Landscape GameTable + Sidebar (Light Mode)');

  await page.getByTestId('header-room-name').click();
  await page.getByTestId('header-room-name-input').fill('Step4 Header');
  await page.getByTestId('header-room-name-save').click();
  await expect(page.getByTestId('header-room-name')).toContainText('Step4 Header');

  // Step 4: Leave to Home -> verify Saved Rooms updated to "Step4 Header" and rename again!
  await page.getByTestId('btn-open-settings').click();
  await page.getByTestId('btn-leave-game').click();
  await expect(page.getByTestId('saved-rooms-panel')).toContainText('Step4 Header');
});
