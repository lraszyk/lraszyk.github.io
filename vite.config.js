import { defineConfig } from 'vite';

export default defineConfig({
  build: { chunkSizeWarningLimit: 700 },
  server: { port: 5180 },
  preview: { port: 5181 },
});
