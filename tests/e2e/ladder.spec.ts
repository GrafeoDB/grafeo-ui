import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cpus, platform, totalmem } from "node:os";
import { test, type Page } from "@playwright/test";
import { layoutQuality, type LayoutEdge, type PlacedNode } from "../../src/graph/layout-quality.js";
import type { EngineTiming } from "../../src/graph/layout.js";

// The ladder report (npm run e2e:ladder): every graph of the ladder kosmeo tests on (its
// docs/test-graphs.md), in both families, laid out by each kosmeo preset under LADDER_ENGINE_CAP_MS (default 3,000),
// against 0.3.4's layout as grafeo-ui 0.3.4 ran it, frozen in ladder-034-reference.json (5 runs per row on one desktop:
// median, min and max). Each is measured where it stops, as a user would see it: the time until its positions are in
// hand (result() included), whether the engine finished inside its cap, then crossings, node overlaps and edges through
// a node as drawn on the stage, and stress. Report only: no budgets. The table lands in test-results/ladder-report.md.
// LADDER_PRESETS=classic,multilevel,stress picks the presets (default classic); LADDER_SIZES=1000/4000,30/60
// replaces the ladder with those sizes (a size the reference lacks gets no verdict). LADDER_PROJECT=0|1 and LADDER_PUSHCAP=N set kosmeo's push apart after a run
// (default: kosmeo's own); a kosmeo build without the option falls back, and the row says so.
// LADDER_EXPORT=test-results/ladder-export writes each row's drawn positions there for kosmeo's scorer, one file per
// row ({preset}-{family}-{nodes}-{edges}.txt), one `x y r` line per node in the generators' node order: the
// centre and drawn radius in stage px after the view's fit, as on screen.
// LADDER_BUDGET=auto|N sets kosmeo's work budget (units); the report then shows each run's units and whether the budget cut it.
// LADDER_SCORE=0 skips the scoring, for a run that only times the layouts (their timing breakdown below the table).
// Scoring is all-pairs: a 9,001 node graph takes over a minute per layout, so the full report takes a while.

// kosmeo's cap: it stops stepping here and then calls result(), so its time can pass the cap by result()'s cost
const ENGINE_CAP_MS = Number(process.env.LADDER_ENGINE_CAP_MS ?? 3000);
const LADDER = process.env.LADDER_SIZES
  ? process.env.LADDER_SIZES.split(",").map((size) => size.split("/").map(Number))
  : [
      [1000, 4000],
      [3000, 12000],
      [5000, 20000],
      [9001, 36004],
      [1000, 25000],
      [20000, 80000],
    ];
const FAMILIES = ["clustered", "gnm"] as const;
const LAYOUTS = (process.env.LADDER_PRESETS || "classic").split(",").filter(Boolean);
// kosmeo's push apart after a run, passed to the demo when set
const PUSH = `${process.env.LADDER_BUDGET ? `&budget=${process.env.LADDER_BUDGET}` : ""}${process.env.LADDER_PROJECT ? `&project=${process.env.LADDER_PROJECT}` : ""}${process.env.LADDER_PUSHCAP ? `&pushcap=${process.env.LADDER_PUSHCAP}` : ""}`;
// A difference smaller than this share of the reference's median is noise: on par
const NOISE = { ms: 0.1, crossings: 0.05, overlaps: 0.05, hits: 0.05, stress: 0.05 };

/** 0.3.4's layout's frozen numbers for one graph: each measure's median, min and max over its runs. */
type Spread = { median: number; min: number; max: number };
type Reference = { family: string; size: string } & Record<keyof typeof NOISE | "aspect", Spread>;
const REFERENCE: { header: Record<string, unknown>; rows: Reference[] } = JSON.parse(
  readFileSync(new URL("./ladder-034-reference.json", import.meta.url), "utf8"),
);
// From here up, the earlier engine's spread comes from its 3 s cap (how many iterations it got), not from a better layout
const CAP_BOUND_NODES = 5000;

/** kosmeo's `chosen.budget`: the units spent and planned, whether it was "auto", and whether the budget ended the run. */
type Budget = { units: number; planned: number; auto: boolean; cut: boolean };

interface Row {
  family: string;
  size: string;
  layout: string;
  ms: number;
  finished: string;
  crossings: number;
  overlaps: number;
  hits: number;
  stress: number;
  aspect: number;
  /** Where a kosmeo run's time went. */
  timing: EngineTiming | null;
  budget: Budget | null;
}
const SCORE = process.env.LADDER_SCORE !== "0";

