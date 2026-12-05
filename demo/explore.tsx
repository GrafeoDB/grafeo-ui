// ?part=explore: one graph on the whole stage, with a dataset, a layout and the 2.5D hide picked from a toolbar, and
// the run's numbers beside it. The URL keeps the choice, to share or bookmark a view:
//   &graph=sample, lab-grid, tree-100, folders-grafeo-ui-src, gnm-9001-36004 …   (demo/graphs.ts)
//   &layout=classic, tree, radial, focus …                                      (LAYOUTS below; a 3D name, cone, reads as tree)
//   &dimension=2d, 2.5d, 3d                                                       (2.5d with a hide, 3d with a 3D name, else 2d)
//   &hide=auto, node:City, edge:KNOWS                                             the type on the lower layer
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Button, Choice, Field, Fold, GraphStage, Menu, MenuButton, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, threeDName, twoDName, type Dimension,
  type GraphViewApi, type HideChoice, type Drawing, type LayoutEngineOptions,
} from "../src/index.js";
import { PRESET_NAMES } from "../src/graph3d/names.js";
import { lastEngineTiming } from "../src/graph/layout.js";
import { lastSwap } from "../src/graph/GraphView.js";
import type { HideCandidate } from "../src/graph/layers.js";
import { GRAPHS } from "./graphs.js";
import { engineErrors, measure, SCORED_EDGES_MAX, type Chosen, type Numbers } from "./measure.js";

/**
 * kosmeo's options the explorer sets, kept in the URL as &o.<name>=. A choice's first value ("auto", or "default" where
 * kosmeo has no auto) leaves the option unset; an empty number does too.
 */
const OPTIONS: ({ key: string; label: string } & ({ values: string[] } | { step: number; hint: string }))[] = [
  { key: "detail", label: "Detail", values: ["auto", "full"] },
  { key: "leafStacking", label: "Leaf stacking", values: ["auto", "true", "false"] },
  { key: "blockWidth", label: "Block width", step: 1, hint: "Leaves per stacked block (tree, radial)." },
  { key: "hideRelayout", label: "Hide relayout", values: ["auto", "true", "false"] },
  { key: "mostHiddenNodes", label: "Most hidden nodes", step: 0.05, hint: "Share of the nodes auto may hide (0.5)." },
  { key: "mostHiddenEdges", label: "Most hidden edges", step: 0.05, hint: "Share of the edges auto may hide (0.5)." },
  { key: "compactness", label: "Compactness", step: 0.05, hint: "The energy presets (0 to 1)." },
  { key: "treeDirection", label: "Tree direction", values: ["auto", "down", "right"] },
  { key: "circleStart", label: "Circle start", values: ["auto", "depth-first", "greedy"] },
];
const valueName = (v: string) => (v === "true" ? "on" : v === "false" ? "off" : v);

/** The options set, as kosmeo takes them: numbers as numbers, on and off as booleans. */
function layoutOptionsOf(opts: Record<string, string>): LayoutEngineOptions {
  const out: Record<string, unknown> = {};
  for (const o of OPTIONS) {
    const v = opts[o.key];
    if (v === undefined || v === "") continue;
    out[o.key] = "step" in o ? Number(v) : v === "true" ? true : v === "false" ? false : v;
  }
  return out as LayoutEngineOptions;
}

/** What auto chose, as options that pin it. */
function pinned(chosen: Chosen): Record<string, string> {
  const out: Record<string, string> = {};
  if (chosen.leafStacking) {
    out.leafStacking = chosen.leafStacking.blockWidth > 0 ? "true" : "false";
    if (chosen.leafStacking.blockWidth > 0) out.blockWidth = String(chosen.leafStacking.blockWidth);
  }
  if (chosen.hide) out.hideRelayout = String(chosen.hide.relayout === true || chosen.hide.relayout === "true");
  if (chosen.circle) out.circleStart = chosen.circle.start;
  if (chosen.tree) out.treeDirection = chosen.tree.direction;
  return out;
}

/** What auto chose, in a line. */
function chosenLine(chosen: Chosen): string {
  const parts: string[] = [];
  if (chosen.engine) parts.push(`engine ${chosen.engine}`);
  if (chosen.leafStacking) parts.push(chosen.leafStacking.blockWidth > 0 ? `leaf blocks of ${chosen.leafStacking.blockWidth}` : "no leaf blocks");
  // kosmeo's reason names the choice itself ("hide: kept still (an open view)")
  if (chosen.hide) parts.push(chosen.hide.reason || `hide: ${chosen.hide.relayout === true || chosen.hide.relayout === "true" ? "relaid out" : "kept still"}`);
  if (chosen.circle) parts.push(`circle start ${chosen.circle.start}`);
  if (chosen.tree) parts.push(`tree ${chosen.tree.direction}`);
  return parts.join("; ");
}

