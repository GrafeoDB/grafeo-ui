import { execFileSync, execSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// These tests pin what goes out in the npm tarball and what its page links to.
const root = path.resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const pkg = JSON.parse(read("package.json"));
// A Windows drive path: a capital letter, a colon and a slash or backslash (case-sensitive, so "https://" is not one)
const DRIVE_PATH = /(?<![A-Za-z])[A-Z]:[\\/]/;

// The module specifiers of a chunk, in statement position: `import … from "x"`, `export … from "x"`, a bare
// `import "x"`, or `import("x")`; text in a string that only looks like one is not
const specifiers = (code: string) =>
  [...code.matchAll(/(?:(?:^|[;{}]|\*\/)\s*(?:import|export)\b[^;"'`]*?\bfrom\s*["']|(?:^|[;{}]|\*\/)\s*import\s*["']|\bimport\s*\(\s*["'`])([^"'`]+)["'`]/gm)].map((m) => m[1]);

/** An 8-bit RGBA PNG's size and pixels (enough of the format for the favicon). */
function decodePng(png: Buffer) {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect([png[24], png[25]], "8-bit RGBA").toEqual([8, 6]);
  const chunks: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") chunks.push(png.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const rows: Uint8Array[] = [];
  // Undo each row's filter (none, sub, up, average, Paeth)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = new Uint8Array(stride);
    const up = rows[y - 1] ?? new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? out[i - 4] : 0;
      const b = up[i];
      const c = i >= 4 ? up[i - 4] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const predict = [0, a, b, (a + b) >> 1, paeth][filter];
      out[i] = (line[i] + predict) & 0xff;
    }
    rows.push(out);
  }
  return { width, height, pixel: (x: number, y: number) => [...rows[y].subarray(x * 4, x * 4 + 4)] };
}

describe("package contents", () => {
  let files: string[] = [];
  // A build of the source as it is now, made for this run: a dist/ left from older source cannot pass for it. It sits
  // under node_modules/, so its imports of react and the rest resolve as they will in an app
  let fresh = "";

  beforeAll(() => {
    fresh = mkdtempSync(path.join(root, "node_modules", ".gu-build-"));
    execFileSync(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "build", "--outDir", fresh, "--emptyOutDir", "--logLevel", "error"], {
      cwd: root,
      stdio: "pipe",
      // As `npm run build` runs it: Vitest's NODE_ENV=test would build React's development JSX
      env: { ...process.env, NODE_ENV: "production" },
    });
    // The tarball is built from dist/ (prepack builds it on publish): build it when a fresh checkout has none
    if (!existsSync(path.join(root, "dist/index.js"))) {
      execSync("npm run build", { cwd: root, stdio: "ignore", env: { ...process.env, NODE_ENV: "production" } });
    }
    const out = execSync("npm pack --dry-run --json --ignore-scripts", { cwd: root, encoding: "utf8" });
    files = JSON.parse(out)[0].files.map((f: { path: string }) => f.path.replace(/\\/g, "/"));
  }, 120_000);

  afterAll(() => {
    if (fresh) rmSync(fresh, { recursive: true, force: true });
  });

  it("ships the build, its types, the fonts and both font licences", () => {
    expect(files).toContain("dist/index.js");
    expect(files).toContain("dist/style.css");
    expect(files).toContain("dist/types/index.d.ts");
    expect(files.some((f) => f.endsWith(".woff2"))).toBe(true);
    expect(files.some((f) => f.endsWith("OFL-instrument-sans.txt"))).toBe(true);
    expect(files.some((f) => f.endsWith("OFL-jetbrains-mono.txt"))).toBe(true);
  });

  it("ships the third-party notices the build writes from the production dependencies", async () => {
    const { thirdPartyNotices } = await import("../../scripts/third-party.ts");
    expect(readFileSync(path.join(fresh, "THIRD-PARTY.txt"), "utf8")).toBe(thirdPartyNotices(root));
    expect(files).toContain("dist/THIRD-PARTY.txt");
  });

  it("ships the Grafeo mark for app icons, under @grafeo-db/ui/brand/", () => {
    expect(files).toContain("dist/brand/favicon.svg");
    expect(files).toContain("dist/brand/favicon-32.png");
    // An app imports them by the package's name, through its exports
    const resolve = createRequire(path.join(root, "package.json")).resolve;
    for (const file of ["favicon.svg", "favicon-32.png"]) {
      expect(path.relative(root, resolve(`${pkg.name}/brand/${file}`)).split(path.sep).join("/")).toBe(`dist/brand/${file}`);
    }
    // The SVG is the design system's file as it is: it switches with the colour scheme
    expect(readFileSync(path.join(fresh, "brand/favicon.svg"), "utf8")).toBe(read("src/brand/favicon.svg"));
    expect(read("src/brand/favicon.svg")).toMatch(/prefers-color-scheme:\s*dark/);
  });

  it("favicon-32.png is the dark G on the dark square: 32 by 32, clear corners, #0d111b inside", () => {
    const { width, height, pixel } = decodePng(readFileSync(path.join(fresh, "brand/favicon-32.png")));
    expect([width, height]).toEqual([32, 32]);
    // The 3px corners leave the very corner mostly clear (its edge is antialiased); the square's colour just inside it
    for (const [x, y] of [[0, 0], [31, 0], [0, 31], [31, 31]]) expect(pixel(x, y)[3], `${x},${y}`).toBeLessThan(64);
    expect(pixel(3, 16)).toEqual([0x0d, 0x11, 0x1b, 255]);
    // The G is light on it
    let light = 0;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (pixel(x, y)[0] > 0xc0) light++;
    expect(light).toBeGreaterThan(40);
  });

  it("the packed dist/ has the files a build of the current source makes", () => {
    const slash = (f: string) => f.split(path.sep).join("/");
    const built = readdirSync(fresh, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => slash(path.relative(fresh, path.join(f.parentPath, f.name))));
    const shipped = files.filter((f) => f.startsWith("dist/") && !f.startsWith("dist/types/")).map((f) => f.slice("dist/".length));
    expect(shipped.sort(), "dist/ is out of date: run `npm run build` and test again").toEqual(built.sort());
  });

  it("ships the README's banners and screenshots", () => {
    for (const picture of ["header-dark.svg", "header-light.svg", "header-narrow-dark.svg", "header-narrow-light.svg", "workbench-dark.png", "workbench-light.png"]) {
      expect(files).toContain(`docs/${picture}`);
    }
  });

  it("the build loads in plain Node, which resolves a deep import only by its full file name", () => {
    // Node and webpack resolve an ES module's imports strictly: "pkg/worker" fails where "pkg/worker.js" loads
    const entry = pathToFileURL(path.join(fresh, "index.js")).href;
    expect(() =>
      execFileSync(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(entry)})`], {
        cwd: root,
        stdio: "pipe",
      }),
    ).not.toThrow();
    // A Node process start: about 0.3 s alone, over 6 s on a loaded machine
  }, 30_000);

  it("every entry by function and facade loads in plain Node, and a name it shares with the root is the root's binding", () => {
    const entries = ["editor", "results", "inspector", "editing", "shell", "graph", "parts", "app", "page"];
    const url = (name: string) => JSON.stringify(pathToFileURL(path.join(fresh, `${name}.js`)).href);
    const out = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", `const root = await import(${url("index")}); let shared = 0; for (const name of [${entries.map(url).join(", ")}]) { for (const [key, value] of Object.entries(await import(name))) { if (root[key] !== value) throw new Error(name + " " + key); shared++; } } console.log(shared);`],
      { cwd: root, encoding: "utf8" },
    );
    expect(Number(out.trim())).toBeGreaterThan(300);
    for (const name of entries) expect(files, name).toContain(`dist/${name}.js`);
    expect(files).toContain("dist/page.css");
  }, 30_000);

  it("the build holds each source module once, so a context two entries share is one context", async () => {
    const { build } = await import("vite");
    const result = await build({ configFile: path.join(root, "vite.config.ts"), root, logLevel: "silent", build: { write: false, outDir: path.join(fresh, "unwritten") } });
    const chunks = (Array.isArray(result) ? result[0] : result as { output: unknown[] }).output as { type: string; fileName: string; modules?: Record<string, { renderedLength: number }> }[];
    const owner = new Map<string, string[]>();
    for (const chunk of chunks) {
      if (chunk.type !== "chunk") continue;
      for (const [id, info] of Object.entries(chunk.modules ?? {})) if (info.renderedLength > 0) owner.set(id, [...(owner.get(id) ?? []), chunk.fileName]);
    }
    expect([...owner.keys()].some((id) => id.split(path.sep).join("/").endsWith("src/page/Toast.tsx"))).toBe(true);
    expect([...owner].filter(([, inChunks]) => inChunks.length > 1)).toEqual([]);
  }, 60_000);

  it("style.css and page.css import the installed kit's stylesheet first and repeat none of its rules", () => {
    const selectors = (css: string) => new Set([...css.matchAll(/([^{}@;]+)\{[^{}]*\}/g)].map((m) => m[1].trim()));
    // The token rules are the one overlap, on purpose: Grafeo's values come after the kit's and win
    const kit = [...selectors(readFileSync(path.join(root, "node_modules/kosmeo-view/dist/style.css"), "utf8"))];
    expect(kit.length).toBeGreaterThan(100);
    for (const sheet of ["style.css", "page.css"]) {
      const built = readFileSync(path.join(fresh, sheet), "utf8");
      expect(built.startsWith('@import "kosmeo-view/style.css";\n@layer ui-sdk;'), sheet).toBe(true);
      const own = selectors(built);
      expect(kit.filter((s) => own.has(s) && !s.startsWith(":root")), sheet).toEqual([]);
    }
  });

  it("page.css is style.css without the shell: the fonts and every part's rules, no shell rule", () => {
    const style = readFileSync(path.join(fresh, "style.css"), "utf8");
    const page = readFileSync(path.join(fresh, "page.css"), "utf8");
    expect(page.match(/url\(\.\/[\w-]+\.woff2\)/g)).toEqual(style.match(/url\(\.\/[\w-]+\.woff2\)/g));
    for (const name of [".gu-results", ".gu-dialog", ".gu-fold-trigger", ".gu-panel-field", ".gu-editor"]) expect(page, name).toContain(name);
    // Rules only shell.css has (base.css names a few shell classes in shared rules, which page.css keeps)
    for (const name of [".gu-shell{", ".gu-statusbar{", ".gu-query-tabs", ".gu-sidebar-list"]) {
      expect(style, name).toContain(name);
      expect(page, name).not.toContain(name);
    }
  });

  it("the sample entry is data only: it loads in plain Node and imports no React, Sigma or CSS", () => {
    const sample = readFileSync(path.join(fresh, "sample.js"), "utf8");
    expect(sample).not.toMatch(/from\s*["'](react|react-dom|sigma|three|graphology)/);
    expect(sample).not.toMatch(/\.css["']/);
    const entry = pathToFileURL(path.join(fresh, "sample.js")).href;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", `const s = await import(${JSON.stringify(entry)}); console.log([s.sampleGraph.nodes.length, s.toInserts().length].join(" "))`], {
      cwd: root,
      encoding: "utf8",
    });
    expect(out.trim()).toBe("34 101");
    // An app imports it by the package's name, through its exports
    expect(pkg.exports["./sample"]).toEqual({ types: "./dist/types/sample/index.d.ts", import: "./dist/sample.js" });
    expect(files).toContain("dist/sample.js");
    expect(files).toContain("dist/types/sample/index.d.ts");
  }, 30_000);

  it("the headless entry loads in plain Node and imports no React, Sigma, three.js or CSS", () => {
    expect(specifiers('import "./a.js";\nexport { b } from "./c.js";\nimport * as r from "react/jsx-runtime";\nconst s = "import x from \'sigma\'";\nawait import("./d.js");')).toEqual([
      "./a.js", "./c.js", "react/jsx-runtime", "./d.js",
    ]);
    // After a comment on the same line, and a dynamic import with a template literal
    expect(specifiers('/*! banner */import"react";const t = await import(`./e.js`);')).toEqual(["react", "./e.js"]);
    // A package by its name, never another that starts the same (`reactive`)
    const banned = /^(?:react|react-dom|sigma|three|graphology|@ui-sdk\/[^/]+|@codemirror\/[^/]+)(?:\/|$)/;
    expect(["react", "react/jsx-runtime", "@ui-sdk/react/tooltip", "reactive", "threejs-lite"].map((n) => banned.test(n))).toEqual([true, true, true, false, false]);
    // The entry and every chunk it reaches, the installed kit's headless entry and its chunks included
    const kit = path.join(root, "node_modules", "kosmeo-view");
    const kitHeadless = path.join(kit, JSON.parse(readFileSync(path.join(kit, "package.json"), "utf8")).exports["./headless"].import);
    const reached = new Map<string, string[]>();
    const walk = (file: string) => {
      if (reached.has(file)) return;
      const found = specifiers(readFileSync(file, "utf8"));
      reached.set(file, found);
      for (const name of found) {
        if (name.startsWith("./") || name.startsWith("../")) walk(path.resolve(path.dirname(file), name));
        else if (name === "kosmeo-view/headless") walk(kitHeadless);
      }
    };
    walk(path.join(fresh, "headless.js"));
    expect(reached.has(kitHeadless)).toBe(true);
    for (const [file, found] of reached) {
      expect(found.filter((n) => banned.test(n) || n.endsWith(".css")), path.basename(file)).toEqual([]);
    }
    const entry = pathToFileURL(path.join(fresh, "headless.js")).href;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", `const h = await import(${JSON.stringify(entry)}); console.log([typeof h.selectAllInput, h.pca3([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]).length, typeof h.layoutQuality].join(" "))`], {
      cwd: root,
      encoding: "utf8",
    });
    expect(out.trim()).toBe("function 4 function");
    expect(pkg.exports["./headless"]).toEqual({ types: "./dist/types/headless/index.d.ts", import: "./dist/headless.js" });
    expect(files).toContain("dist/headless.js");
  }, 30_000);

  it("the light entries load no graph library: page, results, inspector, editing and editor reach the kit only by its parts entry", () => {
    // A graph library by its name, its add-ons too (`graphology-types`, `@sigma/edge-curve`), never another that starts the same
    const graphLibrary = /^(?:@?sigma|three|graphology)(?:[/-]|$)/;
    expect(["graphology", "graphology-types", "@sigma/edge-curve", "three/addons/x.js", "threejs-lite", "sigmatic"].map((n) => graphLibrary.test(n))).toEqual([true, true, true, true, false, false]);
    // Each entry and every chunk it reaches, lazy ones included, and the installed kit's parts entry and its chunks; the
    // kit's root brings the graph views, so reaching it fails here as a graph library does
    const kit = path.join(root, "node_modules", "kosmeo-view");
    const kitExports = JSON.parse(readFileSync(path.join(kit, "package.json"), "utf8")).exports;
    const kitEntries: Record<string, string> = {
      "kosmeo-view/parts": path.join(kit, kitExports["./parts"].import),
      "kosmeo-view/headless": path.join(kit, kitExports["./headless"].import),
    };
    const reached = new Map<string, string[]>();
    const walk = (file: string) => {
      if (reached.has(file)) return;
      const found = specifiers(readFileSync(file, "utf8"));
      reached.set(file, found);
      for (const name of found) {
        if (name.startsWith("./") || name.startsWith("../")) walk(path.resolve(path.dirname(file), name));
        else if (kitEntries[name]) walk(kitEntries[name]);
      }
    };
    for (const entry of ["page", "results", "inspector", "editing", "editor"]) walk(path.join(fresh, `${entry}.js`));
    expect(reached.has(kitEntries["kosmeo-view/parts"])).toBe(true);
    for (const [file, found] of reached) {
      expect(found.filter((n) => graphLibrary.test(n) || n === "kosmeo-view"), path.relative(root, file)).toEqual([]);
    }
  }, 30_000);

  it("the testing entry loads in plain Node, with the stubs and the shims", () => {
    const entry = pathToFileURL(path.join(fresh, "testing.js")).href;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", `const t = await import(${JSON.stringify(entry)}); console.log(typeof t.GraphViewStub, typeof t.GraphView3DStub, typeof t.installDomShims)`], {
      cwd: root,
      encoding: "utf8",
    });
    expect(out.trim()).toBe("function function function");
    expect(pkg.exports["./testing"]).toEqual({ types: "./dist/types/testing/index.d.ts", import: "./dist/testing.js" });
    expect(files).toContain("dist/testing.js");
  }, 30_000);

  it("leaves process.env.NODE_ENV to the app's bundler, so development warnings stay out of production", () => {
    const code = readdirSync(fresh).filter((f) => f.endsWith(".js")).map((f) => readFileSync(path.join(fresh, f), "utf8"));
    expect(code.some((text) => text.includes("process.env.NODE_ENV"))).toBe(true);
    expect(code.filter((text) => text.includes("jsx-dev-runtime"))).toEqual([]);
  });

  it("ships nothing from the repo's internals", () => {
    const internal = files.filter((f) =>
      /^(demo|tests|tokens|scripts|src|\.[^/]+)\//.test(f) || f === "DEVELOPMENT.md" || f.startsWith("."),
    );
    expect(internal).toEqual([]);
  });
});