const rows: Row[] = [];
// The machine and browser, for the report's header: the caps are calibrated on one desktop
let machine = "";

test.beforeAll(({ browser }) => {
  machine = `${cpus()[0]?.model.trim() ?? "unknown CPU"}, ${cpus().length} threads, ${Math.round(totalmem() / 2 ** 30)} GB, ${platform()}; ${browser.browserType().name()} ${browser.version()}`;
});

declare global {
  interface Window {
    /** Set when the engine's worker reported it could not run: the view fell back to classic, then a circle. */
    __ladder?: { fellBack: string | null; updates: number; done: boolean; converged: boolean; budget: Budget | null; doneAt: number | null };
  }
}

test.describe.configure({ mode: "serial" });

/** Waits for the layout to start and to be done, timed in the page from the first frame that shows it running. */
function timeLayout(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let begun: number | null = null;
        const tick = () => {
          const state = window.__gu?.layoutState?.();
          if (state && begun === null) begun = performance.now();
          if (state === "done") return resolve(performance.now() - begun!);
          requestAnimationFrame(tick);
        };
        tick();
      }),
  );
}

/** The graph as drawn (stage pixels, drawn radius) for the readability counts, and in layout units for stress. */
function placed(page: Page): Promise<{ drawn: PlacedNode[]; at: Record<string, [number, number]>; edges: LayoutEdge[] }> {
  return page.evaluate(() => {
    const { graph, sigma } = window.__gu as Required<NonNullable<Window["__gu"]>>;
    const at: Record<string, [number, number]> = {};
    const drawn = graph.mapNodes((id, attrs) => {
      at[id] = [attrs.x as number, attrs.y as number];
      const data = sigma.getNodeDisplayData(id)!;
      const p = sigma.framedGraphToViewport(data);
      return { id, x: p.x, y: p.y, r: sigma.scaleSize(data.size) };
    });
    const edges = graph.mapEdges((_id: string, _attrs: unknown, source: string, target: string) => ({ source, target }));
    return { drawn, at, edges };
  });
}

/**
 * Stress against graph distance, from 32 pivots, at the scale that fits best: 0 when every distance is in proportion
 * to the hops between the nodes. With w = 1/g², the best scale s = A/B, and the stress left is 1 - A²/(B·C).
 */
/** The outline: the spread along the minor principal axis over the major one, from the positions' covariance; 1 is round. */
function aspect(at: Record<string, [number, number]>): number {
  const points = Object.values(at);
  const mx = points.reduce((t, [x]) => t + x, 0) / points.length;
  const my = points.reduce((t, [, y]) => t + y, 0) / points.length;
  let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of points) {
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
    xy += (x - mx) * (y - my);
  }
  // The eigenvalues of [[xx, xy], [xy, yy]]: the variances along the two principal axes
  const mean = (xx + yy) / 2;
  const gap = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
  return mean + gap > 0 ? Math.sqrt(Math.max(0, mean - gap) / (mean + gap)) : 1;
}

function stress(at: Record<string, [number, number]>, edges: LayoutEdge[]): number {
  const ids = Object.keys(at);
  const index = new Map(ids.map((id, i) => [id, i]));
  const near: number[][] = ids.map(() => []);
  for (const { source, target } of edges) {
    const s = index.get(source)!, t = index.get(target)!;
    if (s === t) continue;
    near[s].push(t);
    near[t].push(s);
  }
  let a = 0, b = 0, c = 0;
  const pivots = Math.min(32, ids.length);
  for (let k = 0; k < pivots; k++) {
    const p = Math.floor((k * ids.length) / pivots);
    const hops = new Int32Array(ids.length).fill(-1);
    hops[p] = 0;
    const queue = [p];
    for (let q = 0; q < queue.length; q++) {
      for (const v of near[queue[q]]) {
        if (hops[v] >= 0) continue;
        hops[v] = hops[queue[q]] + 1;
        queue.push(v);
      }
    }
    const [px, py] = at[ids[p]];
    for (let j = 0; j < ids.length; j++) {
      if (hops[j] <= 0) continue;
      const d = Math.hypot(at[ids[j]][0] - px, at[ids[j]][1] - py);
      a += d / hops[j];
      b += (d * d) / (hops[j] * hops[j]);
      c += 1;
    }
  }
  return b > 0 && c > 0 ? 1 - (a * a) / (b * c) : 0;
}

