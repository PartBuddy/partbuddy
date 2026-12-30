import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  // The prototype ships three.js, drei and React Aria in one chunk; the product splits per panel.
  build: {
    target: 'es2024',
    sourcemap: true,
    chunkSizeWarningLimit: 2048,
    // Second page: the viewport 2027 prototype (docs/ui-2027/prototyp-viewport.md).
    rolldownOptions: { input: { main: 'index.html', viewport: 'viewport.html', v2027: 'v2027.html' } },
  },
});
