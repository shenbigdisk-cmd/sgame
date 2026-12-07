import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { visualizer } from 'rollup-plugin-visualizer';
import { fileURLToPath, URL } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const BUILD_ID = new Date().toISOString().slice(0, 16).replace('T', ' ');

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  server: { allowedHosts: ['.e2b.app'] },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,json,png,webp,woff2,ogg}'],
        // 版本切换时清掉旧预缓存，避免「旧 index.html + 新分包」导致白屏
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
      manifest: {
        name: '三国策略',
        short_name: '三国',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#1b1410',
        theme_color: '#1b1410',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
    visualizer({ filename: 'dist/stats.html', gzipSize: true }),
  ],
  resolve: {
    alias: {
      '@core': r('./src/core'),
      '@content': r('./src/content'),
      '@render': r('./src/render'),
      '@ui': r('./src/ui'),
      '@client': r('./src/client'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          pixi: ['pixi.js'],
          vendor: ['preact', '@preact/signals'],
        },
      },
    },
  },
  worker: { format: 'es' },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
