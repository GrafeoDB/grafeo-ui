import { defineConfig } from "@playwright/test";

// GU_E2E_PORT lets a second checkout run its own demo server next to one already on 5260;
// otherwise reuseExistingServer would test that other checkout's demo
export const PORT = Number(process.env.GU_E2E_PORT ?? 5260);
export const DESKTOP = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };

/** Shared by this config and the local performance check (playwright.perf.config.ts). */
export const shared = defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The installed Chrome; no browser download
    channel: "chrome",
    deviceScaleFactor: 1,
    colorScheme: "dark",
  },
  webServer: {
    command: `npx vite demo --config vite.config.ts --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});

// The specs that take screenshots or race a real-time window (a 200 to 400 ms ease or click window): they run on one
// worker, as the desktop and phone projects, whose names the screenshots and the specs' skips read. The rest run in
// parallel, as the -parallel projects: `npm run e2e` runs both sets, one after the other
const SERIAL = /[\\/](density|dimension|graph-floats|graph-interaction|graph|graph3d|legend|parts|relationships|sample|workbench)\.spec\.ts$/;
// The performance check and the ladder report run only through `npm run e2e:perf` and `npm run e2e:ladder`
const PERF = ["**/perf.spec.ts", "**/ladder.spec.ts"];

export default defineConfig({
  ...shared,
  // The baselines are Windows renders; the platform in the name keeps a render from elsewhere from matching them
  snapshotPathTemplate: "tests/e2e/__screenshots__/{arg}-{platform}{ext}",
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled", caret: "hide" },
  },
  projects: [
    { name: "desktop", testMatch: SERIAL, use: { viewport: DESKTOP } },
    { name: "phone", testMatch: SERIAL, use: { viewport: PHONE } },
    { name: "desktop-parallel", testIgnore: [SERIAL, ...PERF], fullyParallel: true, use: { viewport: DESKTOP } },
    { name: "phone-parallel", testIgnore: [SERIAL, ...PERF], fullyParallel: true, use: { viewport: PHONE } },
  ],
});
