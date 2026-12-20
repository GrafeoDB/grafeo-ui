// Checks the packed package the way an app meets it, in a clean folder outside the repo: every entry loads in plain
// Node with one binding per name, `tsc` resolves every subpath with `moduleResolution` "bundler" and "node16", and a
// scratch page per entry, bundled with Vite, reports its gzipped JavaScript and which heavy dependency it holds; then the
// install size. Build first (`npm run build`).
//
//   node scripts/pack-check.ts [--kit <kosmeo-view.tgz>] [--keep]
//
// --kit installs a local pack of the kit (an unreleased version); without it the kit comes from the registry.
// --keep leaves the folder, to look inside the scratch bundles.

import { execFileSync, execSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const kitAt = args.indexOf("--kit");
const kit = kitAt >= 0 ? path.resolve(args[kitAt + 1]) : null;
const keep = args.includes("--keep");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const devVersion = (name: string) => pkg.devDependencies[name] as string;

/** One scratch page per function and facade: the parts it imports, from its entry and from the root. */
const PAGES: { name: string; entry: string; parts: string[] }[] = [
  { name: "editor", entry: "editor", parts: ["QueryEditor"] },
  { name: "results", entry: "results", parts: ["ResultsTable"] },
  { name: "inspector", entry: "inspector", parts: ["Inspector"] },
  { name: "editing", entry: "editing", parts: ["PropertiesForm"] },
  { name: "shell", entry: "shell", parts: ["AppShell"] },
  { name: "graph", entry: "graph", parts: ["GraphView"] },
  { name: "parts", entry: "parts", parts: ["Dialog", "Button"] },
  { name: "page", entry: "page", parts: ["ResultsTable", "JsonView", "DataTable", "Dialog", "Fold"] },
];

/** The heavy dependencies, found by the module ids a bundle holds (or, for the engine's WebAssembly, by its asset). */
const HEAVY: [string, RegExp][] = [
  ["CodeMirror", /\/node_modules\/(@codemirror|@lezer)\//],
  ["sigma", /\/node_modules\/(sigma|@sigma)\//],
  ["graphology", /\/node_modules\/graphology[^/]*\//],
  ["three", /\/node_modules\/three\//],
  ["kosmeo WASM", /kosmeo_bg\.wasm|engine-wasm\.worker/],
];

/** The shell's own code a light page must not hold beyond `shell/context` and `Fold`: class names only the shell's parts render. */
const SHELL_MARKS = ["gu-shell-", "gu-sidebar", "gu-topbar", "gu-statusbar", "gu-phone-tabs", "gu-query-tabs"];

function run(cwd: string, command: string): string {
  return execSync(command, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function folderSize(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile()) total += statSync(path.join(entry.parentPath, entry.name)).size;
  }
  return total;
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

if (!existsSync(path.join(root, "dist/index.js"))) throw new Error("no dist/: run `npm run build` first");
const out = mkdtempSync(path.join(tmpdir(), "gu-pack-check-"));
const failures: string[] = [];
try {
  // The package as npm would publish it, from the dist/ built before
  const packed = JSON.parse(run(root, `npm pack --ignore-scripts --json --pack-destination "${out}"`))[0].filename as string;
  const exported = Object.keys(pkg.exports).filter((key) => !key.includes("*") && !key.endsWith(".css")).map((key) => (key === "." ? pkg.name : `${pkg.name}/${key.slice(2)}`));
  writeFileSync(
    path.join(out, "package.json"),
    JSON.stringify(
      {
        private: true,
        type: "module",
        dependencies: {
          [pkg.name]: `file:./${packed}`,
          ...(kit ? { "kosmeo-view": `file:${kit.split(path.sep).join("/")}` } : {}),
          react: devVersion("react"),
          "react-dom": devVersion("react-dom"),
          "@types/react": devVersion("@types/react"),
          "@types/react-dom": devVersion("@types/react-dom"),
        },
        ...(kit ? { overrides: { "kosmeo-view": "$kosmeo-view" } } : {}),
      },
      null,
      2,
    ),
  );
  run(out, "npm install --no-audit --no-fund --prefer-offline --ignore-scripts");

  // 0. One @ui-sdk/core in the app, so the package's parts and the kit's share one layer stack
  const sdk = new Set(run(out, "npm ls @ui-sdk/core --all --parseable").trim().split(/\r?\n/).filter((line) => line.includes("@ui-sdk")));
  if (sdk.size === 1) console.log("one copy of @ui-sdk/core");
  else failures.push(`@ui-sdk/core installed ${sdk.size} times:\n${[...sdk].join("\n")}`);

  // 1. Every entry loads in plain Node, and each name an entry shares with the root is the root's own binding
  const entries = exported.filter((name) => !/\/(sample|headless|testing)$/.test(name) && name !== pkg.name);
  const node = `
    import { createElement as h } from "react";
    import { renderToString } from "react-dom/server";
    const root = await import(${JSON.stringify(pkg.name)});
    const shared = [];
    for (const name of ${JSON.stringify(entries)}) {
      const entry = await import(name);
      for (const [key, value] of Object.entries(entry)) {
        if (!(key in root)) throw new Error(name + " exports " + key + ", which the root does not");
        if (root[key] !== value) throw new Error(name + "'s " + key + " is not the root's binding");
        shared.push(key);
      }
    }
    const parts = await import(${JSON.stringify(`${pkg.name}/parts`)}).catch(() => null);
    if (parts) {
      const shell = await import(${JSON.stringify(`${pkg.name}/shell`)});
      const results = await import(${JSON.stringify(`${pkg.name}/results`)});
      const graph = await import(${JSON.stringify(`${pkg.name}/graph`)});
      // A toast from the root inside the provider from /parts, a Fold from /parts in a Sidebar from /shell, and a
      // GraphView from /graph inside a CategoryProvider from /results: each renders, so each context is one
      function Toaster() { root.useToast(); return h("p", null, "toast"); }
      renderToString(h(parts.ToastProvider, null, h(Toaster)));
      renderToString(h(shell.Sidebar, null, h(parts.Fold, { title: "Procedures" }, "listed")));
      renderToString(h(results.CategoryProvider, null, h(graph.GraphView, { result: { columns: [], rows: [], nodes: [], edges: [] } })));
    }
    console.log(shared.length);
  `;
  try {
    const count = execFileSync(process.execPath, ["--input-type=module", "-e", node], { cwd: out, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split("\n").pop();
    console.log(`plain Node: ${entries.length} entries load; ${count} names, each the root's binding`);
  } catch (error) {
    failures.push(`plain Node: ${(error as { stderr?: string }).stderr ?? error}`);
  }

  // 2. tsc finds every subpath's types, under both resolutions an app may use
  writeFileSync(path.join(out, "check.ts"), exported.map((name, i) => `import * as e${i} from ${JSON.stringify(name)};\nvoid e${i};`).join("\n"));
  for (const [resolution, moduleKind] of [["bundler", "esnext"], ["node16", "node16"]]) {
    writeFileSync(
      path.join(out, `tsconfig.${resolution}.json`),
      JSON.stringify({ compilerOptions: { module: moduleKind, moduleResolution: resolution, target: "es2022", jsx: "react-jsx", strict: true, noEmit: true, skipLibCheck: true, types: [] }, files: ["check.ts"] }),
    );
    try {
      execFileSync(process.execPath, [path.join(root, "node_modules/typescript/bin/tsc"), "-p", `tsconfig.${resolution}.json`], { cwd: out, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      console.log(`tsc (${resolution}): ${exported.length} subpaths resolve`);
    } catch (error) {
      failures.push(`tsc (${resolution}): ${(error as { stdout?: string }).stdout ?? error}`);
    }
  }

  // 3. A scratch page per entry and per facade, against the same parts from the root
  mkdirSync(path.join(out, "src"), { recursive: true });
  const rows: string[] = [];
  const bundle = async (file: string, from: string, parts: string[]) => {
    writeFileSync(path.join(out, "src", file), `import { ${parts.join(", ")} } from ${JSON.stringify(from)};\n(globalThis as Record<string, unknown>).keep = [${parts.join(", ")}];\n`);
    const result = await build({
      root: out,
      configFile: false,
      logLevel: "silent",
      build: { write: false, modulePreload: false, rollupOptions: { input: path.join(out, "src", file) } },
    });
    const output = (Array.isArray(result) ? result[0] : result) as { output: { type: string; fileName: string; code?: string; source?: string | Uint8Array; isEntry?: boolean; imports?: string[]; modules?: Record<string, { renderedLength: number }> }[] };
    const byName = new Map(output.output.map((item) => [item.fileName, item]));
    const first = new Set<string>();
    const walk = (name: string) => {
      if (first.has(name)) return;
      first.add(name);
      for (const next of byName.get(name)?.imports ?? []) walk(next);
    };
    for (const item of output.output) if (item.isEntry) walk(item.fileName);
    let initial = 0;
    let all = 0;
    const found = new Map<string, "initial" | "lazy">();
    let code = "";
    for (const item of output.output) {
      const text = item.code ?? (typeof item.source === "string" ? item.source : "");
      // A module tree-shaking emptied is listed with no rendered code: only what renders counts
      const rendered = Object.entries(item.modules ?? {}).filter(([, info]) => info.renderedLength > 0).map(([id]) => id);
      const ids = [...rendered, item.fileName].map((id) => id.split(path.sep).join("/"));
      const where = first.has(item.fileName) ? "initial" : "lazy";
      for (const [label, pattern] of HEAVY) if (ids.some((id) => pattern.test(id)) && found.get(label) !== "initial") found.set(label, where);
      if (item.type !== "chunk") continue;
      const size = gzipSync(text).length;
      all += size;
      if (where === "initial") {
        initial += size;
        code += text;
      }
    }
    const heavy = [...found].map(([label, where]) => (where === "lazy" ? `${label} (lazy)` : label)).join(", ") || "none";
    const shell = SHELL_MARKS.filter((mark) => code.includes(mark));
    return { initial, all, heavy, shell };
  };
  for (const page of PAGES) {
    const viaRoot = await bundle(`${page.name}-root.ts`, pkg.name, page.parts);
    const entryName = `${pkg.name}/${page.entry}`;
    const viaEntry = exported.includes(entryName) ? await bundle(`${page.name}.ts`, entryName, page.parts) : null;
    const cell = (r: typeof viaRoot | null) => (r ? `${kb(r.initial)} (${kb(r.all)} with lazy chunks); ${r.heavy}${r.shell.length ? `; shell code: ${r.shell.join(", ")}` : ""}` : "no entry");
    rows.push(`| \`${page.entry}\` | ${page.parts.join(", ")} | ${cell(viaEntry)} | ${cell(viaRoot)} |`);
  }
  // The kit's primitives alone, straight from kosmeo-view's root: whether a primitive brings the kit's views along
  const kitAlone = await bundle("kit.ts", "kosmeo-view", ["Button", "Tooltip", "useOptionalCategories"]);
  rows.push(`| kosmeo-view's root | Button, Tooltip, useOptionalCategories | ${kb(kitAlone.initial)} (${kb(kitAlone.all)} with lazy chunks); ${kitAlone.heavy} | |`);
  const everything = await bundle("app.ts", exported.includes(`${pkg.name}/app`) ? `${pkg.name}/app` : pkg.name, ["AppShell", "QueryEditor", "ResultsPanel", "GraphStage", "Inspector", "PropertiesForm", "ModelCard", "ImportPanel", "VectorPanel"]);
  rows.push(`| \`app\` | a full app's parts | ${kb(everything.initial)} (${kb(everything.all)} with lazy chunks); ${everything.heavy} | same module as the root |`);
  console.log("\n| Entry | Imports | From the entry, gzipped JS | The same from the root |\n| --- | --- | --- | --- |");
  console.log(rows.join("\n"));

  // 4. Each facade's stylesheet, gzipped, and the kit's, which both import first
  const modules = path.join(out, "node_modules");
  const gzipped = (file: string) => (existsSync(file) ? kb(gzipSync(readFileSync(file)).length) : "none");
  console.log(`\nstylesheets, gzipped: style.css ${gzipped(path.join(modules, pkg.name, "dist/style.css"))}, page.css ${gzipped(path.join(modules, pkg.name, "dist/page.css"))}, the kit's style.css ${gzipped(path.join(modules, "kosmeo-view/dist/style.css"))}`);

  // 5. What installing the package takes, its dependencies and the peers included
  console.log(`\ninstall size: ${kb(folderSize(modules))} in node_modules (${pkg.name} ${kb(folderSize(path.join(modules, pkg.name)))}, kosmeo-view ${kb(folderSize(path.join(modules, "kosmeo-view")))}; react, react-dom and their types included)`);
} finally {
  if (keep) console.log(`\nkept: ${out}`);
  else rmSync(out, { recursive: true, force: true });
}
if (failures.length) {
  console.error(`\n${failures.join("\n\n")}`);
  process.exit(1);
}
