/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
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
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // Shell de la app disponible offline. Las respuestas de Supabase y las
        // teselas de OpenStreetMap NO se cachean aquí (ver docs/OFFLINE.md).
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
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
