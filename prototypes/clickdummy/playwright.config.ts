import { defineConfig, devices } from '@playwright/test';

// The self-hosted CI runners give each instance its own port (tools/runner/provision.sh).
const port = Number(process.env.CLICKDUMMY_PORT ?? 5180);

// Viewport 2027 measurement (e2e/viewport2027.spec.ts): real GPU through ANGLE/D3D11, adapter by PB_GPU.
const measuring = Boolean(process.env.PB_VIEWPORT_MESSUNG);
const gpu = process.env.PB_GPU ?? 'high';
const gpuArgs = [
  // Unrounded performance.memory for the JS heap figure.
  '--enable-precise-memory-info',
  ...(gpu === 'software'
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', gpu === 'low' ? '--force_low_power_gpu' : '--force_high_performance_gpu']),
];
const vite = 'node node_modules/vite/bin/vite.js';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    launchOptions: {
      // Headless Chromium renders WebGL in software only with SwiftShader enabled.
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    // Measured on the production build, so dev-only module loading does not count as opening time.
    command: measuring ? `${vite} build && ${vite} preview --port ${port} --strictPort` : `${vite} --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: measuring ? 300_000 : 60_000,
  },
  projects: [
    {
      name: 'flows',
      testMatch: 'flows.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'screens',
      testMatch: 'screens.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'viewport2027',
      testMatch: 'viewport2027.spec.ts',
      use: { viewport: { width: 1920, height: 1032 }, deviceScaleFactor: 1.5, launchOptions: { args: gpuArgs } },
    },
    {
      // Klickdummy UI 2027: logic checks; photos + axe with PB_V2027_FOTOS=<folder> (e2e/v2027.spec.ts).
      name: 'v2027',
      testMatch: 'v2027.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    },
  ],
});
