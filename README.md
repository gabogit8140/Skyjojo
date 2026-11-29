# 🃏 Skyjojo — Private P2P Casino Card Table

[![Play Skyjojo Live](https://img.shields.io/badge/▶_Play_Live_App-Skyjojo_PWA-10b981?style=for-the-badge)](https://gabogit8140.github.io/Skyjojo/)

👉 **Live App (GitHub Pages PWA):** **https://gabogit8140.github.io/Skyjojo/**

---

## ✨ Highlights

- **100% Free, Zero Backend, End-to-End Encrypted**:
  - Private rooms (`2–8` players) run over a triple-redundant **`AES-256-GCM` (`PBKDF2-SHA256`)** encrypted WebSocket mesh (`MQTT over WSS`), working seamlessly across Wi-Fi, 4G, and 5G with zero API keys or servers.
  - Host Waiting Room approval (`✓ Accept` / `✕ Reject`), room locking, and anti-cheat state sanitization (face-down card values never leave the host until revealed).
- **Named & Saved Rooms + Play-Again Alerts (`🔔`)**:
  - Name your rooms (`"Famille"`, `"Vendredi Soir"`, `"Friday Crew"`) and rename them at **any** step (Home, Lobby, In-Game Header, `⚙️` Settings, or Round Summary).
  - Rooms are saved locally so you can **re-host or re-join with the same crew in 1 tap** and send live encrypted **Play-Again wake-up pings (`🔔`)**.
- **QR Code Invite & 1-Tap PWA Handoff**:
  - Scan a friend's room QR code directly inside the app (`jsqr` + `BarcodeDetector` + photo picker) or use **1-tap Paste Invite** (`📋`) on iPhone/iPad Home Screen PWAs.
- **Classic Skyjo, Skyjojo+ Magic Cards & ⚡ Blitz Mode**:
  - Classic 150-card deck or **Magic Cards** (`★` Wildcard, `⇄` Swap, `👁` Peek, `🛡` Freeze Shield), **4-Card Row Clear**, **⚡ Blitz Mode** (4-card start, 15s shot clock, 50-pt sprint), randomized turn order every round, and **Solo vs. Local AI Bots** / **Pass-and-Play**.
- **Dynamic Table Chat, Téléscripteur & Voice Brags (`🎙️`)**:
  - **Vertical iPhone**: Thumb-zone quick-brag bar (`🔥 😈 😭 🎉` + `🎙️ Vocal` with live 4-bar mic meter + collapsible 1-line **Téléscripteur**).
  - **iPad Landscape & MacBook**: Dedicated right-hand **Salon Sidebar** with live standings, chat, and voice notes.
- **Dual Luxury Casino Visuals & Full Bilingual UI (`EN` / `FR`)**:
  - **Riviera Sunlit Casino** (Default Light Mode) & **Monte Carlo Emerald Velvet** (Dark Mode), with 3D golden-emerald card-clear animations.

---

## 📱 Install as an App (PWA)

- **iPhone / iPad (Safari)**: Open **https://gabogit8140.github.io/Skyjojo/** → tap **Share (`□↑`)** → **Add to Home Screen**.
- **Android / Chrome / Edge / macOS**: Open **https://gabogit8140.github.io/Skyjojo/** → click **Install**.

---

## 🛠️ Local Development & Apple Quality Gate

```bash
npm install
npm run dev          # Local Vite dev server
npm run typecheck    # Strict TypeScript check
npm run test         # Vitest engine + crypto/anti-cheat security suite
npm run build        # Production PWA build
npm run test:e2e     # Playwright Chromium + Apple WebKit (Safari/iOS) E2E & WCAG contrast gate
```