for (const family of FAMILIES) {
  for (const [nodes, edges] of LADDER) {
    test(`ladder: ${family} ${nodes} / ${edges}`, async ({ page }) => {
      test.setTimeout(LAYOUTS.length * 900_000);
      // Once per test: a script added per layout would stack, wrapping Worker again on every page and counting each
      // update once per wrapper. A preset the engine refuses falls back to classic, then a circle: its worker's error is caught here, so the row says so
      await page.addInitScript(() => {
        window.__ladder = { fellBack: null, updates: 0, done: false, converged: false, budget: null, doneAt: null };
        // When the view first says done, from the page's start: a kosmeo row is timed from its call to here
        const poll = () => {
          if (window.__gu?.layoutState?.() === "done") window.__ladder!.doneAt = performance.now();
          else requestAnimationFrame(poll);
        };
        requestAnimationFrame(poll);
        const Base = window.Worker;
        window.Worker = class extends Base {
          constructor(...args: ConstructorParameters<typeof Worker>) {
            super(...args);
            this.addEventListener("message", (e: MessageEvent) => {
              const ladder = window.__ladder!;
              if (!e.data || typeof e.data !== "object") return;
              if ("error" in e.data) ladder.fellBack = String(e.data.error);
              // The engine worker's updates
              if (!("done" in e.data)) return;
              ladder.updates++;
              if (e.data.done === true) {
                ladder.done = true;
                ladder.budget = e.data.chosen?.budget ?? null;
              }
              if (e.data.converged === true) ladder.converged = true;
            });
            // A worker that fails to load (its module refused or missing) reports here, not through a message
            this.addEventListener("error", () => void (window.__ladder!.fellBack ??= "the worker failed to load"));
          }
        };
      });
      for (const layout of LAYOUTS) {
        await page.goto(`/?part=graph&theme=dark&nodes=${nodes}&edges=${edges}&layout=${layout}${family === "gnm" ? "&gen=gnm" : ""}${PUSH}&cap=${ENGINE_CAP_MS}`);
        const ms = await timeLayout(page);
        await page.evaluate(() => window.__gu!.settled!());
        const { fellBack, updates, done, converged, budget, doneAt } = await page.evaluate(() => window.__ladder!);
        // How an engine run ended: inside the cap; at the cap with its projected result; cut off after the cap's grace
        // with only progress positions (not projected); or with no positions at all (the start is what was measured)
        const ended = fellBack
          ? `fell back: ${fellBack}`
          : !done
            ? updates > 0 ? "no: cut off, progress only" : "no: no positions in time"
            : converged ? "yes" : "no: result at cap";
        const { drawn, at, edges: links } = await placed(page);
        if (process.env.LADDER_EXPORT) {
          mkdirSync(process.env.LADDER_EXPORT, { recursive: true });
          const file = `${layout}-${family}-${nodes}-${edges}.txt`;
          writeFileSync(join(process.env.LADDER_EXPORT, file), drawn.map((n) => `${n.x} ${n.y} ${n.r}\n`).join(""));
        }
        const timing = await page.evaluate(() => window.__gu?.engineTiming?.() ?? null);
        const quality = SCORE ? layoutQuality(drawn, links) : { crossings: NaN, nodeOverlaps: NaN, nodeHits: NaN };
        rows.push({
          family,
          size: `${nodes.toLocaleString("en")} / ${edges.toLocaleString("en")}`,
          layout,
          // kosmeo from its call, which can come before the view's first layout state (the renderer waits for an early run)
          ms: Math.round(timing && doneAt !== null ? doneAt - timing.calledAt : ms),
          finished: ended,
          crossings: quality.crossings,
          overlaps: quality.nodeOverlaps,
          hits: quality.nodeHits,
          stress: stress(at, links),
          aspect: aspect(at),
          timing,
          budget,
        });
      }
    });
  }
}

/** A value with its verdict against the reference's median on the same graph: lower is better, within the noise is on par. */
function judged(value: number, reference: number, noise: number, text: string): string {
  const change = (value - reference) / Math.max(Math.abs(reference), 1e-9);
  return `${text} (${Math.abs(change) <= noise ? "on par" : change < 0 ? "better" : "worse"})`;
}

/** The reference's median with its spread, as its row shows it. */
const spread = ({ median, min, max }: Spread, digits = 0) => `${median.toFixed(digits)} (${min.toFixed(digits)} to ${max.toFixed(digits)})`;

