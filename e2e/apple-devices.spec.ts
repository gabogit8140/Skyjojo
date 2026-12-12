import { expect, test } from '@playwright/test';

const ARTIFACT_DIR =
  'C:/Users/Francois.Gaborel/.gemini/antigravity/brain/7681e650-aec3-4bf4-ba01-871f60ad872f';

interface DeviceProfile {
  name: string;
  slug: string;
  width: number;
  height: number;
  insets: { top: number; bottom: number; left: number; right: number };
}

const APPLE_DEVICES: DeviceProfile[] = [
  {
    name: 'iPhone 16 Pro Max Portrait (Dynamic Island + Home Bar)',
    slug: 'iphone-promax-portrait',
    width: 430,
    height: 932,
    insets: { top: 59, bottom: 34, left: 0, right: 0 },
  },
  {
    name: 'iPhone 16 Pro Max Landscape (Side Dynamic Island + Home Bar)',
    slug: 'iphone-promax-landscape',
    width: 932,
    height: 430,
    insets: { top: 0, bottom: 21, left: 59, right: 59 },
  },
  {
    name: 'iPhone 15 Pro Portrait (Dynamic Island + Home Bar)',
    slug: 'iphone-portrait',
    width: 393,
    height: 852,
    insets: { top: 59, bottom: 34, left: 0, right: 0 },
  },
  {
    name: 'iPhone 15 Pro Landscape (Side Dynamic Island + Home Bar)',
    slug: 'iphone-landscape',
    width: 852,
    height: 393,
    insets: { top: 0, bottom: 21, left: 59, right: 59 },
  },
  {
    name: 'iPad Pro 13" Portrait (Status + Home Bar)',
    slug: 'ipad-pro-portrait',
    width: 1024,
    height: 1366,
    insets: { top: 24, bottom: 20, left: 0, right: 0 },
  },
  {
    name: 'iPad Pro 13" Landscape (Status + Home Bar)',
    slug: 'ipad-pro-landscape',
    width: 1366,
    height: 1024,
    insets: { top: 24, bottom: 20, left: 0, right: 0 },
  },
  {
    name: 'MacBook Air 13-inch',
    slug: 'macbook-air',
    width: 1280,
    height: 800,
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  },
];

