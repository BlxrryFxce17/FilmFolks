import { defineConfig } from 'vite';
export default defineConfig({
  server: {
    proxy: { '/api': process.env.FILMFOLKS_DEV_API || 'http://127.0.0.1:5000' },
  },
});
