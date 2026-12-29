import { defineConfig } from 'vite'

export default defineConfig({
  // Relative paths, so the build works on GitHub Pages and on a domain root alike.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
})
