import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { relativeImportsWithoutJs } from "../../scripts/check-types.js";
import { resolveTypescript } from "../../scripts/lint-ts6-resolve.js";
import { assertSameKeys, buildCssBlock, buildSide } from "../../scripts/sync-design-tokens.js";
import * as entry from "../../src/index.js";
import { DARK, GRAFEO_PRESET, LIGHT } from "../../src/views/palette.js";

const tokens = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../tokens/grafeo.json"), "utf8"));

describe("generated design tokens", () => {
  it("palette.ts matches tokens/grafeo.json: each theme's palette and every token", () => {
    expect(buildSide(tokens, "light")).toEqual(LIGHT);
    expect(buildSide(tokens, "dark")).toEqual(DARK);
    for (const mode of ["light", "dark"] as const) {
      expect(Object.keys(GRAFEO_PRESET[mode].tokens)).toEqual(Object.keys(tokens[mode]));
    }
  });

  it("the preset's tokens are the values tokens.css sets", () => {
    const css = readFileSync(path.resolve(import.meta.dirname, "../../src/styles/tokens.css"), "utf8");
    for (const [mode, selector] of [["dark", ':root[data-theme="dark"] {'], ["light", ':root[data-theme="light"] {']] as const) {
      const block = css.slice(css.indexOf(selector), css.indexOf("}", css.indexOf(selector)));
      const set = Object.fromEntries([...block.matchAll(/--gu-([\w-]+): ([^;]+);/g)].map(([, token, value]) => [token, value]));
      expect(set).toEqual(GRAFEO_PRESET[mode].tokens);
    }
  });

  it("the package's LIGHT and DARK are Grafeo's preset, not the views' default", () => {
    expect(entry.LIGHT).toBe(GRAFEO_PRESET.light);
    expect(entry.DARK).toBe(GRAFEO_PRESET.dark);
  });

  it("tokens.css block matches tokens/grafeo.json", () => {
    const css = readFileSync(path.resolve(import.meta.dirname, "../../src/styles/tokens.css"), "utf8");
    const block = css.match(/\/\* design-tokens:start[\s\S]*?\/\* design-tokens:end \*\//);
    expect(block).not.toBeNull();
    expect(block![0]).toBe(buildCssBlock(tokens));
  });
});

describe("the token sync", () => {
  it("refuses a token file whose themes have different tokens, before writing anything", () => {
    expect(() => assertSameKeys({ light: { a: "#000", b: "#111" }, dark: { a: "#fff" } })).toThrow(/b.*light only/);
    expect(() => assertSameKeys({ light: { a: "#000" }, dark: { a: "#fff", c: "#222" } })).toThrow(/c.*dark only/);
    expect(() => assertSameKeys(tokens)).not.toThrow();
  });

  it("the script itself exits with an error and leaves every file as it was", () => {
    // A copy of the script and the files it writes, so the repo's own files are never at stake
    const root = path.resolve(import.meta.dirname, "../..");
    const dir = mkdtempSync(path.join(os.tmpdir(), "gu-sync-"));
    try {
      const files = ["scripts/sync-design-tokens.ts", "tokens/grafeo.json", "src/styles/tokens.css", "src/views/palette.ts"];
      for (const file of files) {
        mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        copyFileSync(path.join(root, file), path.join(dir, file));
      }
      const before = files.map((file) => readFileSync(path.join(dir, file), "utf8"));
      const bad = path.join(dir, "bad.json");
      writeFileSync(bad, JSON.stringify({ light: { ...tokens.light, extra: "#000000" }, dark: tokens.dark }));
      const run = spawnSync(process.execPath, [path.join(dir, "scripts/sync-design-tokens.ts"), bad], { encoding: "utf8" });
      expect(run.status).not.toBe(0);
      expect(run.stderr).toMatch(/"extra" in light only/);
      expect(files.map((file) => readFileSync(path.join(dir, file), "utf8"))).toEqual(before);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the declaration import check", () => {
  it("finds a relative import without .js however it is split across lines", () => {
    const text = [
      "export * from",
      '  "./a";',
      "export {",
      "  b,",
      '} from "./b.js";',
      "export type T = import(",
      '  "./t"',
      ").T;",
      'import "./s.css";',
    ].join("\n");
    expect(relativeImportsWithoutJs(text)).toEqual(["./a", "./t"]);
  });
});

describe("the TypeScript 6 shim for the linter", () => {
  it("points typescript and its subpaths at the TypeScript 6 package", () => {
    expect(resolveTypescript("typescript")).toBe("@typescript/typescript6");
    expect(resolveTypescript("typescript/lib/typescript.js")).toBe("@typescript/typescript6/lib/typescript.js");
    expect(resolveTypescript("typescript-eslint")).toBe("typescript-eslint");
    expect(resolveTypescript("@typescript/typescript6")).toBe("@typescript/typescript6");
  });
});
