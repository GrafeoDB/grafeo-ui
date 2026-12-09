// Computes the sample graph's positions once, as a build step, so the graph shows before any engine loads. kosmeo's
// classic preset lays it out (seeded) at the view box's aspect, fitted without stretching, then an anneal against
// measureLayout nudges it, keeping the frame filled and the phone's drawing clear: the same graph and kosmeo always
// give the same positions.
//   node scripts/sample-layout.ts      writes src/sample/positions.ts
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import initKosmeo, { Layout, Options } from "kosmeo";
import { sampleGraph, type SampleGraph } from "../src/sample/graph.ts";
import { SAMPLE_VIEW } from "../src/sample/view.ts";

type Point = { x: number; y: number };

/** The home page's radius per label (sampleStyles), and a caption's box as measureLayout reckons it. */
const RADIUS = { Person: 6, Company: 8, City: 8, AI: 7 } as const;
const EDGE_LENGTH = 60;
/** The kosmeo seed that met the sample test's bounds, the phone's included, with the fewest captions hidden of those tried. */
const SEED = 3;

export async function computeLayout(graph: SampleGraph, seed = SEED): Promise<Record<string, Point>> {
  if (graph.nodes.length === 0) return {};
  await initKosmeo();
  const index = new Map(graph.nodes.map((n, i) => [n.key, i]));
  const options = new Options();
  options.preset = "classic";
  options.seed = seed;
  options.edgeLength = EDGE_LENGTH;
  options.size = Float32Array.from(graph.nodes, (n) => RADIUS[n.label]);
  options.captions = Float32Array.from(graph.nodes.flatMap((n) => [12 + n.name.length * 6, 12]));
  const { width, height, pad, padRight } = SAMPLE_VIEW;
  const [innerW, innerH] = [width - pad - padRight, height - 2 * pad];
  // Laid out for the frame the nodes fill, so the drawing has its aspect and the fit below needs no stretch
  options.frameWidth = innerW;
  options.frameHeight = innerH;
  const run =new Layout(graph.nodes.length, Uint32Array.from(graph.edges.flatMap((e) => [index.get(e.source)!, index.get(e.target)!])), options);
  options.free();
  while (!run.step(1_000_000));
  const result = run.result();
  const placed = result.positions;
  const p: Record<string, Point> = Object.fromEntries(graph.nodes.map((n, i) => [n.key, { x: placed[i * 2], y: placed[i * 2 + 1] }]));
  result.free();
  run.free();
  const xs = graph.nodes.map((n) => p[n.key].x);
  const ys = graph.nodes.map((n) => p[n.key].y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // One scale for both axes, centred on the shorter: the anneal's fill term then grows it to the frame. An axis with
  // no extent (one node, or all in a row) is centred, not divided by zero
  const scale = Math.min(innerW / (maxX - minX || 1), innerH / (maxY - minY || 1));
  const [left, top] = [pad + (innerW - (maxX - minX) * scale) / 2, pad + (innerH - (maxY - minY) * scale) / 2];
  const out: Record<string, Point> = {};
  for (const n of graph.nodes) {
    out[n.key] = {
      x: Math.round((left + (p[n.key].x - minX) * scale) * 10) / 10,
      y: Math.round((top + (p[n.key].y - minY) * scale) * 10) / 10,
    };
  }
  return untangle(graph, out);
}

/**
 * How the places are scored: the lower the better. Each term is something the sample's drawing avoids. `fill` is per
 * unit the drawing falls short of the frame on each axis; `phoneClash` is per caption measurePhone finds on top of
 * another or past the edge (a higher price cost more crossings and hid more captions on the phone); `phone` weighs its
 * hidden stretches against the desktop drawing's.
 */
const WEIGHTS = { crossings: 3, clashes: 10, hidden: 5, close: 10, overlap: 8, length: 1 / 40, fill: 0.5, phone: 0.3, phoneClash: 3 };

/** A 390 px phone draws the view box at about 0.6 of its desktop size, while captions keep theirs. */
export const PHONE_SCALE = 0.6;

/**
 * The phone's drawing, measured as measureLayout measures the desktop's: the places scaled by PHONE_SCALE against
 * captions of the same size, and the captions whose right end runs past the view box there. Exported for the tests.
 */
export function measurePhone(graph: SampleGraph, at: Record<string, Point>) {
  const scaled = Object.fromEntries(Object.entries(at).map(([k, p]) => [k, { x: p.x * PHONE_SCALE, y: p.y * PHONE_SCALE }]));
  const { clashes, hidden } = measureLayout(graph, scaled);
  const past = graph.nodes.filter((n) => scaled[n.key].x + 12 + n.name.length * 6 > SAMPLE_VIEW.width * PHONE_SCALE).length;
  return { clashes, hidden, past };
}

/**
 * Measures a layout: relationships crossing; captions on top of each other or of a node; a relationship running behind
 * another node or its caption, whose backing hides that stretch; nodes closer than 30 units; two relationships from one
 * node almost on top of each other (under about 11 degrees apart); and the relationships' total length. A caption is
 * about 6 units a character to its node's right, as the graph draws it. Exported for the tests.
 */
export function measureLayout(graph: SampleGraph, at: Record<string, Point>) {
  const edges = graph.edges.map((e) => [e.source, e.target] as const);
  const names = Object.fromEntries(graph.nodes.map((n) => [n.key, n.name]));
  const keys = graph.nodes.map((n) => n.key);
  const ccw = (a: Point, b: Point, c: Point) => (c.y - a.y) * (b.x - a.x) > (b.y - a.y) * (c.x - a.x);
  const caption = (k: string) => ({ x0: at[k].x + 9, x1: at[k].x + 12 + names[k].length * 6, y0: at[k].y - 6, y1: at[k].y + 6 });
  const through = (p: Point, q: Point, r: { x0: number; x1: number; y0: number; y1: number }) => {
    for (let t = 0; t <= 1; t += 0.04) {
      const x = p.x + (q.x - p.x) * t;
      const y = p.y + (q.y - p.y) * t;
      if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) return true;
    }
    return false;
  };
  let crossings = 0;
  let clashes = 0;
  let hidden = 0;
  let close = 0;
  let overlap = 0;
  let length = 0;
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const [a, b] = edges[i];
      const [c, d] = edges[j];
      const shared = [a, b].filter((x) => x === c || x === d);
      if (shared.length === 1) {
        const o = shared[0];
        const u = a === o ? b : a;
        const v = c === o ? d : c;
        const turn = Math.abs(Math.atan2(at[u].y - at[o].y, at[u].x - at[o].x) - Math.atan2(at[v].y - at[o].y, at[v].x - at[o].x));
        if (Math.min(turn, 2 * Math.PI - turn) < 0.2) overlap++;
        continue;
      }
      if (shared.length > 0) continue;
      if (ccw(at[a], at[c], at[d]) !== ccw(at[b], at[c], at[d]) && ccw(at[a], at[b], at[c]) !== ccw(at[a], at[b], at[d])) crossings++;
    }
  }
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const p = at[keys[i]];
      const q = at[keys[j]];
      if (Math.hypot(p.x - q.x, p.y - q.y) < 30) close++;
      const a = { x0: p.x - 8, x1: caption(keys[i]).x1, y0: p.y - 8, y1: p.y + 8 };
      const b = { x0: q.x - 8, x1: caption(keys[j]).x1, y0: q.y - 8, y1: q.y + 8 };
      if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) clashes++;
    }
  }
  for (const [a, b] of edges) {
    length += Math.hypot(at[a].x - at[b].x, at[a].y - at[b].y);
    for (const k of keys) {
      if (k === a || k === b) continue;
      const node = { x0: at[k].x - 7, x1: at[k].x + 7, y0: at[k].y - 7, y1: at[k].y + 7 };
      if (through(at[a], at[b], caption(k)) || through(at[a], at[b], node)) hidden++;
    }
  }
  return { crossings, clashes, hidden, close, overlap, length };
}