describe("public API", () => {
  it("does not export the layout, separator and popover-placement internals", async () => {
    const api = await import("../../src/index.js");
    for (const name of ["SEPARATOR_STEP", "startEngineLayout", "LAYOUT_CAP_MS", "placement"]) {
      expect(api, name).not.toHaveProperty(name);
    }
    expect(read("src/index.ts")).not.toMatch(/\bLayoutRun\b/);
    // The source's first import happens inside the test: more than the default timeout on a loaded machine
  }, 30_000);
});

describe("README text", () => {
  it("has no UTF-8 that was read as another encoding and written back (an ellipsis turned into three characters)", () => {
    // U+00E2 U+20AC starts a curly quote, dash or ellipsis decoded as Windows-1252; U+00C3 and U+00C2 start others
    // Built from code points, so this file holds none of the characters it looks for
    const garbled = [[0xe2, 0x20ac], [0xc3], [0xc2]].map((codes) => String.fromCharCode(...codes));
    const readme = read("README.md");
    expect(garbled.filter((seq) => readme.includes(seq))).toEqual([]);
  });
});

describe("package metadata", () => {
  it("links to the public repository, and to no homepage or issue tracker of its own", () => {
    expect(pkg.repository).toEqual({ type: "git", url: "git+https://github.com/GrafeoDB/grafeo-ui.git" });
    expect(pkg).not.toHaveProperty("homepage");
    expect(pkg).not.toHaveProperty("bugs");
  });

  it("installs kosmeo-view from the registry: a local file: or link: dependency fails every consumer's install", () => {
    expect(pkg.dependencies["kosmeo-view"]).toMatch(/^\^?\d+\.\d+\.\d+$/);
  });

  it("asks for React 19.2 at least, which useEffectEvent needs", () => {
    expect(pkg.peerDependencies).toMatchObject({ react: "^19.2.0", "react-dom": "^19.2.0" });
  });

  it("builds before packing, so a stale dist/ cannot be published", () => {
    expect(pkg.scripts.prepack).toBe("npm run build");
  });

  it("is publishable under Apache-2.0", () => {
    expect(pkg).not.toHaveProperty("private");
    expect(pkg.license).toBe("Apache-2.0");
  });

  it("publishes publicly, with the provenance trusted publishing gives from the public repo", () => {
    expect(pkg.publishConfig).toEqual({ access: "public" });
  });
});

