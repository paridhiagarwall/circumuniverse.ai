import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./vitest.setup.js'],
    globalSetup: ['./tests/globalSetup.js'],
    testTimeout: 15000,
    fileParallelism: false // shared Postgres DB — tests must not race each other
  }
});
