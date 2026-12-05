import { defineConfig } from "@playwright/test";
import perf from "./playwright.perf.config.js";

// The ladder report: `npm run e2e:ladder`. Apart from the performance check, as its default runs graphs of up to
// 20,000 nodes and scores every pair of edges.
export default defineConfig({
  ...perf,
  testMatch: ["ladder.spec.ts"],
  projects: perf.projects?.filter((p) => p.name === "desktop"),
});
