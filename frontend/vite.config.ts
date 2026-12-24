import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { minimal2023Preset } from '@vite-pwa/assets-generator/config'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      // PNG icons for installing (iOS ignores SVG), made from icon.svg at build time, and their
      // <link> tags added to index.html. No padding: icon.svg is full bleed, and its drawing
      // already sits inside the maskable safe zone (the centre circle of 80%).
      pwaAssets: {
        image: 'public/icon.svg',
        preset: {
          ...minimal2023Preset,
          transparent: { ...minimal2023Preset.transparent, padding: 0 },
          maskable: { ...minimal2023Preset.maskable, padding: 0 },
          apple: { ...minimal2023Preset.apple, padding: 0 },
        },
        overrideManifestIcons: true,
        // index.html sets theme-color for light and dark already.
        injectThemeColor: false,
      },
      manifest: {
        name: 'Scale',
        short_name: 'Scale',
        start_url: '/',
        display: 'standalone',
        background_color: '#f8f5ee',
        theme_color: '#f8f5ee',
      },
      workbox: {
        // Precache the app shell so the PWA opens offline.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: '/index.html',
        // Never answer API calls from the SW: auth must always hit the network.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    // Same as nginx in production: /api/foo -> http://localhost:3000/api/foo
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
