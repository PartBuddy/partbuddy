import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts', 'src/**/*.test.{ts,tsx}'],
    environment: 'node',
    // The geometry-heavy tests (picking, drawing details, logos) take 1–3 s alone and ran past vitest's 5 s on a loaded
    // runner, red on three PRs in an afternoon (2026-12-12); a test that hangs still fails, only later.
    testTimeout: 30_000,
  },
});
