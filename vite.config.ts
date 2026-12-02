import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site from /retirement-modeler/; Netlify and local dev serve from /.
export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/retirement-modeler/' : '/',
  plugins: [react()],
});