for (const device of APPLE_DEVICES) {
  test(`UI & Safe-Area Ergonomics on ${device.name}`, async ({ page }) => {
    await page.setViewportSize({ width: device.width, height: device.height });
    await page.goto('/');

    // Inject Apple hardware safe-area insets (Dynamic Island & Home Indicator black bar)
    await page.addStyleTag({
      content: `:root {
        --sat: ${device.insets.top}px !important;
        --sab: ${device.insets.bottom}px !important;
        --sal: ${device.insets.left}px !important;
        --sar: ${device.insets.right}px !important;
      }`,
    });

    // Helper to assert zero overflow & zero overlap with hardware safe zones
    const assertSafeBounds = async (phaseLabel: string) => {
      const metrics = await page.evaluate((insets) => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const doc = document.documentElement;
        const overflowX = doc.scrollWidth - vw;
        const overflowY = doc.scrollHeight - vh;

        const violations: string[] = [];
        const interactive = Array.from(
          document.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [data-testid^="grid-card-"], [data-testid="opponent-carousel"]',
          ),
        );

        for (const el of interactive) {
          // Horizontally scrolled pills inside the opponent carousel are clipped by their scroll container;
          // the carousel container itself is checked for safe-area clearance.
          if (el.dataset.testid?.startsWith('opponent-pill-')) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          // Check safe zone clearance (1px rounding tolerance)
          if (r.top < insets.top - 1) {
            violations.push(`TOP_CUTOUT(${el.dataset.testid || el.innerText.slice(0, 15)}): top=${r.top} < ${insets.top}`);
          }
          if (r.bottom > vh - insets.bottom + 1) {
            violations.push(`BOTTOM_HOMEBAR(${el.dataset.testid || el.innerText.slice(0, 15)}): bottom=${r.bottom} > ${vh - insets.bottom}`);
          }
          if (r.left < insets.left - 1) {
            violations.push(`LEFT_CUTOUT(${el.dataset.testid || el.innerText.slice(0, 15)}): left=${r.left} < ${insets.left}`);
          }
          if (r.right > vw - insets.right + 1) {
            violations.push(`RIGHT_CUTOUT(${el.dataset.testid || el.innerText.slice(0, 15)}): right=${r.right} > ${vw - insets.right}`);
          }
        }

        return { overflowX, overflowY, violations };
      }, device.insets);

      expect(metrics.overflowX, `${device.name} (${phaseLabel}) horizontal overflow`).toBeLessThanOrEqual(1);
      expect(metrics.overflowY, `${device.name} (${phaseLabel}) vertical overflow`).toBeLessThanOrEqual(1);
      expect(metrics.violations, `${device.name} (${phaseLabel}) safe-area violations`).toEqual([]);
    };

    // 1. Verify Home Screen & EN/FR language toggle + Rules Helper Modal
    await expect(page.getByTestId('tab-local')).toBeVisible();
    await assertSafeBounds('HomeScreen');

    if (device.slug === 'iphone-promax-portrait') {
      await page.getByTestId('lang-fr').click();
      await expect(page.getByTestId('btn-home-rules')).toContainText('Règles');
      await page.getByTestId('btn-home-rules').click();
      await expect(page.getByTestId('rules-modal')).toBeVisible();
      await page.getByTestId('rules-modal').getByRole('button').first().click();
      await page.getByTestId('lang-en').click();
      await expect(page.getByTestId('btn-home-rules')).toContainText('Rules');
    }

    // 2. Start Same-Device 5-player game (shows 4 opponent boards in carousel on EVERY device!)
    await page.getByTestId('tab-local').click();
    const addBtn = page.getByRole('button', { name: '+' });
    for (let i = 0; i < 3; i += 1) {
      await addBtn.click();
    }
    await page.getByTestId('btn-start-local').click();
    await expect(page.getByTestId('player-grid')).toBeVisible();
    await expect(page.getByTestId('opponent-carousel')).toBeVisible();
    await assertSafeBounds('InitialFlip-P1');

    // 3. Flip 2 cards for all 5 players -> enters PLAYING
    for (let p = 0; p < 5; p += 1) {
      await page.getByTestId('grid-card-0').click();
      await page.getByTestId('grid-card-1').click();
      if (await page.getByTestId('pass-curtain').isVisible()) {
        await page.getByTestId('btn-ready-turn').click();
      }
    }

    // 5. Verify active Game Table, Opponent Carousel & Draw from Deck
    await expect(page.getByTestId('opponent-carousel')).toBeVisible();
    await expect(page.getByTestId('btn-draw-deck')).toBeEnabled();
    await page.getByTestId('btn-draw-deck').click();
    await expect(page.getByTestId('held-drawn-card')).toBeVisible();
    await assertSafeBounds('Playing-HoldingCard');

    // Capture visual proof screenshot into artifact directory
    await page.screenshot({
      path: `${ARTIFACT_DIR}/e2e_v7_${device.slug}.png`,
    });

    // Verify always-visible own score & Chat/Brag drawer on iPhone 16 Pro Max Portrait
    if (device.slug === 'iphone-promax-portrait') {
      await expect(page.getByTestId('mobile-own-score')).toBeVisible();
      await page.getByTestId('btn-open-chat').click();
      await expect(page.getByTestId('chat-drawer')).toBeVisible();
      await page.getByTestId('input-chat-message').fill('Watch this clear!');
      await page.getByTestId('btn-send-chat').click();
      await expect(page.getByTestId('chat-drawer')).toContainText('Watch this clear!');
      await page.getByTestId('btn-react-fire').click();
      await expect(page.getByTestId('reaction-toast')).toBeVisible();
    }

    // Complete move by placing card into slot 2
    await page.getByTestId('grid-card-2').click();
  });
}

