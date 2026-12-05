import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Form-field borders must pass 3:1, which only --gu-input does (the contrast test checks it in both themes)
const src = path.resolve(import.meta.dirname, "../../src");

function* walk(dir: string, ext: RegExp): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full, ext);
    else if (ext.test(entry.name)) yield full;
  }
}

// Comments left out, so a rule quoted in one is not read as the rule
const css = [...walk(src, /\.css$/)].map((f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")).join("\n");

/** The declarations of the rule whose selector is exactly `.name`. */
function rule(name: string): string {
  const match = new RegExp(`^\\.${name}\\s*\\{([^}]*)\\}`, "m").exec(css);
  if (!match) throw new Error(`no .${name} rule`);
  return match[1];
}

describe("form fields", () => {
  // Every input, select and textarea in src, by its class
  const fields = [...walk(src, /\.tsx$/)].flatMap((file) => {
    const text = readFileSync(file, "utf8");
    return [...text.matchAll(/<(input|select|textarea)\b[^>]*?className="([^"]+)"/gs)].map((m) => m[2].split(" ")[0]);
  });

  it("every field in src has a class", () => {
    const count = [...walk(src, /\.tsx$/)].reduce(
      (n, file) => n + (readFileSync(file, "utf8").match(/<(input|select|textarea)\b/g)?.length ?? 0),
      0,
    );
    expect(fields.length).toBeGreaterThan(0);
    expect(fields).toHaveLength(count);
  });

  it("every field's border is --gu-input", () => {
    for (const name of new Set(fields)) {
      expect(rule(name), `.${name}`).toMatch(/(?:^|;)\s*border:\s*1px solid var\(--gu-input\)/);
    }
  });
});

describe("public classes", () => {
  // The classes the README lists for an app's own markup: removing or renaming one breaks the apps
  it("each has its rule", () => {
    for (const name of ["gu-root", "gu-input", "gu-input-sm", "gu-sr-only", "gu-float", "gu-eyebrow"]) {
      expect(() => rule(name), `.${name}`).not.toThrow();
    }
  });

  it("gu-input-sm is the small button's height and font", () => {
    expect(rule("gu-input-sm")).toMatch(/height:\s*24px/);
    expect(rule("gu-input-sm")).toMatch(/font:\s*400 12px\/1 var\(--gu-font-ui\)/);
  });
});

describe("mono text", () => {
  // JetBrains Mono joins <- and != into one glyph; data shows the characters as typed. The font shorthand resets
  // the ligatures, so the setting comes after it in the same rule.
  const files = [...walk(src, /\.css$/)].filter((f) => !f.endsWith("tokens.css"));

  /** A rule in the mono face whose ligatures are not off after both the face and its last font shorthand. */
  function ligaturesOn(body: string): boolean {
    const face = body.search(/font(?:-family)?:[^;]*var\(--gu-font-mono\)/);
    if (face < 0) return false;
    const shorthands = [...body.matchAll(/(?:^|[;{\s])font:/g)].map((m) => m.index);
    const from = Math.max(face, ...shorthands);
    return !/font-variant-ligatures:\s*none/.test(body.slice(from));
  }

  it("the check catches a ligature reset that a later font shorthand undoes", () => {
    expect(ligaturesOn("font: 400 12px var(--gu-font-mono); font-variant-ligatures: none;")).toBe(false);
    expect(ligaturesOn("font: 400 12px var(--gu-font-mono);")).toBe(true);
    expect(ligaturesOn("font-variant-ligatures: none; font: 400 12px var(--gu-font-mono);")).toBe(true);
    expect(
      ligaturesOn("font-family: var(--gu-font-mono); font-variant-ligatures: none; font: 600 12px var(--gu-font-mono);"),
    ).toBe(true);
    expect(ligaturesOn("font: 400 12px var(--gu-font-ui);")).toBe(false);
  });

  it("every rule in a mono face turns ligatures off after setting the face", () => {
    const missing: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (ligaturesOn(m[2])) missing.push(`${path.basename(file)}: ${m[1].trim()}`);
      }
    }
    expect(files.length).toBeGreaterThan(5);
    expect(missing).toEqual([]);
  });
});

describe("active marks", () => {
  // A 2px mark must reach 3:1, which --gu-primary does not in dark; --gu-ring does (the contrast test checks it on
  // background, surface and selected)
  it("the active query tab and sidebar item are marked in the ring colour", () => {
    const marks = [...css.matchAll(/\.(gu-query-tab\[data-active="true"\]|gu-sidebar-item\[aria-current="true"\])\s*\{([^}]*)\}/g)];
    expect(marks).toHaveLength(2);
    for (const [, , body] of marks) expect(body).toMatch(/box-shadow:\s*inset[^;]*2px[^;]*var\(--gu-ring\)/);
  });

  it("no 2px mark is drawn in the primary colour", () => {
    expect(css).not.toMatch(/box-shadow:\s*inset[^;]*var\(--gu-primary\)/);
  });
});

describe("compact controls", () => {
  it("the zoom buttons, view switch segments and inspector tabs are the 28px compact control", () => {
    for (const name of ["gu-zoom button", "gu-view-switch button", "gu-inspector-tabs button"]) {
      expect(rule(name), name).toMatch(/(?:^|;)\s*height:\s*var\(--gu-density-compact-control\)/);
    }
    expect(rule("gu-zoom button")).toMatch(/width:\s*var\(--gu-density-compact-control\)/);
  });
});

describe("the shell's drawers", () => {
  it("stay inside the shell: nothing in shell.css is fixed to the window", () => {
    const shell = readFileSync(path.join(src, "shell/shell.css"), "utf8");
    expect(shell).not.toMatch(/position:\s*fixed/);
  });
});

