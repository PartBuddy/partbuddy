import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // As in apps/desktop: a test of 0.7 s ran past vitest's 5 s on a loaded runner (#869).
    testTimeout: 30_000,
  },
});
