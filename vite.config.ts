import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// GitHub Pages serves the site from /retirement-modeler/; Netlify and local dev serve from /.
export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/retirement-modeler/' : '/',
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        hub: resolve(__dirname, 'index.html'),
        retirement: resolve(__dirname, 'retirement/index.html'),
        savings: resolve(__dirname, 'savings/index.html'),
        espp: resolve(__dirname, 'espp/index.html'),
      },
    },
  },
});
