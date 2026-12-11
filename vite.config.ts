import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// The app keeps its URL (/workout.html) so the Home Screen icon and its
// IndexedDB data stay the same.
export default defineConfig({
  root: 'web',
  base: './',
  plugins: [tailwindcss(), svelte()],
  resolve: { alias: { $lib: fileURLToPath(new URL('./web/src/lib', import.meta.url)) } },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./web/workout.html', import.meta.url)) },
  },
  server: { port: 5173 },
});
