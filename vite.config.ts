import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// version "MAJOR.n": n counts the commits since the major started, so it goes up with
// every change (the deploy workflow checks out the full history so the count is right).
// For a new major (e.g. the first store update → 2.0): set MAJOR to 2 and SINCE to the
// output of `git rev-list --count HEAD` at that moment.
const MAJOR = 1
const SINCE = 0
const version = (() => {
  let n = 0
  try { n = Number(execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()) || 0 } catch { /* no git */ }
  return `${MAJOR}.${Math.max(0, n - SINCE)}`
})()

/**
 * Security headers as meta tags, only in the build (the dev server injects its own
 * inline scripts). GitHub Pages can't send real headers. Inline scripts are allowed
 * by their sha256, worked out here from the final HTML, so editing one needs nothing else.
 * Clickjacking (X-Frame-Options / frame-ancestors don't work as meta) is handled by
 * the frame check in index.html.
 */
function securityMeta(): Plugin {
  const SB = 'ozqfysoucrowkrjapmmn.supabase.co'
  return {
    name: 'vis-security-meta',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html) {
      const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
        .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
      const csp = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')} 'wasm-unsafe-eval'`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        "media-src 'self' data: blob:",
        `connect-src 'self' https://${SB} wss://${SB} https://world.openfoodfacts.org https://search.openfoodfacts.org`,
        "worker-src 'self' blob:",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />\n    <meta name="referrer" content="same-origin" />`)
    },
  }
}

export default defineConfig({
  base: './',
  // two pages from one build: the app (index.html) and the owner's VIS-Officium (officium.html)
  build: {
    rollupOptions: {
      input: { main: 'index.html', officium: 'officium.html' },
    },
  },
  define: {
    __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
    __VERSION__: JSON.stringify(version),
  },
  plugins: [
    react(),
    tailwindcss(),
    securityMeta(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-64-v5.png', 'apple-touch-icon-v5.png'],
      manifest: {
        name: 'VIS',
        short_name: 'VIS',
        description: 'Training, Fortschritt, Körper.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        icons: [
          { src: 'icon-192-v5.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512-v5.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable-v5.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,json}'],
        // the Officium always comes fresh from the network, never from the app's offline cache
        globIgnores: ['push-sw.js', 'officium.html', 'officium*', 'assets/officium-*', 'mediapipe/**'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        importScripts: ['push-sw.js'],
        // the Officium is its own page, never the app's fallback
        navigateFallbackDenylist: [/officium/],
      },
    }),
    // the PWA plugin adds the app's manifest to every page; the Officium keeps only its own
    {
      name: 'officium-own-manifest',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler: (html, ctx) => (ctx.filename.endsWith('officium.html') ? html.replace(/<link rel="manifest" href="\.\/manifest\.webmanifest"\s*\/?>/, '') : html),
      },
    },
  ],
})
