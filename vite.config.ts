import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** PWA stays off — prior autoUpdate/register loops were a separate Brave issue. */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Strip prefix only — callers use /nano-gpt/api/v1/... and
      // /nano-gpt/api/check-balance (wallet) on the same host.
      '/nano-gpt': {
        target: 'https://nano-gpt.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/nano-gpt/, ''),
      },
    },
  },
});