test('Multi-Player (6 Players) Opponent Zoom Modal & All-Boards Gallery on iPhone 16 Pro Max', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto('/');
  await page.addStyleTag({
    content: `:root { --sat: 59px !important; --sab: 34px !important; --sal: 0px !important; --sar: 0px !important; }`,
  });

  // Start a 6-player Same-Device game
  await page.getByTestId('tab-local').click();
  const addBtn = page.getByRole('button', { name: '+' });
  for (let i = 0; i < 4; i += 1) {
    await addBtn.click();
  }
  await page.getByTestId('btn-start-local').click();

  // Flip 2 cards for Player 1 & Player 2 so opponents have revealed cards to inspect
  await page.getByTestId('grid-card-0').click();
  await page.getByTestId('grid-card-1').click();
  await page.getByTestId('btn-ready-turn').click();
  await page.getByTestId('grid-card-0').click();
  await page.getByTestId('grid-card-1').click();
  await page.getByTestId('btn-ready-turn').click();

  // Tap the first opponent pod to open the frosted-glass Zoom Inspector
  await page.locator('[data-testid^="opponent-pill-"]').first().click();
  await expect(page.getByTestId('opponent-zoom-modal')).toBeVisible();
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_v7_zoom_iphone_promax.png` });

  // Switch to Next opponent via Next button, then toggle All-Boards Gallery
  await page.getByTestId('btn-zoom-next').click();
  await page.getByTestId('btn-toggle-gallery').click();
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_v7_gallery_iphone_promax.png` });

  // Close zoom modal cleanly
  await page.getByTestId('btn-close-zoom').click();
  await expect(page.getByTestId('opponent-zoom-modal')).toBeHidden();
});

test('Light & Dark Mode Toggle + Visual Rendering on iPhone 16 Pro Max & MacBook Air', async ({ page }) => {
  // 1. iPhone 16 Pro Max Portrait in Light Mode
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto('/');
  await page.addStyleTag({
    content: `:root { --sat: 59px !important; --sab: 34px !important; --sal: 0px !important; --sar: 0px !important; }`,
  });

  // Light Mode is now the DEFAULT on launch! Capture Home Screen in Light Mode
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_light_audit_home.png` });

  // Start local 5-player game & flip 2 cards each so carousel shows 4 readable boards in Light Mode!
  await page.getByTestId('tab-local').click();
  const addBtn = page.getByRole('button', { name: '+' });
  for (let i = 0; i < 3; i += 1) {
    await addBtn.click();
  }
  await page.getByTestId('btn-start-local').click();
  for (let p = 0; p < 5; p += 1) {
    await page.getByTestId('grid-card-0').click();
    await page.getByTestId('grid-card-1').click();
    if (await page.getByTestId('pass-curtain').isVisible()) {
      await page.getByTestId('btn-ready-turn').click();
    }
  }
  await page.getByTestId('btn-draw-deck').click();
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_v7_light_iphone_promax.png` });

  // Audit Chat Drawer & Settings Modal in Light Mode
  await page.getByTestId('btn-open-chat').click();
  await expect(page.getByTestId('chat-drawer')).toBeVisible();
  await page.getByTestId('input-chat-message').fill('Light mode readability check!');
  await page.getByTestId('btn-send-chat').click();
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_light_audit_chat.png` });
  await page.getByTestId('btn-close-chat').click();

  await page.getByTestId('btn-open-settings').click();
  await expect(page.getByTestId('settings-modal')).toBeVisible();
  await page.waitForTimeout(260);
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_light_audit_settings.png` });
  await page.getByTestId('btn-close-settings').click();

  // 2. MacBook Air in Light Mode (Riviera Sunlit Casino)
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addStyleTag({
    content: `:root { --sat: 0px !important; --sab: 0px !important; --sal: 0px !important; --sar: 0px !important; }`,
  });
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_v7_light_macbook_air.png` });

  // Open Settings wheel modal and toggle to Dark Mode (Monte Carlo Emerald Velvet)
  await page.getByTestId('btn-open-settings').click();
  await expect(page.getByTestId('settings-modal')).toBeVisible();
  await page.getByTestId('btn-theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByTestId('btn-close-settings').click();
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_v12_dark_macbook_air.png` });

  // Capture Monte Carlo Dark on iPhone 16 Pro Max as well
  await page.setViewportSize({ width: 430, height: 932 });
  await page.addStyleTag({
    content: `:root { --sat: 59px !important; --sab: 34px !important; --sal: 0px !important; --sar: 0px !important; }`,
  });
  await page.screenshot({ path: `${ARTIFACT_DIR}/e2e_v12_dark_iphone_promax.png` });

  // 3. Verify Auto-Save & Resume Later across page reload!
  await page.reload();
  await expect(page.getByTestId('resume-match-card')).toBeVisible();
  await page.getByTestId('btn-resume-saved').click();
  await expect(page.getByTestId('player-grid')).toBeVisible();
});

