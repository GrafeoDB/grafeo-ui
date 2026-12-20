import type { QueryResult, ResultNode } from "../result/types.js";

/** A selection's nodes and relationships by id, as the working set holds it. */
export interface SelectionIds {
  nodes: readonly string[];
  edges: readonly string[];
}

/** One numeric property over the selected nodes: how many have a number for it, their sum, least and greatest. */
export interface NumberStat {
  key: string;
  count: number;
  sum: number | bigint;
  min: number | bigint;
  max: number | bigint;
  /** The selected nodes whose value for it is not a number. */
  skipped: number;
}

export interface SelectionSummary {
  /** Nodes by label, most first; a node with two labels counts under both, one with none under `null` (Other). */
  labels: { label: string | null; count: number }[];
  /** Relationships by type: drawn between selected nodes, from them out of the selection and into them from it. */
  types: { type: string; within: number; out: number; into: number }[];
  numbers: NumberStat[];
}

export interface DrawnRules {
  /** A node the view hides (its category in `hiddenCategories`, or a type `hide` lowered). */
  hidden(node: ResultNode): boolean;
  /** A relationship type `hide` lowered. */
  lowered(type: string): boolean;
}

const isNumber = (v: unknown): v is number | bigint => typeof v === "number" || typeof v === "bigint";
const bump = <K>(map: Map<K, number>, key: K) => map.set(key, (map.get(key) ?? 0) + 1);

/** The numbers' sum: exact when there are bigints and every number is a whole one, else the nearest float. */
function total(numbers: number[], bigints: bigint[]): number | bigint {
  const big = bigints.reduce((a, b) => a + b, 0n);
  if (bigints.length === 0) return numbers.reduce((a, b) => a + b, 0);
  if (numbers.every(Number.isSafeInteger)) return numbers.reduce((a, b) => a + BigInt(b), big);
  return numbers.reduce((a, b) => a + b, Number(big));
}

/** Counts by label, relationships by type within, out of and into the selection, and each numeric property's statistics. */
export function summarize(result: QueryResult, selection: SelectionIds, rules: DrawnRules): SelectionSummary {
  const byId = new Map(result.nodes.map((n) => [n.id, n]));
  const selected = new Set(selection.nodes);
  const nodes = selection.nodes.flatMap((id) => byId.get(id) ?? []);
  const labels = new Map<string | null, number>();
  for (const n of nodes) {
    if (n.labels.length === 0) bump(labels, null);
    for (const label of new Set(n.labels)) bump(labels, label);
  }
  const types = new Map<string, { type: string; within: number; out: number; into: number }>();
  const row = (type: string) => types.get(type) ?? types.set(type, { type, within: 0, out: 0, into: 0 }).get(type)!;
  const within = new Set(selection.edges);
  const drawn = (id: string) => {
    const n = byId.get(id);
    return n !== undefined && !rules.hidden(n);
  };
  // Once per relationship: a backend repeats one in every row it appears in
  for (const e of new Map(result.edges.map((e) => [e.id, e])).values()) {
    if (within.has(e.id)) row(e.type).within += 1;
    else if (rules.lowered(e.type)) continue;
    else if (selected.has(e.source) && !selected.has(e.target) && drawn(e.target)) row(e.type).out += 1;
    else if (selected.has(e.target) && !selected.has(e.source) && drawn(e.source)) row(e.type).into += 1;
  }
  const values = new Map<string, { numbers: number[]; bigints: bigint[]; skipped: number; min?: number | bigint; max?: number | bigint }>();
  for (const n of nodes) {
    for (const [key, value] of Object.entries(n.properties)) {
      const stat = values.get(key) ?? values.set(key, { numbers: [], bigints: [], skipped: 0 }).get(key)!;
      if (!isNumber(value) || Number.isNaN(value)) {
        stat.skipped += 1;
        continue;
      }
      if (typeof value === "bigint") stat.bigints.push(value);
      else stat.numbers.push(value);
      // < and > compare a number and a bigint exactly
      if (stat.min === undefined || value < stat.min) stat.min = value;
      if (stat.max === undefined || value > stat.max) stat.max = value;
    }
  }
  const numbers = [...values].flatMap(([key, s]) =>
    s.min === undefined || s.max === undefined ? [] : [{ key, count: s.numbers.length + s.bigints.length, sum: total(s.numbers, s.bigints), min: s.min, max: s.max, skipped: s.skipped }],
  );
  return {
    labels: [...labels].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || (a.label === null ? 1 : b.label === null ? -1 : a.label.localeCompare(b.label))),
    types: [...types.values()].sort((a, b) => a.type.localeCompare(b.type)),
    numbers,
  };
}
