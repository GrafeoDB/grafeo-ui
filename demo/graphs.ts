// The graphs the demo's layout pages offer (?part=layouts, ?part=explore).
import type { QueryResult } from "../src/index.js";
import { communitiesResult, dagResult, deepTreeResult, gnmResult, largeResult, sampleResult, treeResult } from "./sample.js";
import lab from "./lab-graphs.json";
import hierarchies from "./hierarchy-graphs.json";

const LADDER = [
  [1000, 4000],
  [3000, 12000],
  [5000, 20000],
  [9001, 36004],
  [1000, 25000],
  [20000, 80000],
];

/** kosmeo's lab graphs (from its lab/lab2.json), as a query result. */
function labResult(name: keyof typeof lab): QueryResult {
  const { nodes, edges } = lab[name];
  return {
    columns: ["n"],
    rows: [],
    nodes: nodes.map(([id, label]) => ({ id, labels: [], properties: { name: label } })),
    edges: edges.map(([source, target], i) => ({ id: `e${i}`, type: "EDGE", source, target, properties: {} })),
  };
}

/** A real hierarchy: a folder tree of one of Grafeo's repositories (scripts/hierarchy-graphs.ts). */
function folderResult(name: keyof typeof hierarchies): QueryResult {
  const { nodes, edges } = hierarchies[name];
  return {
    columns: ["n"],
    rows: [],
    nodes: nodes.map(([id, label, kind]) => ({ id, labels: [kind], properties: { name: label } })),
    edges: edges.map(([source, target], i) => ({ id: `h${i}`, type: "HOLDS", source, target, properties: {} })),
  };
}

export interface DemoGraph {
  key: string;
  name: string;
  /** The group a picker lists it under. */
  group: string;
  make(): QueryResult;
}

export const GRAPHS: DemoGraph[] = [
  { key: "sample", name: "Home sample", group: "Samples", make: sampleResult },
  ...(Object.keys(lab) as (keyof typeof lab)[])
    .filter((name) => name !== "sample")
    .map((name) => ({ key: `lab-${name}`, name: `Lab: ${name}`, group: "kosmeo's lab", make: () => labResult(name) })),
  { key: "tree-100", name: "Random tree 100", group: "Trees and DAGs", make: () => treeResult(100) },
  { key: "tree-1000", name: "Random tree 1,000", group: "Trees and DAGs", make: () => treeResult(1000) },
  { key: "dag-100", name: "Random DAG 100", group: "Trees and DAGs", make: () => dagResult(100) },
  { key: "dag-500", name: "Random DAG 500", group: "Trees and DAGs", make: () => dagResult(500) },
  { key: "folders-grafeo-ui-src", name: "Folders: grafeo-ui src", group: "Folder trees", make: () => folderResult("grafeo-ui-src") },
  { key: "folders-grafeo", name: "Folders: grafeo (folders only)", group: "Folder trees", make: () => folderResult("grafeo-folders") },
  { key: "folders-grafeo-crates", name: "Folders: grafeo crates", group: "Folder trees", make: () => folderResult("grafeo-crates") },
  // Graphs with structure to show at size: the ladder's families are uniform (gnm) or small-world (clustered)
  ...[[200, 800], [1000, 4000], [5000, 20000], [9001, 36004]].map(([n, m]) => ({
    key: `communities-${n}-${m}`,
    name: `Communities ${n.toLocaleString("en")} / ${m.toLocaleString("en")}`,
    group: "Structure",
    make: () => communitiesResult(n, m),
  })),
  { key: "deep-tree-1000", name: "Deep tree 1,000", group: "Structure", make: () => deepTreeResult(1000) },
  { key: "deep-tree-9001", name: "Deep tree 9,001", group: "Structure", make: () => deepTreeResult(9001) },
  ...LADDER.flatMap(([n, m]) => [
    { key: `clustered-${n}-${m}`, name: `Clustered ${n.toLocaleString("en")} / ${m.toLocaleString("en")}`, group: "Ladder", make: () => largeResult(n, m) },
    { key: `gnm-${n}-${m}`, name: `gnm ${n.toLocaleString("en")} / ${m.toLocaleString("en")}`, group: "Ladder", make: () => gnmResult(n, m) },
  ]),
];
