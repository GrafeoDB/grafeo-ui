// Fails when a published declaration file has a relative import that consumers cannot resolve:
// every relative specifier must end in .js (or .css for a style import).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist", "types");
// \s matches line breaks, so an import or export split across lines is found too
const SPECIFIER = /(?:from\s+|import\s*\(\s*|import\s+)["'](\.{1,2}\/[^"']*)["']/g;

/** The relative specifiers in a declaration file that a consumer cannot resolve: not ending in .js (or .css). */
export function relativeImportsWithoutJs(text: string): string[] {
  return [...text.matchAll(SPECIFIER)].map((m) => m[1]).filter((spec) => !/\.(js|css)$/.test(spec));
}

const bad: string[] = [];

function walk(d: string): void {
  for (const entry of readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".d.ts")) {
      for (const spec of relativeImportsWithoutJs(readFileSync(full, "utf8"))) bad.push(`${path.relative(dir, full)}: ${spec}`);
    }
  }
}

// Run as a script (the build); a test imports the check without running it
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  walk(dir);
  if (bad.length) {
    console.error(`declaration files have relative imports without a .js suffix:\n${bad.join("\n")}`);
    process.exit(1);
  }
  console.log("declaration imports ok");
}
