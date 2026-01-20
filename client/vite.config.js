import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err, _req, res) => {
            // ECONNRESET happens when server restarts (node --watch); client retries
            if (err.code === 'ECONNRESET' && res && !res.headersSent) {
              res.writeHead(503, { 'Retry-After': '1' });
              res.end();
              return;
            }
          });
        },
      },
    },
  },
});
