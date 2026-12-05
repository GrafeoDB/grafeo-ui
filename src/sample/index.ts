// @grafeo-db/ui/sample: the sample graph of the Grafeo home page and the Playground, as data only. No React, no
// Sigma and no CSS, so a site can read it without the parts.
import type { GraphMatch } from "../graph/GraphView.js";
import type { EdgeTone } from "../graph/model.js";
import type { QueryResult } from "../result/types.js";
import type { LabelStyles } from "../style/label-style.js";
import { sampleGraph, toInserts, type SampleEdge, type SampleEdgeType, type SampleGraph, type SampleLabel, type SampleNode } from "./graph.js";
import { SAMPLE_POSITIONS } from "./positions.js";
import { SAMPLE_VIEW } from "./view.js";

export { sampleGraph, toInserts, SAMPLE_VIEW };
export type { SampleEdge, SampleEdgeType, SampleGraph, SampleLabel, SampleNode };

/** Where each sample node is drawn: its key's place in the view box (`SAMPLE_VIEW`), y growing down. */
export const samplePositions: {
  viewBox: { x: number; y: number; width: number; height: number };
  positions: Readonly<Record<string, { x: number; y: number }>>;
} = {
  viewBox: { x: 0, y: 0, width: SAMPLE_VIEW.width, height: SAMPLE_VIEW.height },
  positions: SAMPLE_POSITIONS,
};

/**
 * The home page's look per label, for a CategoryProvider's `initialStyles`: Person circles in Colour 1, Company in
 * Colour 2, City squares in Colour 3 and AI diamonds in Colour 4, at the home page's radii.
 */
export const sampleStyles: LabelStyles = {
  Person: { slot: 0, shape: "circle", size: 6 },
  Company: { slot: 1, shape: "circle", size: 8 },
  City: { slot: 2, shape: "square", size: 8 },
  AI: { slot: 3, shape: "diamond", size: 7 },
};

/**
 * The home page's edge tones, for GraphView's `edgeTone`: KNOWS in `--gu-edge-strong` (4.5:1 on the stage), the other
 * types in the input grey (3:1).
 */
export function sampleEdgeTone(type: string): EdgeTone {
  return type === "KNOWS" ? "edge-strong" : "input";
}

/** A ready-made query of the home page. */
export interface SampleQuery {
  id: string;
  label: string;
  query: string;
}

/**
 * The home page's ready-made queries. Besides their display columns, each returns the keys of what it matched:
 * `_keys` (node keys to light up, a list or one key; any further `_keys…` column counts too) and, for paths,
 * `_path` (node keys in order; consecutive pairs light the edge between them). ResultsTable's `hideUnderscored`
 * leaves those columns out.
 */
export const sampleQueries: readonly SampleQuery[] = [
  {
    id: "knows",
    label: "Who Richard knows",
    query: `MATCH (a:Person {key: 'richard'})-[:KNOWS]-(f:Person)
RETURN f.name AS name, [a.key, f.key] AS _keys, [a.key, f.key] AS _path`,
  },
  {
    id: "fof",
    label: "Friends of friends",
    query: `MATCH (a:Person {key: 'richard'})-[:KNOWS]-(f:Person)-[:KNOWS]-(fof:Person)
WHERE fof <> a AND NOT EXISTS { MATCH (a)-[:KNOWS]-(fof) }
RETURN fof.name AS name, [a.key, f.key, fof.key] AS _keys, [a.key, f.key, fof.key] AS _path`,
  },
  {
    id: "works",
    label: "Who works at Pied Piper",
    query: `MATCH (p:Person)-[:WORKS_AT]->(c:Company {name: 'Pied Piper'})
RETURN p.name AS name, c.name AS company, [p.key, c.key] AS _keys, [p.key, c.key] AS _path`,
  },
  {
    id: "path",
    label: "Shortest path",
    query: `MATCH p = ANY SHORTEST (a:Person {key: 'jian-yang'})-[:KNOWS]-+(b:Person {key: 'laurie'})
RETURN [n IN nodes(p) | n.name] AS path, [n IN nodes(p) | n.key] AS _keys, [n IN nodes(p) | n.key] AS _path`,
  },
  {
    id: "count",
    label: "People per city",
    query: `MATCH (p:Person)-[:LIVES_IN]->(c:City)
RETURN c.name AS city, count(p) AS people, collect(p.key) AS _keys, c.key AS _keys_city
ORDER BY people DESC`,
  },
];

/**
 * What a sample query matched, for GraphView's `match` over `sampleResult()`: the keys in every `_keys…` column (a
 * key or a list of keys) and in `_path`, and the edge between each pair of keys next to each other in `_path`, in
 * both directions (as `source>target`), as the home page lights them.
 */
export function sampleMatch(columns: readonly string[], rows: readonly (readonly unknown[])[]): GraphMatch {
  const nodes = new Set<string>();
  const edges = new Set<string>();
  const keysOf = (value: unknown): string[] =>
    typeof value === "string" ? [value] : Array.isArray(value) ? value.filter((k): k is string => typeof k === "string") : [];
  for (const row of rows) {
    columns.forEach((column, i) => {
      if (column.startsWith("_keys")) keysOf(row[i]).forEach((k) => nodes.add(k));
      if (column !== "_path") return;
      const path = keysOf(row[i]);
      path.forEach((k, j) => {
        nodes.add(k);
        if (j === 0) return;
        edges.add(`${path[j - 1]}>${k}`);
        edges.add(`${k}>${path[j - 1]}`);
      });
    });
  }
  return { nodes: [...nodes], edges: [...edges] };
}

/**
 * The whole sample as a result for GraphView, before any engine runs: node ids are the keys, each at its sample
 * position (for `layout="given"` with `samplePositions.viewBox`), and edge ids are `source>target`.
 */
export function sampleResult(): QueryResult {
  return {
    columns: [],
    rows: [],
    nodes: sampleGraph.nodes.map((n) => ({
      id: n.key,
      labels: [n.label],
      properties: { key: n.key, name: n.name },
      position: { ...SAMPLE_POSITIONS[n.key] },
    })),
    edges: sampleGraph.edges.map((e) => ({ id: `${e.source}>${e.target}`, type: e.type, source: e.source, target: e.target, properties: {} })),
  };
}
