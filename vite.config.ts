import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build, type Plugin } from "vite";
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
// Every dependency and peer, and its subpaths ("react/jsx-runtime"), stays outside the bundle
const external = (id: string) => names.some((name) => id === name || id.startsWith(`${name}/`));

/**
 * The kit's stylesheet comes from the kit the app installed, not a copy from the day this package was built: the entry's
 * import of it moves to the head of style.css as an @import, which the app's bundler resolves, so Grafeo's tokens after
 * it still win, and index.js keeps no CSS import that plain Node cannot load.
 */
function kitStyleFromApp(): Plugin {
  const KIT = "kosmeo-view/style.css";
  return {
    name: "grafeo-kit-style-from-app",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const css = bundle["style.css"];
      const entry = bundle["index.js"];
      const kept = /import\s*["']kosmeo-view\/style\.css["'];?\n?/;
      if (css?.type !== "asset" || entry?.type !== "chunk" || !kept.test(entry.code)) throw new Error("kitStyleFromApp: no style.css, or index.js no longer imports the kit's stylesheet");
      entry.code = entry.code.replace(kept, "");
      css.source = `@import "${KIT}";\n${css.source}`;
    },
  };
}

/**
 * page.css for `@grafeo-db/ui/page`: every sheet but the shell's (src/styles/page-sheet.css), through the same CSS
 * pipeline in a second build in memory, its fonts named as style.css names them, and the kit's stylesheet imported first.
 */
function pageSheet(): Plugin {
  return {
    name: "grafeo-page-sheet",
    apply: "build",
    async generateBundle() {
      const result = await build({
        root: fileURLToPath(new URL(".", import.meta.url)),
        configFile: false,
        logLevel: "silent",
        base: "./",
        build: {
          write: false,
          assetsDir: ".",
          assetsInlineLimit: 0,
          rollupOptions: { input: fileURLToPath(new URL("./src/styles/page-sheet.css", import.meta.url)), output: { assetFileNames: "[name][extname]" } },
        },
      });
      const output = (Array.isArray(result) ? result[0] : result) as { output: { type: string; fileName: string; source?: string | Uint8Array }[] };
      const css = output.output.find((item) => item.type === "asset" && item.fileName.endsWith(".css"));
      if (typeof css?.source !== "string") throw new Error("pageSheet: the page sheet built no CSS");
      this.emitFile({ type: "asset", fileName: "page.css", source: `@import "kosmeo-view/style.css";\n${css.source}` });
    },
  };
}

/** The entries by function and the facades (`@grafeo-db/ui/<name>`), each a thin file of re-exports in src/entries/. */
const ENTRIES = ["editor", "results", "inspector", "editing", "shell", "graph", "parts", "app", "page"];

export default defineConfig({
  plugins: [react(), fontLicences(), thirdParty(), brand(), kitStyleFromApp(), pageSheet()],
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
    // React (`headless`); stand-ins for an app's unit tests (`testing`); and the entries by function and the facades
    lib: {
      entry: {
        index: "src/index.ts",
        sample: "src/sample/index.ts",
        headless: "src/headless/index.ts",
        testing: "src/testing/index.tsx",
        ...Object.fromEntries(ENTRIES.map((name) => [name, `src/entries/${name}.ts`])),
      },
      formats: ["es"],
      fileName: (_format, name) => `${name}.js`,
      cssFileName: "style",
    },
    rollupOptions: { external },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}"],
  },
});
