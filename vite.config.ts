import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { thirdPartyNotices } from "./scripts/third-party.ts";

const FONT_LICENCES = ["OFL-instrument-sans.txt", "OFL-jetbrains-mono.txt"];

/** The SIL Open Font License travels with the fonts: both texts land in dist/ beside the woff2 files. */
function fontLicences(): Plugin {
  return {
    name: "grafeo-font-licences",
    apply: "build",
    generateBundle() {
      for (const fileName of FONT_LICENCES) {
        const source = readFileSync(new URL(`./src/fonts/${fileName}`, import.meta.url), "utf8");
        this.emitFile({ type: "asset", fileName, source });
      }
    },
  };
}

/** The Grafeo mark for app icons, in dist/brand/ (`@grafeo-db/ui/brand/*`): the files in src/brand/ as they are. */
function brand(): Plugin {
  return {
    name: "grafeo-brand",
    apply: "build",
    generateBundle() {
      for (const fileName of ["favicon.svg", "favicon-32.png"]) {
        this.emitFile({ type: "asset", fileName: `brand/${fileName}`, source: readFileSync(new URL(`./src/brand/${fileName}`, import.meta.url)) });
      }
    },
  };
}

/** THIRD-PARTY.txt in dist/: the licence of every package an app installs with this one. */
function thirdParty(): Plugin {
  return {
    name: "grafeo-third-party",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "THIRD-PARTY.txt", source: thirdPartyNotices(fileURLToPath(new URL(".", import.meta.url))) });
    },
  };
}

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const names = Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies });
// Every dependency and peer, and its subpaths ("react/jsx-runtime"), stays outside the bundle; a stylesheet comes in, so
// the kit's style.css joins style.css and the entry holds no CSS import that plain Node cannot load
const external = (id: string) => !id.endsWith(".css") && names.some((name) => id === name || id.startsWith(`${name}/`));

export default defineConfig({
  plugins: [react(), fontLicences(), thirdParty(), brand()],
  // Relative asset URLs, so style.css finds its fonts wherever the package is served from
  base: "./",
  build: {
    target: "es2022",
    outDir: "dist",
    assetsDir: ".",
    emptyOutDir: true,
    // Fonts stay files (the playground's CSP allows `font-src 'self'` only); base.css marks them ?no-inline, because library mode inlines assets otherwise
    assetsInlineLimit: 0,
    // The parts; the sample as data only (`@grafeo-db/ui/sample`: no React, no Sigma, no CSS); the parts' logic without
    // React (`headless`); and stand-ins for an app's unit tests (`testing`)
    lib: { entry: { index: "src/index.ts", sample: "src/sample/index.ts", headless: "src/headless/index.ts", testing: "src/testing/index.tsx" }, formats: ["es"], fileName: (_format, name) => `${name}.js`, cssFileName: "style" },
    rollupOptions: { external },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}"],
  },
});