describe("the query tab rename field", () => {
  it("is styled at every width: its rules sit outside any media query", () => {
    const shell = readFileSync(path.join(src, "shell/shell.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const selector of [".gu-query-tab-input {", ".gu-query-tab-input:focus-visible {"]) {
      const at = shell.indexOf(selector);
      expect(at, selector).toBeGreaterThan(-1);
      const before = shell.slice(0, at);
      const depth = (before.match(/\{/g)?.length ?? 0) - (before.match(/\}/g)?.length ?? 0);
      expect(depth, selector).toBe(0);
    }
  });
});

describe("custom properties", () => {
  // Set inline by components (style props), so no stylesheet defines them
  const inline = new Set(["--gu-swatch", "--gu-graph-cover", "--gu-graph-top-clear", ...[..."columns rows areas narrow-columns narrow-rows narrow-areas results-size lesson-width top-height status-height tabs-height bottom".split(" ")].map((n) => `--gu-shell-${n}`)]);
  const defined = new Set([...css.matchAll(/(--gu-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const used = [...new Set([...css.matchAll(/var\((--gu-[a-z0-9-]+)/g)].map((m) => m[1]))];

  it("every --gu-* a stylesheet reads is defined", () => {
    expect(used.filter((name) => !defined.has(name) && !inline.has(name))).toEqual([]);
  });
});

describe("the hidden attribute", () => {
  // The rule that makes every part honour `hidden`, whatever display its class sets
  const base = readFileSync(path.join(src, "styles/base.css"), "utf8");
  const selector = /^([^{}\n]*\[hidden\][^{}\n]*)\{\s*display:\s*none\s*!important;?\s*\}/m.exec(base)?.[1].trim() ?? "";

  it("hides an element with hidden, but leaves hidden=\"until-found\" to the browser, so find in page reveals it", () => {
    expect(selector).not.toBe("");
    const plain = document.createElement("div");
    plain.setAttribute("hidden", "");
    const findable = document.createElement("div");
    findable.setAttribute("hidden", "until-found");
    expect(plain.matches(selector)).toBe(true);
    expect(findable.matches(selector)).toBe(false);
  });
});

describe("states that must stay readable and visible", () => {
  /** The declarations of every rule whose selector list holds `selector` exactly. */
  function decls(selector: string): string {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const found = [...bare.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1].split(",").map((x) => x.trim()).includes(selector));
    if (found.length === 0) throw new Error(`no rule for ${selector}`);
    return found.map((m) => m[2]).join("\n");
  }
  const ring = /outline:\s*var\(--gu-focus-width\) solid var\(--gu-ring\)/;

  it("a hidden legend entry keeps its name and count readable; only the swatch fades", () => {
    expect(decls('.gu-legend li[data-hidden="true"] .gu-legend-name')).toMatch(/color:\s*var\(--gu-muted-foreground\)/);
    expect(decls('.gu-legend li[data-hidden="true"] .gu-legend-name')).not.toMatch(/opacity/);
    expect(decls('.gu-legend li[data-hidden="true"] .gu-legend-count')).not.toMatch(/opacity/);
    expect(decls('.gu-legend li[data-hidden="true"] .gu-swatch')).toMatch(/opacity:\s*0\.45/);
  });

  it("a focused menu item, the fold trigger and the results scroller show the token ring", () => {
    expect(decls('.gu-menu [role="menuitem"]:focus-visible')).toMatch(ring);
    expect(decls(".gu-fold-trigger:focus-visible")).toMatch(ring);
    expect(decls(".gu-results-scroll:focus-visible")).toMatch(ring);
  });

  it("the legend's fold chevron does not turn under reduced motion", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*\.gu-legend-fold::after\s*\{\s*transition:\s*none/);
  });

  it("on a phone the toast sits above the shell's bars, and the sheet's Close is a 44px target", () => {
    expect(css).toMatch(/\.gu-toast-region\s*\{[^}]*inset:\s*auto 16px calc\(var\(--gu-shell-bottom, 0px\) \+ 16px\)/);
    expect(decls(".gu-card-sheet .gu-card-close")).toMatch(/width:\s*44px;[\s\S]*height:\s*44px/);
  });

  it("every button-like control has a pressed state: a token shade over its own fill", () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const pressed = /:is\(([^)]*(?:\([^)]*\)[^)]*)*)\):active:not\(:disabled, \[aria-disabled="true"\]\)\s*\{([^}]*)\}/.exec(bare);
    expect(pressed).not.toBeNull();
    const selectors = pressed![1].split(",").map((s) => s.trim());
    for (const control of [
      ".gu-button", ".gu-icon-button", ".gu-view-switch button", ".gu-zoom button", ".gu-box-toggle", ".gu-legend-hide",
      ".gu-choice-item", ".gu-results-tabs button", ".gu-inspector-tabs button", ".gu-sidebar-item", ".gu-query-tab-add",
      ".gu-phone-list button", '.gu-menu [role="menuitem"]', ".gu-cell-node-button", ".gu-cell-edge-button", ".gu-fold-trigger",
    ]) {
      expect(selectors).toContain(control);
    }
    expect(pressed![2]).toMatch(/background-image:\s*linear-gradient\(color-mix\(in srgb, var\(--gu-foreground\) \d+%, transparent\)/);
  });

  it("the graph root has no focus rule of its own that would hide a ring", () => {
    expect(css).not.toMatch(/\.gu-graph:focus\b/);
  });

  it("hidden=\"until-found\" is matched in any letter case", () => {
    const base = readFileSync(path.join(src, "styles/base.css"), "utf8");
    expect(base).toMatch(/\[hidden\]:not\(\[hidden="until-found" i\]\)/);
  });
});