describe("public text", () => {
  const readme = read("README.md");
  const changelog = read("CHANGELOG.md");

  it("the README has no development section", () => {
    expect(readme).not.toMatch(/^## Development\b/m);
  });

  it("the README names no repo internals or local paths", () => {
    // A dot-folder of the repo (its CI, a tool's own) is no reader's business
    expect(readme).not.toMatch(/(^|[\s(`"'])\.[A-Za-z][\w-]*\//m);
    expect(readme).not.toMatch(/DEVELOPMENT\.md|sync-tokens|github\.com\/StevenBtw/i);
    expect(readme).not.toMatch(DRIVE_PATH);
  });

  it("no tracked file names a local drive path: scripts, tests and the demo take paths as arguments", () => {
    const text = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter((f) => f && !/\.(png|jpe?g|ico|woff2?|ttf|otf|wasm)$/.test(f));
    const named = text.filter((f) => existsSync(path.join(root, f)) && DRIVE_PATH.test(read(f)));
    expect(named).toEqual([]);
  });

  it("the README banner loads from main, its other images from the published package at this version", () => {
    const images = [...readme.matchAll(/(?:src|srcset)="([^"]+)"/g)].map((m) => m[1]);
    expect(images.length).toBeGreaterThan(0);
    // jsDelivr serves the published tarball's files, so each version's page shows that version's pictures
    const base = `https://cdn.jsdelivr.net/npm/${pkg.name}@${pkg.version}/docs/`;
    const banner = "https://raw.githubusercontent.com/GrafeoDB/grafeo-ui/main/docs/header-";
    const [banners, others] = [images.filter((u) => u.includes("/header-")), images.filter((u) => !u.includes("/header-"))];
    expect(banners).toHaveLength(4);
    for (const url of banners) expect(url.startsWith(banner), url).toBe(true);
    expect(others.length).toBeGreaterThan(0);
    for (const url of others) expect(url.startsWith(base), url).toBe(true);
  });

  it("the CHANGELOG has a heading for this version, open or dated, without em dashes", () => {
    const version = pkg.version.replace(/\./g, "\\.");
    expect(changelog).toMatch(new RegExp(`^## \\[${version}\\] - (Unreleased|\\d{4}-\\d{2}-\\d{2})$`, "m"));
    expect(changelog).not.toMatch(/—/);
    expect(readme).not.toMatch(/—/);
  });

  it("the LICENSE appendix has no template brackets left", () => {
    expect(read("LICENSE")).not.toMatch(/Copyright \[/);
  });
});
