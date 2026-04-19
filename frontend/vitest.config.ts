import { defineConfig } from 'vitest/config';
import path from 'node:path';
import dns from 'node:dns';

// Force IPv4 resolution — some CI environments lack a localhost DNS entry
dns.setDefaultResultOrder('ipv4first');

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: [],
    api: {
      host: '127.0.0.1'
    }
  },
  server: {
    host: '127.0.0.1'
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
