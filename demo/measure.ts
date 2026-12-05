// What the demo's layout pages measure of a run, as drawn on the stage, and why kosmeo fell back, if it did.
import type { GraphViewApi } from "../src/index.js";
import { layoutQuality } from "../src/graph/layout-quality.js";
import type { HideCandidate } from "../src/graph/layers.js";

// Counting crossings and hits pairs every edge with every edge and node: past this many edges it would hold the page
export const SCORED_EDGES_MAX = 5000;

/**
 * What the last kosmeo run's worker said: why it fell back (its error, or a worker that failed to load),
 * the preset that drew it when kosmeo routed it to another, and the types it scored for `hide`. A page reads and
 * clears it after each run; one run at a time, so it is that run's.
 */
export const engineErrors: { last: string | null; drawn?: { as: string; reason: string }; candidates?: HideCandidate[]; chosen?: Chosen } = { last: null };

/** What kosmeo's automatic settings chose for a run (its `chosen`); each part only from the layouts it applies to. */
export interface Chosen {
  engine?: string;
  leafStacking?: { blockWidth: number } | null;
  hide?: { relayout: boolean | string; reason?: string } | null;
  circle?: { start: string } | null;
  tree?: { direction: string } | null;
}
if (typeof Worker === "function") {
  const Base = window.Worker;
  window.Worker = class extends Base {
    constructor(...args: ConstructorParameters<typeof Worker>) {
      super(...args);
      this.addEventListener("message", (e: MessageEvent) => {
        // A refused frame is no fallback: the view runs the same preset again without one
        const frameOnly = e.data?.detail?.option === "frame";
        if (e.data && typeof e.data === "object" && "error" in e.data && !frameOnly) engineErrors.last = e.data.code ? `${e.data.code}: ${e.data.error}` : String(e.data.error);
        if (e.data?.done) {
          engineErrors.drawn = e.data.drawn;
          engineErrors.chosen = e.data.chosen;
        }
        if (e.data?.layers) {
          engineErrors.candidates = e.data.layers.hideCandidates;
          // kosmeo's choice of what to hide, for the demo's console
          window.__gu = { ...window.__gu, hidden: e.data.layers.hidden };
        }
      });
      this.addEventListener("error", () => void (engineErrors.last ??= "the worker failed to load"));
    }
  };
}

export interface Numbers {
  ms: number;
  crossings?: number;
  /** With a lower layer: the crossings of what is drawn on top (the visible layer's edges and the derived ones). */
  visibleCrossings?: number;
  overlaps?: number;
  hits?: number;
  /** The median edge length as drawn, in px. */
  edgePx: number;
  /** The drawing's width and height on the stage, node circles included, in px. */
  width: number;
  height: number;
}

/** Times the layout from now to done, then scores the graph as drawn once the camera settles; null if the view goes. */
export async function measure(api: GraphViewApi, begun = performance.now()): Promise<Numbers | null> {
  let gone = false;
  const settled = api.settled().catch((error: unknown) => {
    if ((error as { name?: string })?.name !== "GraphViewGone") throw error;
    gone = true;
  });
  await new Promise<void>((done) => {
    const tick = () => (gone || api.layoutState() === "done" ? done() : requestAnimationFrame(tick));
    tick();
  });
  const ms = Math.round(performance.now() - begun);
  await settled;
  if (gone) return null;
  const { graph, sigma } = api;
  const at = new Map<string, { x: number; y: number }>();
  const nodes = graph.mapNodes((id) => {
    const data = sigma.getNodeDisplayData(id)!;
    const p = sigma.framedGraphToViewport(data);
    at.set(id, p);
    return { id, x: p.x, y: p.y, r: sigma.scaleSize(data.size) };
  });
  const width = Math.round(Math.max(...nodes.map((n) => n.x + n.r)) - Math.min(...nodes.map((n) => n.x - n.r)));
  const height = Math.round(Math.max(...nodes.map((n) => n.y + n.r)) - Math.min(...nodes.map((n) => n.y - n.r)));
  const edges = graph.mapEdges((_id, attrs, source, target) => ({ source, target, low: attrs.background === true }));
  const lengths = edges
    .filter((e) => e.source !== e.target)
    .map((e) => Math.hypot(at.get(e.source)!.x - at.get(e.target)!.x, at.get(e.source)!.y - at.get(e.target)!.y))
    .sort((a, b) => a - b);
  const edgePx = Math.round(lengths[Math.floor(lengths.length / 2)] ?? 0);
  if (edges.length > SCORED_EDGES_MAX) return { ms, edgePx, width, height };
  const quality = layoutQuality(nodes, edges);
  // The crossings on the upper layer: its edges, scored against every node, as one of them may end on a lowered one
  const top = edges.filter((e) => !e.low);
  const layered = top.length < edges.length || graph.someNode((_id, a) => a.background === true);
  const visibleCrossings = layered ? layoutQuality(nodes, top).crossings : undefined;
  return { ms, crossings: quality.crossings, visibleCrossings, overlaps: quality.nodeOverlaps, hits: quality.nodeHits, edgePx, width, height };
}
