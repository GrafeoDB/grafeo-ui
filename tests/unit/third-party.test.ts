import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { thirdPartyNotices } from "../../scripts/third-party.ts";

const root = path.resolve(import.meta.dirname, "../..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));

describe("THIRD-PARTY.txt", () => {
  let text = "";
  let production: string[] = [];

  beforeAll(() => {
    text = thirdPartyNotices(root);
    // npm's own view of the production tree: every package an app installs with this one
    const tree = JSON.parse(execSync("npm ls --omit=dev --all --json", { cwd: root, encoding: "utf8" }));
    // npm lists a dependency's peers under it as installed here; the package's own peers (react) and optional peers
    // (UI SDK's @types/react) are the app's, so they and what they pull in are left out
    const optionalPeersOf = (name: string): string[] => {
      const meta: Record<string, { optional?: boolean }> =
        JSON.parse(readFileSync(path.join(root, "node_modules", name, "package.json"), "utf8")).peerDependenciesMeta ?? {};
      return Object.keys(meta).filter((peer) => meta[peer].optional);
    };
    const appOwned = new Set(Object.keys(pkg.peerDependencies));
    const seen = new Set<string>();
    const walk = (deps: Record<string, { version: string; dependencies?: object }> | undefined, parent?: string) => {
      const optionalPeers = parent ? optionalPeersOf(parent) : [];
      for (const [name, dep] of Object.entries(deps ?? {})) {
        if (!dep.version || appOwned.has(name) || optionalPeers.includes(name)) continue;
        seen.add(`${name}@${dep.version}`);
        walk(dep.dependencies as typeof deps, name);
      }
    };
    walk(tree.dependencies);
    production = [...seen].sort();
  }, 60_000);

  it("names every production dependency, direct and indirect, once, with its licence", () => {
    const headings = [...text.matchAll(/^(\S+@\d\S*) \(([^)]+)\)$/gm)].map((m) => m[1]);
    expect(headings).toEqual(production);
    for (const name of Object.keys(pkg.dependencies)) expect(text, name).toMatch(new RegExp(`^${name}@`, "m"));
  });

  it("carries each package's licence text, not only its name", () => {
    const sections = text.split(/^-{20,}$/m).slice(1);
    expect(sections).toHaveLength(production.length);
    for (const section of sections) expect(section, section.slice(0, 80)).toMatch(/permission|licen[cs]e/i);
    // Every package here ships a licence file: none falls back to the name in its package.json
    expect(text).not.toMatch(/ships no licence file/);
  });

  it("leaves out the tools that only build and test the package", () => {
    // kosmeo is both: the sample's layout script runs it, and the views ship it through kosmeo-view
    for (const name of Object.keys(pkg.devDependencies).filter((n) => n !== "kosmeo")) expect(text, name).not.toMatch(new RegExp(`^${name}@`, "m"));
  });

  it("says what it does not cover: the React peer and the bundled fonts", () => {
    expect(text).toMatch(/react/);
    expect(text).toMatch(/OFL-instrument-sans\.txt/);
  });

  it("is the same on every build", () => {
    expect(thirdPartyNotices(root)).toBe(text);
  });

  describe("on a made-up tree", () => {
    let dir = "";
    const write = (file: string, content: string | object) => {
      const at = path.join(dir, file);
      mkdirSync(path.dirname(at), { recursive: true });
      writeFileSync(at, typeof content === "string" ? content : JSON.stringify(content));
    };
    beforeAll(() => {
      dir = mkdtempSync(path.join(os.tmpdir(), "gu-notices-"));
    });
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    it("finds a licence file named LICENSE-MIT, and leaves out an optional peer or optional dependency that is not installed", () => {
      write("package.json", { name: "app", version: "1.0.0", dependencies: { a: "1" }, optionalDependencies: { gone: "1" } });
      write("node_modules/a/package.json", {
        name: "a", version: "1.0.0", license: "MIT",
        peerDependencies: { p: "*" }, peerDependenciesMeta: { p: { optional: true } },
      });
      write("node_modules/a/LICENSE-MIT", ["MIT License", "", "Permission is hereby granted"].join("\n"));
      const notices = thirdPartyNotices(dir);
      expect(notices).toMatch(/^a@1\.0\.0 \(MIT\)$/m);
      expect(notices).toContain("Permission is hereby granted");
    });

    it("carries every licence file of a package that ships two, such as LICENSE-APACHE and LICENSE-MIT", () => {
      write("package.json", { name: "app", version: "1.0.0", dependencies: { b: "1" } });
      write("node_modules/b/package.json", { name: "b", version: "1.0.0", license: "MIT OR Apache-2.0" });
      write("node_modules/b/LICENSE-APACHE", ["Apache License", "Version 2.0"].join("\n"));
      write("node_modules/b/LICENSE-MIT", ["MIT License", "", "Permission is hereby granted"].join("\n"));
      const notices = thirdPartyNotices(dir);
      expect(notices).toContain(["Apache License", "Version 2.0"].join("\n"));
      expect(notices).toContain("Permission is hereby granted");
    });

    it("throws for a required dependency or a peer that is not installed, instead of leaving it out", () => {
      write("package.json", { name: "app", version: "1.0.0", dependencies: { a: "1", missing: "1" } });
      expect(() => thirdPartyNotices(dir)).toThrow(/missing/);
      write("package.json", { name: "app", version: "1.0.0", dependencies: { a: "1" } });
      write("node_modules/a/package.json", { name: "a", version: "1.0.0", license: "MIT", peerDependencies: { needed: "*" } });
      expect(() => thirdPartyNotices(dir)).toThrow(/needed/);
    });
  });
});
