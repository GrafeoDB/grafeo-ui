import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The view set: the graph views and the parts they draw with. It may import itself and packages; nothing from the app
// parts (editor, results, inspector, editing, shell) and not the package's own entry, `@grafeo-db/ui`.
const src = path.resolve(import.meta.dirname, "../../src");
const FOLDERS = ["graph", "graph3d", "colour", "theme", "style"];
const STAYS = new Set(["style/ModelCard.tsx", "style/SchemaList.tsx"]);
const PAGE = ["AnchoredCard.tsx", "Button.tsx", "Menu.tsx", "Tooltip.tsx", "ViewNote.tsx", "cut.ts", "editable.ts", "host.ts", "press.ts", "slot.ts"];

const rel = (file: string) => path.relative(src, file).split(path.sep).join("/");

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

const viewSet = new Set([
  ...FOLDERS.flatMap((folder) => [...walk(path.join(src, folder))].map(rel)).filter((f) => !STAYS.has(f)),
  ...PAGE.map((f) => `page/${f}`),
]);

/** A relative import's file: "./x.js" is x.ts or x.tsx, as TypeScript resolves it; any other name as written. */
function resolve(from: string, specifier: string): string {
  const target = path.resolve(path.dirname(path.join(src, from)), specifier);
  if (specifier.endsWith(".js")) {
    for (const ext of [".ts", ".tsx"]) {
      const file = target.slice(0, -3) + ext;
      if (existsSync(file)) return rel(file);
    }
  }
  return rel(target);
}

// Static imports and re-exports, side-effect and dynamic imports, in any quotes; and a stylesheet's @import
const SCRIPT_IMPORT = /(?:from|import)\s*\(?\s*(["'`])([^"'`]+)\1/g;
const CSS_IMPORT = /@import\s+(?:url\(\s*)?(["']?)([^"')\s;]+)\1/g;

/** What `file` (with `text`) imports from outside the view set, as "file -> target". */
function crossings(file: string, text: string): string[] {
  const found: string[] = [];
  for (const [, , specifier] of text.matchAll(file.endsWith(".css") ? CSS_IMPORT : SCRIPT_IMPORT)) {
    if (specifier === "@grafeo-db/ui" || specifier.startsWith("@grafeo-db/ui/")) found.push(`${file} -> ${specifier}`);
    else if (specifier.startsWith(".")) {
      const target = resolve(file, specifier);
      if (!viewSet.has(target)) found.push(`${file} -> ${target}`);
    }
  }
  return found;
}

/**
 * The `.gu-` classes a file's code names as a selector (".gu-x" in a querySelector, closest or matches argument, or a
 * selector handed to a part), and the `gu-` classes it creates (a class name it writes, without the dot).
 */
function classesIn(text: string): { queried: Set<string>; created: Set<string> } {
  const queried = new Set<string>();
  const created = new Set<string>();
  for (const [, , body] of text.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
    for (const [, dot, name] of body.matchAll(/(\.?)\b(gu-[a-z0-9-]*[a-z0-9])\b(?!-\$)/g)) (dot ? queried : created).add(name);
  }
  return { queried, created };
}

describe("the views' boundary", () => {
  it("the view set queries only classes it creates, so no selector reaches into the app parts", () => {
    const created = new Set<string>();
    const queried: [string, string][] = [];
    for (const file of viewSet) {
      if (!/\.tsx?$/.test(file)) continue;
      const found = classesIn(readFileSync(path.join(src, file), "utf8"));
      for (const name of found.created) created.add(name);
      for (const name of found.queried) queried.push([file, name]);
    }
    expect(queried.length).toBeGreaterThan(10);
    expect(queried.filter(([, name]) => !created.has(name)).map(([file, name]) => `${file} -> .${name}`)).toEqual([]);
  });

  it("reads a selector's classes apart from the classes a file writes", () => {
    const found = classesIn(`el.closest("li, .gu-sidebar-item"); <div className="gu-root gu-card" />; q(\`.gu-x > .gu-y\`);`);
    expect([...found.queried].sort()).toEqual(["gu-sidebar-item", "gu-x", "gu-y"]);
    expect([...found.created].sort()).toEqual(["gu-card", "gu-root"]);
  });

  it("the view set imports nothing from the app parts or the package entry", () => {
    const found: string[] = [];
    let scanned = 0;
    for (const file of viewSet) {
      if (!/\.(tsx?|css)$/.test(file)) continue;
      scanned++;
      found.push(...crossings(file, readFileSync(path.join(src, file), "utf8")));
    }
    // A scan that read nothing would pass with no crossings
    expect(scanned).toBeGreaterThan(50);
    expect(found).toEqual([]);
  });

  it("finds a crossing in every form of import", () => {
    const at = "graph/GraphView.tsx";
    expect(crossings(at, `import { X } from "../shell/AppShell.js";`)).toEqual([`${at} -> shell/AppShell.tsx`]);
    expect(crossings(at, `import { X } from '../shell/AppShell.js';`)).toEqual([`${at} -> shell/AppShell.tsx`]);
    expect(crossings(at, "const m = await import(`../shell/AppShell.js`);")).toEqual([`${at} -> shell/AppShell.tsx`]);
    expect(crossings(at, `export * from "../editor/QueryEditor.js";`)).toEqual([`${at} -> editor/QueryEditor.tsx`]);
    expect(crossings(at, `import { GraphView } from "@grafeo-db/ui";`)).toEqual([`${at} -> @grafeo-db/ui`]);
    expect(crossings(at, `import { mock } from '@grafeo-db/ui/testing';`)).toEqual([`${at} -> @grafeo-db/ui/testing`]);
    expect(crossings("graph/graph.css", `@import "../shell/shell.css";`)).toEqual(["graph/graph.css -> shell/shell.css"]);
    expect(crossings("graph/graph.css", `@import url(../results/results.css);`)).toEqual(["graph/graph.css -> results/results.css"]);
    // Inside the set, and packages, are fine
    expect(crossings(at, `import { a } from './display.js'; import b from 'sigma'; import("three");`)).toEqual([]);
    expect(crossings("graph/graph.css", `@import "../theme/theme.css";`)).toEqual([]);
  });
});
