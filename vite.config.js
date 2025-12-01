import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/search': 'http://localhost:3001',
      '/track-info': 'http://localhost:3001',
      '/download': 'http://localhost:3001',
      '/ping': 'http://localhost:3001'
    }
  }
});