test('LIVE MULTIPLAYER E2E: Create Room -> Scan Actual QR Image -> Approve -> Chat -> Saved Room Ping', async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const hostContext = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const guestContext = await browser.newContext({ viewport: { width: 430, height: 932 } });

  const hostPage = await hostContext.newPage();
  const guestPage = await guestContext.newPage();

  // Inject synthetic 2.2s 440Hz microphone stream on both Host and Guest to test real multi-chunk E2EE voice transport!
  const installSyntheticMic = async (p: typeof hostPage) => {
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: async () => {
            const ctx = new AudioContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = 440;
            gain.gain.value = 0.35;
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
            }, 3500);
            return dest.stream;
          },
        },
      });
    });
  };
  await installSyntheticMic(hostPage);
  await installSyntheticMic(guestPage);

  await hostPage.goto('/');
  await guestPage.goto('/');

  // 1. Host creates a named online room ("Friday Casino")
  await hostPage.getByTestId('input-host-name').fill('Alice');
  await hostPage.getByTestId('input-room-name').fill('Friday Casino');
  await hostPage.getByTestId('btn-create-room').click();
  await expect(hostPage.getByTestId('btn-start-online-game')).toBeVisible({ timeout: 12_000 });
  await expect(hostPage.getByTestId('lobby-room-name')).toContainText('Friday Casino');

  // Open QR Code in Host Lobby and extract the real PNG image bytes
  await hostPage.getByRole('button', { name: /QR/i }).click();
  const qrImg = hostPage.locator('img[alt="Room Invite QR Code"]');
  await expect(qrImg).toBeVisible();
  const dataUrl = await qrImg.getAttribute('src');
  expect(dataUrl).toBeTruthy();
  const base64Png = (dataUrl ?? '').split(',')[1] ?? '';
  const qrBuffer = Buffer.from(base64Png, 'base64');

  // 2. Guest enters name, opens QR Scanner modal, and scans the actual Host QR PNG!
  await guestPage.getByTestId('tab-join').click();
  await guestPage.getByTestId('input-guest-name').fill('Bob');
  await guestPage.getByTestId('btn-scan-qr').click();
  await expect(guestPage.getByTestId('qr-scanner-modal')).toBeVisible();

  await guestPage.getByTestId('input-qr-photo').setInputFiles({
    name: 'invite-qr.png',
    mimeType: 'image/png',
    buffer: qrBuffer,
  });

  // 3. Host receives Bob's encrypted JOIN_REQUEST in the Waiting Room & approves!
  const approveBtn = hostPage.getByRole('button', { name: 'Approve Bob' });
  await expect(approveBtn).toBeVisible({ timeout: 15_000 });
  await hostPage.screenshot({ path: `${ARTIFACT_DIR}/e2e_v13_light_accept_invitee.png` });
  await approveBtn.click();

  // Guest lands directly inside the synced Lobby with Room Name + Bottom Téléscripteur visible!
  await expect(guestPage.getByTestId('btn-open-lobby-chat')).toBeVisible({ timeout: 12_000 });
  await expect(guestPage.getByTestId('lobby-room-name')).toContainText('Friday Casino');
  await expect(guestPage.getByTestId('telescripteur-bar')).toBeVisible();

  // 4. Live encrypted Table Chat & 1-Tap Téléscripteur Brag between Host & Guest!
  await guestPage.getByTestId('btn-ticker-brag-fire').click();
  await expect(hostPage.getByTestId('telescripteur-bar')).toContainText('Bob:');

  await guestPage.getByTestId('btn-open-lobby-chat').click();
  await guestPage.getByTestId('input-chat-message').fill('Hello from QR scan!');
  await guestPage.getByTestId('btn-send-chat').click();
  await guestPage.getByTestId('btn-close-chat').click();

  await hostPage.getByTestId('btn-open-lobby-chat').click();
  await expect(
    hostPage.getByTestId('chat-drawer').getByText('Hello from QR scan!'),
  ).toBeVisible({ timeout: 10_000 });
  await hostPage.getByTestId('input-chat-message').fill('Welcome Bob!');
  await hostPage.getByTestId('btn-send-chat').click();
  await hostPage.getByTestId('btn-close-chat').click();

  // 5. Host starts Round 1 and both browsers transition to GameTable!
  await hostPage.getByTestId('btn-start-online-game').click();
  await expect(hostPage.getByTestId('player-grid')).toBeVisible({ timeout: 10_000 });
  await expect(guestPage.getByTestId('player-grid')).toBeVisible({ timeout: 10_000 });

  // 5B. LIVE MULTI-CHUNK ENCRYPTED AUDIO CHAT E2E: Guest records 1.3s voice clip (>20KB -> chunked QoS-1 WSS) -> Host receives & plays!
  await guestPage.getByTestId('btn-walkie-talkie').click();
  await expect(guestPage.getByTestId('btn-send-voice-clip')).toBeVisible();
  await guestPage.waitForTimeout(1300);
  await guestPage.getByTestId('btn-send-voice-clip').click();

  const hostVoicePill = hostPage.locator('[data-testid^="ticker-voice-"]').first();
  await expect(hostVoicePill).toBeVisible({ timeout: 12_000 });
  await expect(hostVoicePill).toContainText('Bob');
  await hostVoicePill.click();

  const guestVoicePill = guestPage.locator('[data-testid^="ticker-voice-"]').first();
  await expect(guestVoicePill).toBeVisible({ timeout: 12_000 });

  // 6. Both return to Home Screen -> verify Named Saved Rooms, Rename, & Live Play-Again Notification!
  await guestPage.getByTestId('btn-open-settings').click();
  await guestPage.getByTestId('btn-leave-game').click();
  await expect(guestPage.getByTestId('saved-rooms-panel')).toContainText('Friday Casino');

  await hostPage.getByTestId('btn-open-settings').click();
  await hostPage.getByTestId('btn-leave-game').click();
  await expect(hostPage.getByTestId('saved-rooms-panel')).toContainText('Friday Casino');

  // Host renames the saved room to "Sunday Crew"
  await hostPage.locator('[data-testid^="btn-edit-room-"]').first().click();
  await hostPage.locator('[data-testid^="input-rename-room-"]').first().fill('Sunday Crew');
  await hostPage.locator('[data-testid^="btn-save-room-name-"]').first().click();
  await expect(hostPage.getByTestId('saved-rooms-panel')).toContainText('Sunday Crew');

  // Wait 1.2s for Guest's background Saved-Room wake subscription to connect, then Host pings!
  await guestPage.waitForTimeout(1400);
  await hostPage.locator('[data-testid^="btn-ping-room-"]').first().click();

  await expect(guestPage.getByTestId('incoming-ping-banner')).toBeVisible({ timeout: 12_000 });
  await expect(guestPage.getByText(/Alice wants to play again!/i)).toBeVisible();

  await hostContext.close();
  await guestContext.close();
});
