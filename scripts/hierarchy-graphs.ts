// Real hierarchies for the demo's layout comparison (?part=layouts): folder trees of Grafeo's own repositories, from
// `git ls-files`, each node a folder or a file and each edge from a folder to what it holds.
//   node scripts/hierarchy-graphs.ts <grafeo-ui checkout> <grafeo checkout>      writes demo/hierarchy-graphs.json
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

type Tree = { nodes: [string, string, "Folder" | "File"][]; edges: [string, string][] };

/** The tree of `paths` under `root`: every folder on the way and, unless `foldersOnly`, every file. */
function folderTree(repo: string, prefix: string, foldersOnly: boolean): Tree {
  const files = execFileSync("git", ["ls-files", prefix], { cwd: repo, encoding: "utf8" }).split("\n").filter(Boolean);
  const nodes = new Map<string, "Folder" | "File">();
  const edges: [string, string][] = [];
  const add = (path: string, kind: "Folder" | "File") => {
    if (nodes.has(path)) return;
    nodes.set(path, kind);
    const cut = path.lastIndexOf("/");
    if (cut < 0) return;
    const parent = path.slice(0, cut);
    add(parent, "Folder");
    edges.push([parent, path]);
  };
  for (const file of files) {
    const cut = file.lastIndexOf("/");
    if (foldersOnly) {
      if (cut >= 0) add(file.slice(0, cut), "Folder");
    } else add(file, "File");
  }
  // One tree, not a forest: the repository holds its top-level entries
  const held = new Set(edges.map(([, child]) => child));
  const tops = [...nodes.keys()].filter((path) => !held.has(path));
  if (tops.length > 1) {
    const root = repo.slice(repo.lastIndexOf("/") + 1);
    nodes.set(root, "Folder");
    for (const top of tops) edges.push([root, top]);
  }
  return { nodes: [...nodes].map(([path, kind]) => [path, path.slice(path.lastIndexOf("/") + 1), kind]), edges };
}

// Forward slashes: the repository's name is read after the last one
const [ui, grafeo] = process.argv.slice(2).map((dir) => dir.replace(/\\/g, "/").replace(/\/$/, ""));
if (!ui || !grafeo) {
  console.error("usage: node scripts/hierarchy-graphs.ts <grafeo-ui checkout> <grafeo checkout>");
  process.exit(1);
}
const out = {
  "grafeo-ui-src": folderTree(ui, "src", false),
  "grafeo-folders": folderTree(grafeo, ".", true),
  "grafeo-crates": folderTree(grafeo, "crates", false),
};
writeFileSync(new URL("../demo/hierarchy-graphs.json", import.meta.url), JSON.stringify(out));
for (const [name, tree] of Object.entries(out)) console.log(name, tree.nodes.length, "nodes", tree.edges.length, "edges");
