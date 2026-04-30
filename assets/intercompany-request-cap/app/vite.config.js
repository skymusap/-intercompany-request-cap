import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/app/',
  build: {
    outDir: '../app-dist',
    emptyOutDir: true
  },
  server: {
    proxy: {
      '/odata': 'http://localhost:4004',
      '/api': 'http://localhost:4004'
    }
  }
});
