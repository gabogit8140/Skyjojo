import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        id: './',
        name: 'Skyjojo — Online Card Game',
        short_name: 'Skyjojo',
        description: 'Play Skyjo online for free with friends — private encrypted P2P rooms, Classic & Skyjojo+ rules.',
        theme_color: '#f5f2ea',
        background_color: '#f5f2ea',
        display: 'standalone',
        orientation: 'any',
        scope: './',
        start_url: './',
        // Capture shared room links directly in the installed PWA (Android / Chrome / Edge / Desktop)
        ...({
          launch_handler: {
            client_mode: ['navigate-existing', 'auto'],
          },
          handle_links: 'preferred',
        } as Record<string, unknown>),
        icons: [
          {
            src: 'icons/apple-touch-icon.png',
            sizes: '180x180',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
