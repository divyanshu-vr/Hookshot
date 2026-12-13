import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // Object form without changeOrigin: the string shorthand rewrites Host, and an inspector must show the sender's Host.
    proxy: {
      '/api/': { target: 'http://localhost:4000' },
      '/h/': { target: 'http://localhost:4000' },
    },
  },
});
