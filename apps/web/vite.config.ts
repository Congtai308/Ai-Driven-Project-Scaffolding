import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // dev: proxy tới API để không phải mở CORS rộng (R-API-3)
    proxy: { '/api': { target: 'http://localhost:4100', changeOrigin: false } },
  },
  preview: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:4100', changeOrigin: false } },
  },
});