test.afterAll(() => {
  if (rows.length === 0) return;
  const h = REFERENCE.header;
  const lines = [
    "# Ladder report",
    "",
    `kosmeo presets (${ENGINE_CAP_MS} ms cap, then result()), desktop stage, against 0.3.4's layout as grafeo-ui 0.3.4 ran it (${h.engine}, ${h.capMs} ms cap), frozen on ${h.date}: median (min to max) of 5 runs on ${h.machine} Time: kosmeo from the layout call to done; 0.3.4's layout from the view's first layout state to done. Lower is better (aspect: minor over major principal axis, 1 is round, no verdict); a verdict compares with 0.3.4's median on the same graph (on par: within ${NOISE.crossings * 100} %, time within ${NOISE.ms * 100} %). 0.3.4 cap-bound: from ${CAP_BOUND_NODES.toLocaleString("en")} nodes, 0.3.4's spread is its cap's doing.${PUSH ? ` Settings: ${PUSH.slice(1).replaceAll("&", ", ")}.` : ""}`,
    "",
    `Machine: ${machine}.`,
    "",
    "| Family | Nodes / edges | Layout | Finished | Time ms | Crossings | Overlaps | Node hits | Stress | Aspect |",
    "| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];
  const shown = new Set<Reference>();
  for (const row of rows) {
    const ref = REFERENCE.rows.find((r) => r.family === row.family && r.size === row.size);
    if (ref && !shown.has(ref)) {
      shown.add(ref);
      const bound = Number(ref.size.split(" / ")[0].replaceAll(",", "")) >= CAP_BOUND_NODES ? ", 0.3.4 cap-bound" : "";
      lines.push(
        `| ${ref.family} | ${ref.size} | 0.3.4 (reference) | runs to cap${bound} | ${spread(ref.ms)} | ${spread(ref.crossings)} | ${spread(ref.overlaps)} | ${spread(ref.hits)} | ${spread(ref.stress, 3)} | ${spread(ref.aspect, 2)} |`,
      );
    }
    // A score LADDER_SCORE=0 skipped is NaN: no verdict
    const cell = (key: keyof typeof NOISE, text: string) => (!Number.isFinite(row[key]) ? "skipped" : ref ? judged(row[key], ref[key].median, NOISE[key], text) : text);
    lines.push(
      `| ${row.family} | ${row.size} | ${row.layout} | ${row.finished} | ${cell("ms", String(row.ms))} | ${cell("crossings", String(row.crossings))} | ${cell("overlaps", String(row.overlaps))} | ${cell("hits", String(row.hits))} | ${cell("stress", row.stress.toFixed(3))} | ${row.aspect.toFixed(2)} |`,
    );
  }
  const timed = rows.filter((r) => r.timing);
  if (timed.length > 0) {
    lines.push(
      "",
      "Where each kosmeo run's time went, in ms, and which build ran it (backend: wasm, or js where the page refused WebAssembly). Main thread: prepare (typed arrays from the graph), apply (final positions to the graph; progress positions summed apart), view (the rest of the measured time: the view around the run). Worker: start (from the post to the worker taking it), init (waiting for WASM), setup, steps, progress (posting progress positions), result. Output: the final positions' trip back.",
      "",
      "| Family | Nodes / edges | Layout | Backend | Time ms | units M | planned M | cut | prepare | start | init | setup | steps | progress | result | output | apply | apply progress | view |",
      "| --- | --- | --- | --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    );
    const r = (n: number) => String(Math.round(n));
    const m = (n: number | undefined) => (n === undefined ? "" : (n / 1e6).toFixed(1));
    for (const { family, size, layout, ms, timing: t, budget: b } of timed) {
      lines.push(`| ${family} | ${size} | ${layout} | ${t!.backend} | ${ms} | ${m(b?.units)} | ${m(b?.planned)} | ${b ? (b.cut ? "yes" : "no") : ""} | ${r(t!.prepare)} | ${r(t!.start)} | ${r(t!.init)} | ${r(t!.setup)} | ${r(t!.steps)} | ${r(t!.progress)} | ${r(t!.result)} | ${r(t!.output)} | ${r(t!.apply)} | ${r(t!.applyProgress)} | ${r(Math.max(0, ms - t!.total))} |`);
    }
  }
  const table = `${lines.join("\n")}\n`;
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/ladder-report.md", table);
  console.log(table);
});
