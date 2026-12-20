import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "@typescript/typescript6";
import { describe, expect, it } from "vitest";

// The entries by function and the facades (0.6.0): the root keeps every name 0.5.2 exported, and an entry exports only
// root names, types included, so an app may move to an entry, or not, at its own pace
const root = path.resolve(import.meta.dirname, "../..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const FUNCTIONS = ["editor", "results", "inspector", "editing", "shell", "graph", "parts"];
const FACADES = ["app", "page"];
const source = (entry: string) => path.join(root, "src", entry === "index" ? "index.ts" : `entries/${entry}.ts`);

/** Every name each file exports, its types included, as the compiler resolves them through `export *`. */
function exportNames(entries: string[]): Map<string, string[]> {
  const program = ts.createProgram(entries.map(source), {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    allowImportingTsExtensions: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
  });
  const checker = program.getTypeChecker();
  return new Map(
    entries.map((entry) => {
      const file = program.getSourceFile(source(entry))!;
      return [entry, checker.getExportsOfModule(checker.getSymbolAtLocation(file)!).map((s) => s.name).sort()];
    }),
  );
}

describe("the entries", () => {
  const names = exportNames(["index", ...FUNCTIONS, ...FACADES]);
  const rootNames = new Set(names.get("index"));

  it("the root still exports every name 0.5.2 did, values and types", () => {
    const before: string[] = JSON.parse(readFileSync(path.join(import.meta.dirname, "fixtures/root-names-0.5.2.json"), "utf8"));
    expect(before.length).toBeGreaterThan(250);
    expect(before.filter((name) => !rootNames.has(name))).toEqual([]);
  });

  it("each function entry and facade exports root names only", () => {
    for (const entry of [...FUNCTIONS, ...FACADES]) {
      expect(names.get(entry)!.length, entry).toBeGreaterThan(5);
      expect(names.get(entry)!.filter((name) => !rootNames.has(name)), entry).toEqual([]);
    }
  });

  it("the root is the function entries together, and /app is the root", () => {
    const together = new Set(FUNCTIONS.flatMap((entry) => names.get(entry)!));
    expect([...rootNames].filter((name) => !together.has(name))).toEqual([]);
    expect(names.get("app")).toEqual(names.get("index"));
  });

  it("/page leaves out the shell, the editor and the graph views", () => {
    const page = new Set(names.get("page"));
    for (const name of ["AppShell", "TopBar", "Sidebar", "ShortcutHelp", "QueryEditor", "GraphView", "GraphView3D", "GraphStage"]) {
      expect(page.has(name), name).toBe(false);
    }
    for (const name of ["ResultsTable", "JsonView", "DataTable", "Dialog", "Fold", "ToastProvider", "ThemeProvider"]) {
      expect(page.has(name), name).toBe(true);
    }
  });

  it("package.json exports each entry with its types, and page.css", () => {
    for (const entry of [...FUNCTIONS, ...FACADES]) {
      expect(pkg.exports[`./${entry}`], entry).toEqual({ types: `./dist/types/entries/${entry}.d.ts`, import: `./dist/${entry}.js` });
    }
    expect(pkg.exports["./page.css"]).toBe("./dist/page.css");
  });

  it("a function entry and a facade import no stylesheet: plain Node loads them", () => {
    for (const entry of [...FUNCTIONS, ...FACADES]) {
      expect(readFileSync(source(entry), "utf8"), entry).not.toMatch(/\.css["']/);
    }
  });
}, 60_000);
