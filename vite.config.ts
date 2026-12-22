import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Keep library bundles cacheable across POS updates without lazy-loading checkout.
        manualChunks: {
          framework: ['react', 'react-dom/client'],
          charts: ['recharts'],
          map: ['leaflet'],
          ui: ['lucide-react', 'tailwind-merge', 'class-variance-authority'],
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
