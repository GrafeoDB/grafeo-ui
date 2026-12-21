import type { QueryResult, ResultEdge, ResultNode } from "../src/result/types.js";
import { sampleGraph } from "../src/sample/graph.js";

// The demo's sample is the package's (the grafeo.dev hero graph), plus each person's role, on the person and on
// their WORKS_AT, and each person's city as a property.
const ROLES: Record<string, string> = {
  richard: "CEO", gilfoyle: "Engineer", dinesh: "Engineer", jared: "COO", carla: "Engineer", erlich: "Founder",
  "jian-yang": "Engineer", "big-head": "Founder", gavin: "CEO", hoover: "Executive", denpok: "Guru", jack: "CEO",
  monica: "Investor", laurie: "Investor", peter: "Investor", ed: "Investor", russ: "Investor", ron: "Lawyer",
};

/** The graph: 34 nodes (Person, Company, City, AI) and 67 edges, one row per edge. */
export function sampleResult(): QueryResult {
  const names = new Map(sampleGraph.nodes.map((n) => [n.key, n.name]));
  const city = new Map(sampleGraph.edges.filter((e) => e.type === "LIVES_IN").map((e) => [e.source, names.get(e.target)!]));
  const nodes: ResultNode[] = sampleGraph.nodes.map(({ key, label, name }) => ({
    id: key, labels: [label], properties: label === "Person" ? { name, key, role: ROLES[key], city: city.get(key)! } : { name, key },
  }));
  const edges: ResultEdge[] = sampleGraph.edges.map(({ source, target, type }, i) => ({
    id: `e${i}`, type, source, target, properties: type === "WORKS_AT" ? { role: ROLES[source] } : {},
  }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return {
    columns: ["a", "r", "b"],
    rows: edges.map((e) => [byId.get(e.source), e, byId.get(e.target)]),
    nodes,
    edges,
    timeMs: 4.1,
  };
}

// Where the cities and companies are (longitude, latitude), for place by location; the people stay unlocated
const PLACES: Record<string, [number, number]> = {
  "palo-alto": [-122.143, 37.4419], "mountain-view": [-122.0839, 37.3861], "menlo-park": [-122.1817, 37.453],
  cupertino: [-122.0322, 37.323], "san-francisco": [-122.4194, 37.7749], "los-altos": [-122.1141, 37.3852],
  "pied-piper": [-122.1598, 37.4443], hooli: [-122.0841, 37.422], raviga: [-122.2116, 37.4204],
  aviato: [-122.1697, 37.4275], bachmanity: [-122.3972, 37.7897], endframe: [-122.009, 37.3349],
};

/** The sample with a WGS 84 point on each city and company, as grafeo 0.6.4 writes it. */
export function locatedResult(): QueryResult {
  const base = sampleResult();
  const nodes = base.nodes.map((n) => {
    const at = PLACES[n.id];
    return at ? { ...n, properties: { ...n.properties, location: { $point: { crs: "wgs-84", longitude: at[0], latitude: at[1] } } } } : n;
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return { ...base, nodes, rows: base.edges.map((e) => [byId.get(e.source), e, byId.get(e.target)]) };
}

/** A small deterministic generator (mulberry32), so a large result is the same on every run. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LARGE_LABELS = ["Person", "Company", "City", "Product", "Event", "Topic", "Team", "Paper", "Venue", "Tag"];

/**
 * A synthetic result of `nodes` nodes and `edges` edges, the same on every call. Labels are skewed (the first ones
 * are the largest), and edges favour nearby ids, so the layout finds clusters.
 */
export function largeResult(nodes: number, edges: number): QueryResult {
  const rand = random(nodes * 31 + edges);
  const out: ResultNode[] = [];
  for (let i = 0; i < nodes; i++) {
    const label = LARGE_LABELS[Math.min(LARGE_LABELS.length - 1, Math.floor(-Math.log(1 - rand()) * 2.2))];
    out.push({ id: `n${i}`, labels: [label], properties: { name: `${label} ${i}` } });
  }
  const rels: ResultEdge[] = [];
  for (let i = 0; i < edges && nodes > 0; i++) {
    const source = Math.floor(rand() * nodes);
    const near = rand() < 0.8;
    const target = near
      ? (source + 1 + Math.floor(rand() * 20)) % nodes
      : Math.floor(rand() * nodes);
    rels.push({ id: `r${i}`, type: near ? "LINKS" : "SEES", source: `n${source}`, target: `n${target}`, properties: {} });
  }
  return { columns: ["n"], rows: out.slice(0, 1000).map((n) => [n]), nodes: out, edges: rels };
}

/**
 * A uniform random graph of `nodes` nodes and exactly `edges` distinct edges, no loops: kosmeo's "gnm" test
 * family (docs/test-graphs.md there), the same edges in the same order as its Rust and Python generators.
 */
export function gnmResult(nodes: number, edges: number): QueryResult {
  const M = (1n << 64n) - 1n;
  // SplitMix64, seeded as the clustered family is
  let state = BigInt((nodes * 31 + edges) >>> 0);
  const next = () => {
    state = (state + 0x9e3779b97f4a7c15n) & M;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & M;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & M;
    return z ^ (z >> 31n);
  };
  const n = BigInt(nodes);
  const below = () => Number((next() * n) >> 64n);
  const out: ResultNode[] = Array.from({ length: nodes }, (_, i) => ({ id: `n${i}`, labels: [], properties: { name: `${i}` } }));
  const rels: ResultEdge[] = [];
  const seen = new Set<number>();
  while (rels.length < Math.min(edges, (nodes * (nodes - 1)) / 2)) {
    const a = below();
    const b = below();
    const pair = Math.min(a, b) * nodes + Math.max(a, b);
    if (a === b || seen.has(pair)) continue;
    seen.add(pair);
    rels.push({ id: `r${rels.length}`, type: "EDGE", source: `n${a}`, target: `n${b}`, properties: {} });
  }
  return { columns: ["n"], rows: out.slice(0, 1000).map((node) => [node]), nodes: out, edges: rels };
}

/**
 * A random tree of `nodes` nodes, the same on every call: each node after the first hangs from one of the nodes
 * before it, picked uniformly (a random recursive tree: shallow and bushy, as many real hierarchies are near the top).
 */
export function treeResult(nodes: number): QueryResult {
  const rand = random(nodes * 31 + 7);
  const out: ResultNode[] = Array.from({ length: nodes }, (_, i) => ({ id: `t${i}`, labels: [i === 0 ? "Root" : "Item"], properties: { name: `${i}` } }));
  const rels: ResultEdge[] = [];
  for (let i = 1; i < nodes; i++) rels.push({ id: `p${i}`, type: "HOLDS", source: `t${Math.floor(rand() * i)}`, target: `t${i}`, properties: {} });
  return { columns: ["n"], rows: [], nodes: out, edges: rels };
}

/**
 * A graph with communities to find: a planted partition of about sqrt(nodes) groups of uneven size (up to about 6 to
 * 1), `edges` distinct edges, 90% inside a group and 10% between, the same on every call. A node's label is its
 * group's colour class (group mod 8, "Class 1" to "Class 8"), so every node has one of the 8 colours; its name is
 * its group and index ("12.5").
 */
export function communitiesResult(nodes: number, edges: number): QueryResult {
  const rand = random(nodes * 31 + edges + 5);
  const k = Math.max(2, Math.round(Math.sqrt(nodes)));
  const weights = Array.from({ length: k }, () => 1 + 5 * rand() ** 2);
  const total = weights.reduce((a, b) => a + b, 0);
  const sizes = weights.map((w) => Math.max(2, Math.floor((w / total) * nodes)));
  // What the rounding left over goes round the groups, one node each
  for (let g = 0, left = nodes - sizes.reduce((a, b) => a + b, 0); left > 0; g = (g + 1) % k, left--) sizes[g]++;
  const start = sizes.map((_, g) => sizes.slice(0, g).reduce((a, b) => a + b, 0));
  const group = new Int32Array(nodes);
  sizes.forEach((size, g) => group.fill(g, start[g], start[g] + size));
  const out: ResultNode[] = Array.from({ length: nodes }, (_, i) => ({ id: `c${i}`, labels: [`Class ${(group[i] % 8) + 1}`], properties: { name: `${group[i] + 1}.${i - start[group[i]]}` } }));
  const rels: ResultEdge[] = [];
  const seen = new Set<number>();
  while (rels.length < Math.min(edges, (nodes * (nodes - 1)) / 2)) {
    const a = Math.floor(rand() * nodes);
    const g = group[a];
    const inside = rand() < 0.9;
    const b = inside ? start[g] + Math.floor(rand() * sizes[g]) : Math.floor(rand() * nodes);
    const pair = Math.min(a, b) * nodes + Math.max(a, b);
    if (a === b || seen.has(pair) || (!inside && group[b] === g)) continue;
    seen.add(pair);
    rels.push({ id: `c${rels.length}e`, type: inside ? "WITHIN" : "BETWEEN", source: `c${a}`, target: `c${b}`, properties: {} });
  }
  return { columns: ["n"], rows: out.slice(0, 1000).map((node) => [node]), nodes: out, edges: rels };
}

/**
 * A deep tree of `nodes` nodes, the same on every call: each node that branches has 2 to 4 children, and 40% of
 * children branch again, so it grows slowly and runs deep (29 levels at 1,000 nodes, 35 at 9,001) rather
 * than wide and shallow as a random tree does. Labels: Root, Branch (with children) and Leaf.
 */
export function deepTreeResult(nodes: number): QueryResult {
  const rand = random(nodes * 31 + 13);
  const parent: number[] = [-1];
  let frontier = [0];
  while (parent.length < nodes) {
    const next: number[] = [];
    for (const p of frontier) {
      const children = 2 + Math.floor(rand() * 3);
      for (let c = 0; c < children && parent.length < nodes; c++) {
        parent.push(p);
        if (rand() < 0.4) next.push(parent.length - 1);
      }
    }
    // A level where no child branches goes on from its last node, so the tree always reaches `nodes`
    frontier = next.length > 0 ? next : [parent.length - 1];
  }
  const branches = new Set(parent);
  const out: ResultNode[] = parent.map((_, i) => ({ id: `k${i}`, labels: [i === 0 ? "Root" : branches.has(i) ? "Branch" : "Leaf"], properties: { name: `${i}` } }));
  const rels: ResultEdge[] = parent.slice(1).map((p, i) => ({ id: `k${i + 1}e`, type: "HOLDS", source: `k${p}`, target: `k${i + 1}`, properties: {} }));
  return { columns: ["n"], rows: [], nodes: out, edges: rels };
}

/**
 * A random directed acyclic graph of `nodes` nodes and about 1.5 edges per node, the same on every call: each edge
 * goes from a node to a later one, so no cycle can form; no pair twice.
 */
export function dagResult(nodes: number): QueryResult {
  const rand = random(nodes * 37 + 11);
  const out: ResultNode[] = Array.from({ length: nodes }, (_, i) => ({ id: `d${i}`, labels: ["Step"], properties: { name: `${i}` } }));
  const rels: ResultEdge[] = [];
  const seen = new Set<number>();
  // No more than the pairs there are, or a graph of 1 to 3 nodes never gets its edges
  const wanted = Math.min(Math.round(nodes * 1.5), (nodes * (nodes - 1)) / 2);
  while (rels.length < wanted) {
    const a = Math.floor(rand() * nodes);
    const b = Math.floor(rand() * nodes);
    if (a === b || seen.has(Math.min(a, b) * nodes + Math.max(a, b))) continue;
    seen.add(Math.min(a, b) * nodes + Math.max(a, b));
    rels.push({ id: `r${rels.length}`, type: "LEADS_TO", source: `d${Math.min(a, b)}`, target: `d${Math.max(a, b)}`, properties: {} });
  }
  return { columns: ["n"], rows: [], nodes: out, edges: rels };
}

/** The sample with a few scalar columns and two engine warnings, for the results panel. */
export function resultsSample(): QueryResult {
  const base = sampleResult();
  const people = base.nodes.filter((n) => n.labels[0] === "Person");
  const rows = people.map((p, i) => [
    p,
    p.properties.role,
    p.properties.city,
    i % 2 === 0 ? true : null,
    base.edges.find((e) => e.source === p.id) ?? null,
    { score: 0.5 + i / 10, tags: ["a", "b"] },
  ]);
  rows.push([
    { id: "long", labels: ["Person"], properties: { name: "A person with a very long name that keeps going past the column" } },
    1234567,
    "A very long value that must be cut with an ellipsis and keep its full text in the title attribute",
    false,
    null,
    null,
  ]);
  return {
    columns: ["person", "role", "city", "active", "first_edge", "meta"],
    rows,
    nodes: base.nodes,
    edges: base.edges,
    timeMs: 4.1,
    plan: "Project\n  Filter (role = 'CEO')\n    NodeScan (Person)",
  };
}

/** Places as grafeo 0.6.4 writes points, one per system, a list of two and none, for the results panel. */
export function pointsSample(): QueryResult {
  const office = { $point: { crs: "wgs-84", longitude: -122.143, latitude: 37.4419 } };
  const campus = { $point: { crs: "wgs-84-3d", longitude: -122.0839, latitude: 37.3861, height: 32.5 } };
  return {
    columns: ["name", "location"],
    rows: [
      ["Pied Piper", office],
      ["Hooli campus", campus],
      ["Server room", { $point: { crs: "cartesian", x: 3.0, y: -0.5 } }],
      ["Rack 4", { $point: { crs: "cartesian-3d", x: 0.1, y: 0.2, z: 0.3 } }],
      ["Commute", [office, campus]],
      ["Remote", null],
    ],
    nodes: [],
    edges: [],
    timeMs: 1.2,
  };
}

/** Up to 100 warnings: a count from the URL (`?warnings=Infinity`) cannot exhaust the page. */
const MAX_WARNINGS = 100;

export function withWarnings(result: QueryResult, count = 2): QueryResult {
  const wanted = Number.isFinite(count) ? Math.min(MAX_WARNINGS, Math.max(0, Math.floor(count))) : MAX_WARNINGS;
  const two = [
    { code: "01N01", kind: "deprecation", message: "The syntax MATCH ... WHERE id(n) is deprecated; use element_id(n)." },
    { code: "01N02", kind: "performance", message: "This query scans every Person node.", position: { line: 2, column: 5 } },
  ];
  // More than two: short ones after the first two, one line each
  const more = Array.from({ length: Math.max(0, wanted - 2) }, (_, i) => ({
    code: "01N03",
    kind: "performance",
    message: `Scan ${i + 3} of Person.`,
  }));
  return { ...result, warnings: [...two, ...more].slice(0, wanted) };
}

/**
 * The sample as the workbench query returns it: the whole graph, and 8 rows for the table (Richard, each friend he
 * knows, then the friend's employer or the KNOWS relationship).
 */
export function workbenchResult(): QueryResult {
  const base = sampleResult();
  const byId = new Map(base.nodes.map((n) => [n.id, n]));
  const richard = byId.get("richard");
  const friends = ["big-head", "jared", "monica", "gilfoyle"];
  const worksAt = friends.map((f) => {
    const w = base.edges.find((e) => e.source === f && e.type === "WORKS_AT")!;
    return [richard, byId.get(f), w, byId.get(w.target)];
  });
  const knows = friends.map((f) => {
    const k = base.edges.find((e) => e.type === "KNOWS" && e.source === "richard" && e.target === f)!;
    return [richard, byId.get(f), k, null];
  });
  return { ...base, columns: ["p", "f", "w", "c"], rows: [...worksAt, ...knows] };
}

/**
 * The Playground's first view of Pied Piper: who is tied to the company, by full name (the query
 * `MATCH (p:Person)-[r]->(c:Company {key: 'pied-piper'}) RETURN p, r, c`), 11 nodes in a star.
 */
export function starResult(): QueryResult {
  const people: [key: string, name: string, types: string[]][] = [
    ["richard-hendricks", "Richard Hendricks", ["FOUNDED", "WORKS_AT", "WORKS_AT", "WORKS_AT"]],
    ["erlich-bachman", "Erlich Bachman", ["INVESTED_IN"]],
    ["peter-gregory", "Peter Gregory", ["INVESTED_IN"]],
    ["russ-hanneman", "Russ Hanneman", ["INVESTED_IN"]],
    ["bertram-gilfoyle", "Bertram Gilfoyle", ["WORKS_AT"]],
    ["carla-walton", "Carla Walton", ["WORKS_AT"]],
    ["dinesh-chugtai", "Dinesh Chugtai", ["WORKS_AT"]],
    ["jack-barker", "Jack Barker", ["WORKS_AT"]],
    ["jared-dunn", "Jared Dunn", ["WORKS_AT"]],
    ["ron-laflamme", "Ron LaFlamme", ["WORKS_AT"]],
  ];
  const company: ResultNode = { id: "pied-piper", labels: ["Company"], properties: { name: "Pied Piper", key: "pied-piper" } };
  const nodes: ResultNode[] = [...people.map(([key, name]) => ({ id: key, labels: ["Person"], properties: { name, key } })), company];
  const edges: ResultEdge[] = people.flatMap(([key, , types]) => types.map((type, i) => ({ id: `e:${key}:${i}`, type, source: key, target: "pied-piper", properties: {} })));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return { columns: ["p", "r", "c"], rows: edges.map((e) => [byId.get(e.source), e, company]), nodes, edges };
}

/** One node, as `MATCH (c:Company {key: 'hooli'}) RETURN c` gives in the Playground. */
export function oneResult(): QueryResult {
  const hooli: ResultNode = { id: "hooli", labels: ["Company"], properties: { name: "Hooli", key: "hooli" } };
  return { columns: ["c"], rows: [[hooli]], nodes: [hooli], edges: [] };
}