interface LayoutEntry {
  key: string;
  name: string;
  group: string;
  /** kosmeo's preset. */
  preset: string;
  /** Why it can't be picked here. */
  unavailable?: string;
}

const GROUPS: Record<string, string> = { tree: "hierarchies", radial: "hierarchies", balloon: "hierarchies", layered: "hierarchies", circle: "shapes", focus: "shapes", grouped: "shapes" };

/**
 * Every preset kosmeo has, in its groups. One kosmeo refuses (not built yet) can still
 * be picked: classic then lays the graph out (a circle if classic refuses too) and the numbers say why. In 3D each
 * shows its 3D name, and one kosmeo refuses in 3D is drawn with classic, which the numbers say.
 */
export const LAYOUTS: LayoutEntry[] = ["forces", "hierarchies", "shapes"].flatMap((group) =>
  PRESET_NAMES.filter((p) => (GROUPS[p.name] ?? "forces") === group).map(({ name }) => ({ key: name, name, group: `kosmeo, ${group}`, preset: name })),
);

/** A layout's name in the dimension: in 3D its 3D name with the 2D one, "cone (tree)". */
const nameIn = (l: LayoutEntry, dimension: Dimension) => (dimension === "3d" && threeDName(l.preset) !== l.preset ? `${threeDName(l.preset)} (${l.name})` : l.name);

/** The presets this kosmeo build refuses in 2D and in 3D, with its reason ("… isn't built yet"): each tried on a four-node path. */
async function refusedPresets(): Promise<Refused> {
  // The classes are bound once init() resolves: read them off the module after it
  const engine = await import("kosmeo");
  await engine.default();
  const refused: Refused = { two: new Map(), three: new Map() };
  for (const { name } of PRESET_NAMES) {
    for (const dims of [2, 3] as const) {
      const options = new engine.Options();
      try {
        options.preset = name;
        options.dimensions = dims;
        new engine.Layout(4, [0, 1, 1, 2, 2, 3], options).free();
      } catch (e) {
        refused[dims === 2 ? "two" : "three"].set(name, e instanceof Error ? e.message : String(e));
      } finally {
        options.free();
      }
    }
  }
  return refused;
}
type Refused = { two: Map<string, string>; three: Map<string, string> };

/** What the drawing chose for the density, in a line. */
function drawingText(d: Drawing): string {
  const parts = [`ink ${(d.coverage * 100).toFixed(d.coverage < 0.1 ? 1 : 0)}%`, `alpha ${d.edgeAlpha}`, `nodes ×${d.nodeScale}`, `tint ${d.edgeTint ? "on" : "off"}`];
  if (d.depthCue !== undefined) parts.push(`fog ${d.depthCue ? "on" : "off"}`);
  if (d.edgesOnMove === "hidden") parts.push("edges hide on move");
  if (d.stopped) parts.push(`layout stopped at ${Math.round(d.stopped.fraction * 100)}%`);
  return parts.join(" · ");
}

/** "off", "auto", or a type as `node:Name` or `edge:NAME`, as the URL keeps it. */
type Hide = string;

function hideChoice(hide: Hide): HideChoice | null {
  if (hide === "auto") return "auto";
  if (hide.startsWith("node:")) return { node: hide.slice(5) };
  if (hide.startsWith("edge:")) return { edge: hide.slice(5) };
  return null;
}

interface Run extends Numbers {
  /** The run it measured (mount and hide); another run's numbers aren't shown. */
  key: string;
  engine: string;
  backend: string | null;
  fellBack: string | null;
  /** kosmeo's lower layer as drawn: the hidden type, and its nodes and edges. */
  lower: { type: string; nodes: number; edges: number } | null;
  /** The preset that drew it when kosmeo routed the run to another, with why. */
  drawn: { as: string; reason: string } | null;
  /** Hide off on an open view: the layers came off, nothing was laid out. */
  kept: boolean;
  chosen: Chosen | null;
  /** How the renderer met kosmeo's early run: waited for it, or took the graph in at once. */
  swap: typeof lastSwap;
}

