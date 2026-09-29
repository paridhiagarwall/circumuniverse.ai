import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./vitest.setup.js'],
    globalSetup: ['./tests/globalSetup.js'],
    testTimeout: 15000,
    fileParallelism: false, // shared Postgres DB — tests must not race each other
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['controllers/**', 'middleware/**', 'utils/**', 'config/**'],
      // server.js only boots the process; models are exercised indirectly by
      // every other test and Sequelize-generated code isn't meaningful to cover.
      exclude: ['server.js', 'models/**', 'scripts/**', 'tests/**'],
      // A floor, not a target — set from the real baseline (see PR #132) so it
      // catches a real regression instead of chasing 100%. Ratchet up over time.
      thresholds: {
        statements: 80,
        branches: 70,
        functions: 80,
        lines: 80,
      },
    },
  }
});
