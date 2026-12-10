import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// Map Studio is served by the Next app at /map-studio/ from public/map-studio.
// Static files (data, studio-assets, worker) already live there; `npm run build`
// only regenerates index.html and assets/.
export default defineConfig({
  base: '/map-studio/',
  publicDir: false,
  // Tailwind runs through @tailwindcss/vite. An inline (empty) PostCSS config stops Vite from
  // picking up the Next app's postcss.config.mjs in the repo root, which breaks dev and build.
  css: { postcss: {} },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    outDir: '../../public/map-studio',
    emptyOutDir: false,
  },
});
