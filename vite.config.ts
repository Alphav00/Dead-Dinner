import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // e2e builds turn on the test bridge without a local .env.e2e file.
  ...(mode === 'e2e' ? { define: { 'import.meta.env.VITE_E2E': JSON.stringify('1') } } : {}),
  server: {
    host: '127.0.0.1',
    port: 3000,
  },
  preview: {
    host: '127.0.0.1',
  },
  build: {
    outDir: mode === 'e2e' ? 'dist-e2e' : 'dist',
    emptyOutDir: true,
    target: 'es2020',
    sourcemap: false,
  },
}));