const groupsOf = <T extends { group: string }>(items: T[]) => [...new Set(items.map((i) => i.group))].map((g) => [g, items.filter((i) => i.group === g)] as const);

export function ExplorePart() {
  const [choice, setChoice] = useState(() => {
    const params = new URLSearchParams(location.search);
    const asked = params.get("layout") ?? "";
    const hide = params.get("hide") ?? "off";
    const dimension = params.get("dimension");
    return {
      graph: GRAPHS.find((g) => g.key === params.get("graph")) ?? GRAPHS[0],
      // A 3D name (cone) is its 2D layout's (tree)
      layout: LAYOUTS.find((l) => l.key === twoDName(asked) && !l.unavailable) ?? LAYOUTS[0],
      hide,
      // &view=3d and a 3D name in &layout= from before the dimension
      dimension: (dimension === "2d" || dimension === "2.5d" || dimension === "3d" ? dimension
        : params.get("view") === "3d" || twoDName(asked) !== asked ? "3d" : hide !== "off" ? "2.5d" : "2d") as Dimension,
      opts: Object.fromEntries([...params].filter(([k]) => k.startsWith("o.")).map(([k, v]) => [k.slice(2), v])),
    };
  });
  const { graph, layout, hide, opts, dimension } = choice;
  const three = dimension === "3d";
  const optsKey = JSON.stringify(opts);
  const layoutOptions = useMemo(() => layoutOptionsOf(JSON.parse(optsKey) as Record<string, string>), [optsKey]);
  const setOpt = (name: string, value: string) =>
    setChoice((c) => {
      const next = { ...c.opts };
      if (value === "" || value === "auto" || value === "default") delete next[name];
      else next[name] = value;
      return { ...c, opts: next };
    });
  const hiding = hideChoice(hide);
  const [probed, setRefused] = useState<Refused | null>(null);
  const refused = probed?.[three ? "three" : "two"];
  const [nonce, setNonce] = useState(0);
  const [last, setRun] = useState<Run | null>(null);
  // The 3D view's run: kosmeo's refusal, if it refused, and the ms from the mount to its first positions
  const [run3d, setRun3d] = useState<{ mount: string; refused: string | null; firstMs: number | null } | null>(null);
  // The types kosmeo scored for `hide: "auto"` on each graph, best first, from its last auto run there
  const [scored, setScored] = useState<Record<string, HideCandidate[]>>({});
  const result = useMemo(() => graph.make(), [graph]);
  // A new mount for each graph, layout and Lay out again, so each is laid out from the start. A change of hide keeps the
  // view: kosmeo's warm start places the hidden type again (a new api once it ran), and hide off only takes the layers off
  const mount = `${graph.key}|${layout.key}|${three ? "3d" : "2d"}|${optsKey}|${nonce}`;
  const key = `${mount}|${hide}`;
  const run = last?.key === key ? last : null;
  // The view's api, with the mount it belongs to: a new mount's view replaces it once ready
  const [ready, setReady] = useState<{ api: GraphViewApi; mount: string } | null>(null);
  const api = ready?.mount === mount ? ready.api : null;
  const measured = useRef<{ key: string; api: GraphViewApi } | null>(null);
  // When the latest api came
  const readyAt = useRef<{ api: GraphViewApi; at: number } | null>(null);
  // The engine's last run before this one: kosmeo starts before the view hands out its api, and may be done by then
  const runStart = useRef<typeof lastEngineTiming>(null);
  useLayoutEffect(() => {
    runStart.current = lastEngineTiming;
    window.__gu = { ...window.__gu, mountedAt: performance.now() };
    engineErrors.last = null;
    engineErrors.drawn = undefined;
    engineErrors.candidates = undefined;
  }, [key]);

  const measureRun = useEffectEvent((view: GraphViewApi) => {
    measured.current = { key, api: view };
    // Hide off lays nothing out: the engine that drew the graph is the run's before
    const before = hiding === null && last?.key.startsWith(`${mount}|`) ? last : null;
    const fresh = readyAt.current?.api === view && !before;
    const timing = fresh ? runStart.current : lastEngineTiming;
    const begun = fresh ? readyAt.current!.at : performance.now();
    void measure(view, begun).then((n) => {
      if (!n) return;
      window.__gu = { ...window.__gu, explored: { readyAt: begun, doneAt: begun + n.ms } };
      if (measured.current?.key !== key) return;
      const fellBack = before ? before.fellBack : engineErrors.last;
      const ran = layout.preset && !fellBack && lastEngineTiming !== timing ? lastEngineTiming : null;
      // A kosmeo run's time counts from its start, which comes before the view's api
      const g = view.graph;
      const nodes = g.filterNodes((_id, a) => a.background === true);
      const edges = g.filterEdges((_id, a) => a.background === true);
      // The hidden type: the lowered nodes' label, or for a hidden relationship type the lowered edges' type
      const type = nodes.length > 0 ? g.getNodeAttribute(nodes[0], "category") : edges.length > 0 ? g.getEdgeAttribute(edges[0], "relType") : null;
      const lower = nodes.length + edges.length > 0 ? { type: String(type ?? "no label"), nodes: nodes.length, edges: edges.length } : null;
      const candidates = ran ? engineErrors.candidates : undefined;
      if (candidates?.length) setScored((s) => ({ ...s, [graph.key]: candidates }));
      setRun({
        ...n,
        ms: ran ? Math.round(begun + n.ms - ran.calledAt) : n.ms,
        key,
        engine: before ? before.engine : ran ? `kosmeo ${layout.name}` : fellBack ? "the fallback (classic, then a circle)" : "no layout run",
        backend: before ? before.backend : (ran?.backend ?? null),
        fellBack,
        lower,
        drawn: before ? before.drawn : ran ? (engineErrors.drawn ?? null) : null,
        kept: before !== null,
        chosen: before ? before.chosen : ran ? (engineErrors.chosen ?? null) : null,
        swap: before ? before.swap : ran ? lastSwap : null,
      });
    });
  });
  // Each run measured once: a new view's api, or hide off on the same view. A new hidden type on a view kosmeo lays out
  // waits for the api its warm start hands out
  useEffect(() => {
    if (!api || measured.current?.key === key) return;
    if (measured.current?.api === api && hide !== "off" && layout.preset) return;
    measureRun(api);
  }, [api, key, hide, layout.preset]);

  useEffect(() => {
    let live = true;
    refusedPresets().then(
      (r) => live && setRefused(r),
      (e) => {
        const all = new Map(PRESET_NAMES.map((p) => [p.name, `kosmeo didn't load: ${e}`]));
        if (live) setRefused({ two: all, three: all });
      },
    );
    return () => void (live = false);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    params.set("part", "explore");
    params.set("graph", graph.key);
    params.set("layout", layout.key);
    params.set("dimension", dimension);
    params.delete("view");
    if (hide !== "off") params.set("hide", hide);
    else params.delete("hide");
    for (const k of [...params.keys()]) if (k.startsWith("o.")) params.delete(k);
    for (const [k, v] of Object.entries(opts)) params.set(`o.${k}`, v);
    history.replaceState(null, "", `?${params}`);
  }, [graph, layout, hide, opts, dimension]);

  const scoredGraph = result.edges.length <= SCORED_EDGES_MAX;
  const candidates = scored[graph.key];
  const scoreOf = (kind: "node" | "edge", type: string) => {
    const c = candidates?.find((c) => c.kind === kind && c.type === type);
    if (!c) return undefined;
    const nodes = c.hiddenNodes ? `, ${c.hiddenNodes.toLocaleString("en")} nodes` : "";
    return `score ${c.score.toFixed(2)}${nodes}${c.eligible === false ? "; not for auto: nothing would stay on top" : ""}`;
  };

  return (
    <div className="demo-explore">
      <div className="demo-explore-tools" role="toolbar" aria-label="Explore" data-probed={refused ? "" : undefined}>
        <Menu onAction={(key) => setChoice((c) => ({ ...c, graph: GRAPHS.find((g) => g.key === key) ?? c.graph, hide: c.hide.includes(":") ? "off" : c.hide }))}>
          <MenuButton>Graph: {graph.name}</MenuButton>
          <MenuPopup>
            {groupsOf(GRAPHS).map(([group, items]) => (
              <MenuGroup key={group}>
                <MenuGroupLabel>{group}</MenuGroupLabel>
                {items.map((g) => (
                  <MenuItem key={g.key} value={g.key} aria-current={g.key === graph.key ? "true" : undefined}>
                    {g.name}
                  </MenuItem>
                ))}
              </MenuGroup>
            ))}
          </MenuPopup>
        </Menu>
        <Menu onAction={(key) => setChoice((c) => ({ ...c, layout: LAYOUTS.find((l) => l.key === key) ?? c.layout }))}>
          <MenuButton>Layout: {nameIn(layout, dimension)}</MenuButton>
          <MenuPopup>
            {groupsOf(LAYOUTS).map(([group, items]) => (
              <MenuGroup key={group}>
                <MenuGroupLabel>{group}</MenuGroupLabel>
                {items.map((l) => (
                  <MenuItem
                    key={l.key}
                    value={l.key}
                    disabled={l.unavailable !== undefined}
                    description={l.unavailable ?? (refused?.has(l.preset) ? `${three ? "no 3D form yet: " : ""}${refused.get(l.preset)}` : undefined)}
                    aria-current={l.key === layout.key ? "true" : undefined}
                  >
                    {nameIn(l, dimension)}
                  </MenuItem>
                ))}
              </MenuGroup>
            ))}
          </MenuPopup>
        </Menu>
        <Button onClick={() => setNonce((n) => n + 1)}>Lay out again</Button>
      </div>
      <div className="demo-explore-stage">
        <GraphStage
          key={mount}
          result={result}
          dimension={dimension}
          // Each dimension starts from its own hide: auto in 2.5D, off elsewhere
          onDimensionChange={(d) => setChoice((c) => ({ ...c, dimension: d, hide: d === "2.5d" ? "auto" : "off" }))}
          layout={layout.preset}
          hide={hiding}
          onHideChange={(h) => setChoice((c) => ({ ...c, hide: h === null ? "off" : h === "auto" ? "auto" : h.node !== undefined ? `node:${h.node}` : `edge:${h.edge}` }))}
          hideHint={scoreOf}
          view3d={{
            onLayoutFallback: (f) => setRun3d((r) => ({ mount, firstMs: r?.mount === mount ? r.firstMs : null, refused: `no 3D form yet: ${f.error}` })),
            onReady: (view) => {
              const ms = Math.round(performance.now() - (window.__gu?.mountedAt ?? 0));
              setRun3d((r) => ({ mount, refused: r?.mount === mount ? r.refused : null, firstMs: ms }));
              window.__gu = { ...window.__gu, three: view, result };
            },
          }}
          view={{
            layoutOptions,
            onReady: (view) => {
              if (!view) return;
              readyAt.current = { api: view, at: performance.now() };
              setReady({ api: view, mount });
              // For the end-to-end tests: the graph and its positions; for timing runs, Sigma's last full refresh
              window.__gu = { ...window.__gu, graph: view.graph, sigma: view.sigma, settled: view.settled, drawing: view.drawing };
              const sigma = view.sigma as typeof view.sigma & { timed?: boolean };
              if (!sigma.timed) {
                sigma.timed = true;
                const refresh = sigma.refresh.bind(sigma);
                sigma.refresh = (...args: Parameters<typeof refresh>) => {
                  const t0 = performance.now();
                  const out = refresh(...args);
                  window.__gu = { ...window.__gu, refreshes: [...(window.__gu?.refreshes ?? []), [t0, performance.now() - t0]] };
                  return out;
                };
              }
            },
          }}
        />
      </div>
      <div className="demo-explore-side">
        {three ? (
          <dl className="demo-layouts-numbers demo-explore-numbers" data-state={run3d?.mount === mount ? "done" : "running"} data-fell-back={run3d?.mount === mount && run3d.refused ? "" : undefined}>
            <dt>Graph</dt>
            <dd>
              {result.nodes.length.toLocaleString("en")} nodes, {result.edges.length.toLocaleString("en")} edges
            </dd>
            <dt>Engine</dt>
            <dd>{run3d?.mount === mount && run3d.refused ? "the 3D view's force layout" : `kosmeo ${nameIn(layout, dimension)}, in 3D`}</dd>
            {run3d?.mount === mount && run3d.refused ? (
              <>
                <dt>Fell back</dt>
                <dd>{run3d.refused}</dd>
              </>
            ) : null}
            <dt>First positions</dt>
            <dd>{run3d?.mount === mount && run3d.firstMs !== null ? `${run3d.firstMs} ms` : "Laying out"}</dd>
            {run3d?.mount === mount && window.__gu?.three ? (
              <>
                <dt>Drawing</dt>
                <dd>{drawingText(window.__gu.three.drawing())}</dd>
              </>
            ) : null}
          </dl>
        ) : <dl className="demo-layouts-numbers demo-explore-numbers" data-state={run ? "done" : "running"} data-fell-back={run?.fellBack ? "" : undefined}>
          <dt>Graph</dt>
          <dd>
            {result.nodes.length.toLocaleString("en")} nodes, {result.edges.length.toLocaleString("en")} edges
          </dd>
          {run ? (
            <>
              <dt>Engine</dt>
              <dd>{run.engine}</dd>
              {run.chosen && chosenLine(run.chosen) ? (
                <>
                  <dt>Chosen</dt>
                  <dd>{chosenLine(run.chosen)}</dd>
                </>
              ) : null}
              {/* Another preset drew it (the energy presets from 1,000 nodes); a hide reason shows under Chosen */}
              {run.drawn && run.drawn.as !== layout.preset ? (
                <>
                  <dt>Drawn as</dt>
                  <dd>{run.drawn.reason && !run.drawn.reason.startsWith("hide:") ? `${run.drawn.as}: ${run.drawn.reason}` : run.drawn.as}</dd>
                </>
              ) : null}
              {run.backend ? (
                <>
                  <dt>Backend</dt>
                  <dd>{run.backend}</dd>
                </>
              ) : null}
              {run.fellBack ? (
                <>
                  <dt>Fell back</dt>
                  <dd>{run.fellBack}</dd>
                </>
              ) : null}
              {hiding !== null ? (
                <>
                  <dt>Lower layer</dt>
                  <dd>
                    {run.lower
                      ? `${run.lower.type}: ${run.lower.nodes.toLocaleString("en")} nodes, ${run.lower.edges.toLocaleString("en")} edges`
                      : "none: nothing worth hiding"}
                  </dd>
                </>
              ) : null}
              {run.swap ? (
                <>
                  <dt>Swap</dt>
                  <dd>
                    {"waited" in run.swap
                      ? `waited ${run.swap.waited} ms${run.swap.first ? ", kosmeo done first" : ", kosmeo still running"}`
                      : `at once: ${run.swap.swapped}`}
                  </dd>
                </>
              ) : null}
              <dt>Time to done</dt>
              <dd>{run.kept ? "no layout: hide off keeps the positions" : `${run.ms} ms`}</dd>
              <dt>Crossings</dt>
              <dd>{scoredGraph ? run.crossings : "large graph"}</dd>
              {scoredGraph && run.visibleCrossings !== undefined ? (
                <>
                  <dt>Visible crossings</dt>
                  <dd>{run.visibleCrossings}</dd>
                </>
              ) : null}
              <dt>Overlaps</dt>
              <dd>{scoredGraph ? run.overlaps : "large graph"}</dd>
              <dt>Node hits</dt>
              <dd>{scoredGraph ? run.hits : "large graph"}</dd>
              <dt>Median edge</dt>
              <dd>{run.edgePx} px</dd>
              <dt>Width × height</dt>
              <dd>
                {run.width} × {run.height} px
              </dd>
              {api ? (
                <>
                  <dt>Drawing</dt>
                  <dd>{drawingText(api.drawing())}</dd>
                </>
              ) : null}
            </>
          ) : (
            <>
              <dt>Layout</dt>
              <dd>Laying out</dd>
            </>
          )}
        </dl>}
        <Fold title="Options" className="demo-explore-options" defaultOpen={Object.keys(opts).length > 0}>
          <div className="demo-explore-options-body">
            {OPTIONS.map((o) =>
              "values" in o ? (
                <Field key={o.key} label={o.label}>
                  <Choice label={o.label} value={opts[o.key] ?? o.values[0]} options={o.values.map((v) => ({ id: v, name: valueName(v) }))} onChange={(v) => setOpt(o.key, v)} />
                </Field>
              ) : (
                <Field key={o.key} label={o.label} hint={o.hint}>
                  <input
                    // A new value from the URL or a pin shows; typing commits on Enter or leaving the field
                    key={opts[o.key] ?? ""}
                    className="gu-input"
                    type="number"
                    min={0}
                    step={o.step}
                    placeholder="auto"
                    defaultValue={opts[o.key] ?? ""}
                    onBlur={(e) => setOpt(o.key, e.currentTarget.value)}
                    onKeyDown={(e) => void (e.key === "Enter" && setOpt(o.key, e.currentTarget.value))}
                  />
                </Field>
              ),
            )}
            <Button
              disabled={!run?.chosen || Object.keys(pinned(run.chosen)).length === 0}
              disabledReason="No run yet, or nothing auto chose for this layout."
              onClick={() => run?.chosen && setChoice((c) => ({ ...c, opts: { ...c.opts, ...pinned(run.chosen!) } }))}
            >
              Pin what auto chose
            </Button>
          </div>
        </Fold>
      </div>
    </div>
  );
}
