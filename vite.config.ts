import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'vendor-react';
            if (id.includes('@supabase')) return 'vendor-supabase';
            if (/node_modules\/(framer-motion|motion-dom|motion-utils|gsap|lenis)\//.test(id)) return 'vendor-motion';
            if (/node_modules\/(jspdf|jspdf-autotable)\//.test(id)) return 'vendor-pdf';
          }
        },
      },
    },
  },
  ssr: {
    noExternal: ['react-helmet-async'],
  },
});
