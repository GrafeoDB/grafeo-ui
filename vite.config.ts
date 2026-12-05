import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { searchForWorkspaceRoot, type Plugin } from "vite";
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

/**
 * The workers stay files in an app's build: an app's Vite inlines a file under its assetsInlineLimit (4 kB; a small
 * worker entry can be) as a data: URL, which `worker-src 'self'` refuses. `?no-inline` keeps it a file (Vite drops the
 * query); a server ignores it.
 */
function workersStayFiles(): Plugin {
  return {
    name: "grafeo-workers-stay-files",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === "chunk") chunk.code = chunk.code.replace(/(new URL\("[^"?]*\.worker-[\w-]+\.js)(", import\.meta\.url\))/g, "$1?no-inline$2");
      }
    },
  };
}

/**
 * The engine worker gets kosmeo_bg.wasm's URL from the page (engine-wasm.ts), so kosmeo/asset's own default, the file
 * beside its glue, goes: library mode would otherwise inline a second copy into the worker, as base64.
 */
function wasmFromPage(): Plugin {
  return {
    name: "grafeo-wasm-from-page",
    enforce: "pre",
    transform(code, id) {
      // kosmeo/asset/kosmeo.js, under node_modules or where a link resolves it
      if (!/[\\/]asset[\\/]kosmeo\.js$/.test(id)) return null;
      const out = code.replace("new URL('kosmeo_bg.wasm', import.meta.url)", "undefined");
      if (out === code) throw new Error("kosmeo/asset no longer loads kosmeo_bg.wasm by new URL: see wasmFromPage");
      return out;
    },
  };
}

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const names = Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies });
// Every dependency and peer, and its subpaths ("react/jsx-runtime"), stays outside the bundle
const external = (id: string) => names.some((name) => id === name || id.startsWith(`${name}/`));

export default defineConfig({
  plugins: [react(), fontLicences(), thirdParty(), brand(), workersStayFiles()],
  // ES workers, as the views start them ({ type: "module" }): an IIFE one reads import.meta.url as self.location.href
  worker: { format: "es", plugins: () => [wasmFromPage()] },
  // shortcut: the demo's dev server fetches kosmeo_bg.wasm from kosmeo's own folder while kosmeo is a file: link outside
  // this one; drop it with the registry kosmeo
  server: { fs: { allow: [searchForWorkspaceRoot(process.cwd()), realpathSync(new URL("./node_modules/kosmeo", import.meta.url))] } },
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