/**
 * Anneals the force simulation's places against measureLayout's score: one node moves at a time, by less as it cools,
 * and the best places seen are kept. Seeded, so the same graph always gives the same places.
 */
function untangle(graph: SampleGraph, start: Record<string, Point>): Record<string, Point> {
  const { width, height, pad, padRight } = SAMPLE_VIEW;
  const keys = graph.nodes.map((n) => n.key);
  const score = (at: Record<string, Point>) => {
    const m = measureLayout(graph, at);
    const phone = measurePhone(graph, at);
    const xs = keys.map((k) => at[k].x);
    const ys = keys.map((k) => at[k].y);
    const short = (width - pad - padRight - (Math.max(...xs) - Math.min(...xs))) + (height - 2 * pad - (Math.max(...ys) - Math.min(...ys)));
    return WEIGHTS.crossings * m.crossings + WEIGHTS.clashes * m.clashes + WEIGHTS.hidden * m.hidden
      + WEIGHTS.close * m.close + WEIGHTS.overlap * m.overlap + WEIGHTS.length * m.length + WEIGHTS.fill * short
      + WEIGHTS.phoneClash * (phone.clashes + phone.past) + WEIGHTS.phone * WEIGHTS.hidden * phone.hidden;
  };
  let seed = 7;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const steps = 30000;
  const at = structuredClone(start);
  let current = score(at);
  let best = current;
  let bestAt = structuredClone(at);
  for (let step = 0; step < steps; step++) {
    const heat = 6 * Math.pow(0.002, step / steps);
    const reach = 10 + 100 * (1 - step / steps);
    const k = keys[Math.floor(rnd() * keys.length)];
    const from = at[k];
    at[k] = {
      x: Math.round(Math.min(width - padRight, Math.max(pad, from.x + (rnd() * 2 - 1) * reach)) * 10) / 10,
      y: Math.round(Math.min(height - pad, Math.max(pad, from.y + (rnd() * 2 - 1) * reach)) * 10) / 10,
    };
    const next = score(at);
    if (next <= current || rnd() < Math.exp((current - next) / heat)) {
      current = next;
      if (current < best) {
        best = current;
        bestAt = structuredClone(at);
      }
    } else {
      at[k] = from;
    }
  }
  return bestAt;
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
/** The first line of src/sample/positions.ts, which carries its hash. */
export const HASH_LINE = /^\/\/ Inputs hash: ([0-9a-f]{64})\n/;

/**
 * The hash of everything the positions follow from (this generator, the graph and the view) and of the positions as
 * written (`body`, the file without its hash line). The unit test checks it, so a change to any input, or an edit to
 * the positions by hand, fails it without running the 90 s generator.
 */
export function inputsHash(body: string): string {
  const read = (file: string) => readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
  const hash = createHash("sha256");
  for (const file of ["scripts/sample-layout.ts", "src/sample/graph.ts", "src/sample/view.ts"]) hash.update(read(file)).update("\0");
  return hash.update(body.replace(/\r\n/g, "\n")).digest("hex");
}

async function main(): Promise<void> {
  const rows = Object.entries(await computeLayout(sampleGraph)).map(([k, at]) => `  ${JSON.stringify(k)}: { x: ${at.x}, y: ${at.y} },`);
  const body = `// Generated by scripts/sample-layout.ts from src/sample/graph.ts; do not edit.
// Each sample node's place in the sample's view box (SAMPLE_VIEW), y growing down.
export const SAMPLE_POSITIONS: Record<string, { x: number; y: number }> = {
${rows.join("\n")}
};
`;
  writeFileSync(path.join(root, "src", "sample", "positions.ts"), `// Inputs hash: ${inputsHash(body)}\n${body}`);
  console.log("src/sample/positions.ts written");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
