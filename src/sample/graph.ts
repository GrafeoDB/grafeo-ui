// The sample graph of the Grafeo home page and the Playground: one source for the statements that load it, its
// layout (scripts/sample-layout.ts) and its picture. Every node has a stable `key`; a match names nodes by it.

export type SampleLabel = "Person" | "Company" | "City" | "AI";
export type SampleEdgeType = "KNOWS" | "WORKS_AT" | "LIVES_IN" | "BASED_IN" | "BUILT" | "OWNS";

export interface SampleNode {
  key: string;
  label: SampleLabel;
  name: string;
}

export interface SampleEdge {
  source: string;
  target: string;
  type: SampleEdgeType;
}

export interface SampleGraph {
  nodes: SampleNode[];
  edges: SampleEdge[];
}

// The cast is inspired by the series Silicon Valley: people, the companies they work for and where they live
type Person = [name: string, company: string, city: string];
const people: Person[] = [
  ["Richard", "Pied Piper", "Palo Alto"], ["Gilfoyle", "Pied Piper", "Palo Alto"], ["Dinesh", "Pied Piper", "Palo Alto"],
  ["Jared", "Pied Piper", "Menlo Park"], ["Carla", "Pied Piper", "San Francisco"], ["Erlich", "Aviato", "Palo Alto"],
  ["Jian-Yang", "Aviato", "Palo Alto"], ["Big Head", "Bachmanity", "Palo Alto"], ["Gavin", "Hooli", "Mountain View"],
  ["Hoover", "Hooli", "Mountain View"], ["Denpok", "Hooli", "Mountain View"], ["Jack", "Hooli", "San Francisco"],
  ["Monica", "Raviga", "Menlo Park"], ["Laurie", "Raviga", "Menlo Park"], ["Peter", "Raviga", "Menlo Park"],
  ["Ed", "Raviga", "Los Altos"], ["Russ", "Bachmanity", "Los Altos"], ["Ron", "Pied Piper", "Cupertino"],
];
const companies: [string, string][] = [
  ["Pied Piper", "Palo Alto"], ["Hooli", "Mountain View"], ["Raviga", "Menlo Park"],
  ["Aviato", "Palo Alto"], ["Bachmanity", "San Francisco"], ["Endframe", "Cupertino"],
];
const cities = ["Palo Alto", "Mountain View", "Menlo Park", "Cupertino", "San Francisco", "Los Altos"];
// The AIs of the series, and who built or owns them (Anton and Jian-Yang's fridge are the inside jokes)
const ais: [name: string, owner: string, how: "BUILT" | "OWNS"][] = [
  ["Anton", "Gilfoyle", "BUILT"], ["Son of Anton", "Gilfoyle", "BUILT"], ["Fiona", "Raviga", "OWNS"], ["Jian-Yang's fridge", "Jian-Yang", "OWNS"],
];
const key = (name: string) => name.toLowerCase().replace(/'/g, "").replace(/\s+/g, "-");

const knows: [string, string][] = [
  ["Richard", "Big Head"], ["Richard", "Jared"], ["Richard", "Monica"], ["Richard", "Gilfoyle"], ["Gilfoyle", "Dinesh"],
  ["Dinesh", "Carla"], ["Jared", "Dinesh"], ["Jian-Yang", "Erlich"], ["Erlich", "Big Head"], ["Erlich", "Richard"],
  ["Big Head", "Gavin"], ["Gavin", "Hoover"], ["Gavin", "Denpok"], ["Gavin", "Jack"], ["Jack", "Laurie"],
  ["Monica", "Laurie"], ["Monica", "Peter"], ["Laurie", "Ed"], ["Peter", "Gavin"], ["Russ", "Richard"], ["Ron", "Richard"],
];

/** 34 nodes (18 people, 6 companies, 6 cities, 4 AIs) and 67 relationships. */
export const sampleGraph: SampleGraph = {
  nodes: [
    ...people.map(([name]) => ({ key: key(name), label: "Person" as const, name })),
    ...companies.map(([name]) => ({ key: key(name), label: "Company" as const, name })),
    ...cities.map((name) => ({ key: key(name), label: "City" as const, name })),
    ...ais.map(([name]) => ({ key: key(name), label: "AI" as const, name })),
  ],
  edges: [
    ...knows.map(([a, b]) => ({ source: key(a), target: key(b), type: "KNOWS" as const })),
    ...people.map(([name, company]) => ({ source: key(name), target: key(company), type: "WORKS_AT" as const })),
    ...people.map(([name, , city]) => ({ source: key(name), target: key(city), type: "LIVES_IN" as const })),
    ...companies.map(([name, city]) => ({ source: key(name), target: key(city), type: "BASED_IN" as const })),
    ...ais.map(([name, owner, how]) => ({ source: key(owner), target: key(name), type: how })),
  ],
};

const quote = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

/** GQL statements that load a sample graph into an empty database: nodes first, then edges matched by key. */
export function toInserts(graph: SampleGraph = sampleGraph): string[] {
  const nodes = graph.nodes.map((n) => `INSERT (:${n.label} {key: ${quote(n.key)}, name: ${quote(n.name)}})`);
  const edges = graph.edges.map((e) => `MATCH (a {key: ${quote(e.source)}}), (b {key: ${quote(e.target)}}) INSERT (a)-[:${e.type}]->(b)`);
  return [...nodes, ...edges];
}
