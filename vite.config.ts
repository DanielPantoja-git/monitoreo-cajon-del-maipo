/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Marca de compilación: cambia en cada despliegue, por lo que el Service Worker
// también cambia y el navegador ofrece la actualización (incluye las cabeceras nuevas).
const BUILD_STAMP = new Date().toISOString();

export default defineConfig({
  define: { __APP_BUILD__: JSON.stringify(BUILD_STAMP) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Monitoreo Comunitario San José de Maipo',
        short_name: 'Monitoreo SJM',
        description:
          'Plataforma de monitoreo comunitario de precipitaciones, temperaturas y observaciones de terreno en San José de Maipo.',
        lang: 'es-CL',
        start_url: '/',
        display: 'standalone',
        background_color: '#f1f4f8',
        theme_color: '#102a4c',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // Shell de la app disponible offline. Las respuestas de Supabase NO se
        // cachean en el Service Worker: los datos offline viven en IndexedDB.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        // Solo las rutas de la app reciben el shell; URLs con extensión
        // (archivos .html/.pdf/.csv inexistentes, etc.) van a la red.
        navigateFallbackDenylist: [/\/[^/?]+\.[a-z0-9]+(\?.*)?$/i],
        // Teselas del mapa ya vistas: caché moderada (sin descarga masiva,
        // respetando la política de uso de OpenStreetMap).
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 300, maxAgeSeconds: 30 * 86_400 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          maps: ['leaflet', 'react-leaflet'],
          data: ['@tanstack/react-query', 'date-fns', 'date-fns-tz'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
