import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Only a guard against a hang: two CI runs side by side take three to four times as long, and scan
    // tests of 5 to 15 s ran past 30 s (#930, #931).
    testTimeout: 120_000,
  },
});
