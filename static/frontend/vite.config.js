import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Forge serves the built files from a sub-path, so assets must use relative URLs.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'build', emptyOutDir: true },
});
