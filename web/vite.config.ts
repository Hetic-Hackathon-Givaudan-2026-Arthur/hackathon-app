import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const env = loadEnv(mode, root, '');

  const backend =
    process.env.DATA_AI_BACKEND_URL ||
    env.DATA_AI_BACKEND_URL ||
    'http://127.0.0.1:8001';

  return {
    root,
    envDir: root,

    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'Accordel',
          short_name: 'Accordel',
          description: 'Moodboard en direct pour les rendez-vous clients.',
          theme_color: '#e7eee8',
          background_color: '#e7eee8',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: '/icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,avif,webp,ico}'],
        },
      }),
    ],

    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,

      allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev'],

      proxy: {
        '/api/images': { target: backend, changeOrigin: true },
        '/ws': {
          target: backend.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:'),
          changeOrigin: true,
          ws: true,
        },
      },
    },
  };
});
