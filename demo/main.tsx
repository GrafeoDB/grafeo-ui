import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AnchoredCard, Button, CategoryProvider, NodeDetailsCard, RelationshipCard, displayName, Choice, CompareView, Field, Menu, MenuButton, MenuItem, MenuPopup, SidebarGroup, Fold, ResultsHeader, Sidebar, SidebarItem, SidebarList, SidebarSection, GraphView3D, pca3, type GraphView3DApi, type Point3, GraphMenu, ImportPanel, StatsPanel, TransactionPanel, VectorPanel, type CompareRow, GraphView, Inspector, JsonView, ModelCard, PlanView, NodePopover, QueryEditor, ResultsPanel, ResultsTable, ShortcutHelp,
  locationOf, ToastProvider, useCategories, useToast, ThemeProvider, ThemeSwitch, ViewSwitch, GraphStage, DIMENSIONS, type Dimension, type EditOutcome, type GraphEditing, type GraphMatch, type GraphViewApi, type GraphViewProps, type LabelStyles, type LanguageId, type LayoutName, type MainView, type ModelEditing, type PropertyType, type QueryResult, type Refusal, type Theme,
} from "../src/index.js";
import { sampleEdgeTone, sampleGraph, samplePositions, sampleResult as homeSample, sampleStyles } from "../src/sample/index.js";
import { ShellCoverContext } from "../src/shell/context.js";
import { ExplorerDemo } from "./explorer.js";
import { ParamsPart } from "./params.js";
import { FormsPart } from "./forms.js";
import { PagesPart, type PagesScreen } from "./pages.js";
import { gnmResult, largeResult, locatedResult, oneResult, pointsSample, resultsSample, sampleResult, starResult, withWarnings } from "./sample.js";
import { LessonDemo, PageDemo, SimpleDemo, WorkbenchDemo } from "./workbench.js";
import beforeSample from "./layout-034-sample.json";
import "./demo.css";

// The demo page routes by query string, so the end-to-end tests can open one part at a time (&strict=1, any part:
// under StrictMode, as an app in development runs it):
//   ?part=graph            the graph view with the sample (34 nodes, 67 edges)
//   ?part=inspector        the inspector with the sample and one node selected; &edit=1 adds Edit and its form;
//                          &points=1 gives the node a point in each system and the form the point type
//   ?part=model            a label's model card (properties, indexes, constraints); &edit=1 adds every write (rename, fill, add, index, constraint, remove, delete all);
//                          &points=1 adds a point property and the point type
//   ?part=panels           the inspector with the transaction (&open), memory, import and vector tabs
//   &layers=City           (graph, with a kosmeo &layout=) the 2.5D view: kosmeo hides that label (or &layers=auto its
//                          choice) on a lower layer, faint, with the paths through it as dashed derived relationships
//   ?part=compare          the compare table (&running, &empty); &header=1 puts it under a results header, as the IDE does
//   ?part=node-popover     a node's card; &sheet=1 shows it as a sheet along the bottom
//   &corner=tl|br|mid      (node-popover, graph-menu) opens the card or the menu 1px inside that corner of the window, or mid-window
//   ?part=fold             a sidebar section with a folded group of items, as the IDE's procedures
//   ?part=graph3d          the 3D view with the sample (or &nodes=N&edges=M), under StrictMode, in a view switch with
//                          Graph and Table; &given=1 places the nodes where a PCA of made-up vectors puts them instead of the layout.
//                          window.__gu.three is its API, window.__gu.remount() mounts it afresh, and
//                          window.__gu.workers counts the web workers started and still running
//   ?part=results          the results panel; add &warnings=1 for two warnings (&warnings=20 for twenty), &collapsed=1
//                          for a collapsed panel, &points=1 for places with a point in each system
//   ?part=editor           the query editor with a three-line GQL query (&running shows it running)
//   ?part=explorer         the selection bar, the selection table, the Inspector's summary and the stage's keys on the
//                          sample in the workbench shell, with expand, remove, keep only and undo (see explorer.tsx)
//   ?part=params           the query parameters: a saved query's, one of each type, and the JSON an app sends
//                          (&empty=1 starts with none; see params.tsx)
//   ?part=workbench        every part in the workbench shell (also simple, lesson and page; see workbench.tsx);
//                          &page=databases opens the workbench on its Databases page
//   ?part=toast            a button that shows "Link copied."; &show=1 shows it on load
//   ?part=tooltip          a button and a choice disabled with a reason, which shows as a tooltip on hover or focus
//   ?part=app-parts        the parts and slots for an app's own screens: editor actions with a Compare menu whose items
//                          have descriptions, a sidebar group, a Field with a hint and an error, a results view and a
//                          ModelCard with Close
//   ?part=card             an AnchoredCard holding a small form, as a graph menu's New node opens it
//   ?part=forms            the form parts in one native form whose submit lists what it sends, the shortcut help, a
//                          dialog holding a field and the kit's Select (&dialog=1 opens it), and the Studio's dialogs and
//                          restore-to-epoch row from package parts
//   ?part=pages            the studio's four page screens one under the other, with the shortcut help;
//                          &screen=databases|details|tokens|saved shows one, &refused=unauthenticated|forbidden
//                          refuses the database list
//   &located=1             (graph, graph3d) the sample's cities and companies at their places, drawn there by
//                          positionOf={locationOf} (on a map in 2D, a globe in 3D), the people laid out around them
//   &theme=dark|light      the theme on first load (when none is stored)
//   &before=1              the sample at 0.3.4's layout's positions (300 iterations; with &layout=given), a frozen
//                          fixture for the phone caption test
//   &nodes=N&edges=M       a generated result of that size instead of the sample
//   &cap=MS                the layout time limit (layoutCapMs): MS instead of 30 s, 0 for none
//   &natural=0             a small graph stretched to the stage (fitNatural={false}) instead of drawn at its natural size
//   &budget=auto|N         kosmeo's work budget in units (layoutOptions.budget), for the ladder's calibration
//   &theta=T               classic's Barnes-Hut accuracy (layoutOptions.theta): 0 sums every pair, a slow run to drag into
//   &interact=1            the graph with box select, pinning, context menu, double click and connect wired to
//                          window.__gu.events; window.__gu.rerun() lays a fresh copy of the result out again, and
//                          window.__gu.run() does so after the running note, as an app's Run does.
//                          window.__gu.show("one" | "star" | "sample") swaps that result into the view with no note
//                          between, as the Playground's quick runs do
//                          &highlight=TEXT, &hide=Label (comma-separated; null is the Other bucket) and &connect=<node id> set those props
//   &legend=1              the legend with hide toggles and the fold; &hide=Label and &folded=1 set their first state
//   &tools=1               (graph, graph3d) the app's tools float: a Find field and a Layout choice; &note=TEXT the note
//                          float; (graph3d) &toggles=1 the Edges and Labels switches
// ?part=sample              the home page's sample in the home look: given positions in its view box, shapes, sans
//                          captions, a surface stage, KNOWS in the input grey and no arrowheads; &match=knows lights
//                          what "Who Richard knows" matched, in the spark tone. The style popover offers Shape here;
//                          window.__gu.insert(id) shows the sample with one more node, as after an INSERT; &arrive
//                          mounts the view with no result, as the Playground's arrival does, until window.__gu.arrive()
//                          gives it the sample
//   &layout=NAME           circular, random, given or a kosmeo preset instead of classic; &gen=gnm with &nodes=N
//                          lays out kosmeo's uniform random test family; &project=0|1 and &pushcap=N set kosmeo's push
//                          apart after a run (default: kosmeo's own); window.__gu.expand(id, n) adds n new
//                          neighbours of a node around it (anchorId), window.__gu.edit(id) adds one and marks the node edited,
//                          without a layout

declare global {
  interface Window {
    /** Demo only: the graph, its renderer and the last selection, for the end-to-end tests. */
    __gu?: Partial<GraphViewApi> & {
      selected?: string | null;
      runs?: number;
      query?: string;
      styles?: LabelStyles;
      /** ?interact=1: what the graph reported, oldest first, and a new layout of the same result. */
      events?: unknown[];
      rerun?(): void;
      run?(): void;
      show?(answer: "one" | "star" | "sample"): void;
      arrive?(): void;
      expand?(id: string, count?: number): void;
      edit?(id: string): void;
      insert?(id: string): void;
      /** ?part=graph3d: the 3D view's API, a fresh mount, and the workers started and still running. */
      three?: GraphView3DApi;
      /** The positions the 3D view had when it called onReady. */
      firstPositions?: [string, Point3][];
      remount?(): void;
      workers?: { created: number; live: number };
      /** ?part=explorer: the working set, each expansion's ids, each Query's selection, and the next held answer (&slow=1). */
      ws?: import("../src/index.js").WorkingSet;
      expands?: string[][];
      queries?: import("../src/index.js").Selection[];
      answer?(): void;
      /** ?part=params: the last params object the part gave, null while a row does not read. */
      params?: Record<string, unknown> | null;
    };
  }
}

const params = new URLSearchParams(location.search);
const part = params.get("part") ?? "graph";
const theme: Theme = params.get("theme") === "light" ? "light" : "dark";
// ?cover=N: N pixels of the graph's stage covered at the bottom, as by a shell's drawer
const cover = Number(params.get("cover") ?? 0) || 0;
const nodes = Number(params.get("nodes") ?? 0);
const edges = Number(params.get("edges") ?? 0);
const capMs = params.has("cap") ? Number(params.get("cap")) : undefined;
const budget = params.get("budget");
const theta = params.get("theta");
const interact = params.has("interact");
// Any other ?layout= is taken as a kosmeo preset (a name it does not know falls back to classic, then a circle)
const layout = (params.get("layout") ?? undefined) as LayoutName | undefined;
// &gen=gnm: kosmeo's uniform random test family instead of the clustered one
const generated = (n: number, m: number) => (params.get("gen") === "gnm" ? gnmResult(n, m) : largeResult(n, m));
// &located=1: place by location
const located = params.has("located");
const placed = located ? { positionOf: locationOf } : {};

window.__gu = {};

// The demo keeps label styles for the tab, as an app keeps them per database or dataset: a reload starts from them
const STYLES_KEY = "gu-demo-label-styles";
let savedStyles: LabelStyles = {};
try {
  savedStyles = JSON.parse(sessionStorage.getItem(STYLES_KEY) ?? "{}") as LabelStyles;
} catch {
  // No storage (or a broken entry): start without styles
}
function keepStyles(styles: LabelStyles) {
  savedStyles = styles;
  window.__gu = { ...window.__gu, styles };
  try {
    sessionStorage.setItem(STYLES_KEY, JSON.stringify(styles));
  } catch {
    // Styles then last until the reload
  }
}

const report = (event: unknown) => {
  window.__gu = { ...window.__gu, events: [...(window.__gu?.events ?? []), event] };
};

/** ?tools=1 and ?note=: the app's tools float and note, as the IDE puts a Find field and a connect prompt there. */
const floats: Partial<GraphViewProps> = {
  tools: params.has("tools") ? (
    <>
      <input className="gu-input gu-input-sm demo-find" aria-label="Find" placeholder="Find" />
      <Choice label="Layout" value="force" options={[{ id: "force", name: "Force" }, { id: "circle", name: "Circle" }]} onChange={() => {}} />
    </>
  ) : undefined,
  note: params.get("note") ?? undefined,
};

/** The interaction props of ?interact=1, each reporting to window.__gu.events. */
function useInteraction(): Partial<GraphViewProps> {
  const [connectFrom, setConnectFrom] = useState(params.get("connect"));
  if (!interact) return {};
  return {
    onSelectMany: (ids) => report({ type: "selectMany", ids }),
    onPin: (id) => report({ type: "pin", id }),
    onContextMenu: (target, point) => report({ type: "contextMenu", target, point }),
    onDoubleClick: (target) => report({ type: "doubleClick", target }),
    highlight: params.get("highlight") ?? undefined,
    hiddenCategories: params.get("hide")?.split(",").map((h) => (h === "null" ? null : h)),
    connectFrom,
    onConnect: (source, target) => {
      report({ type: "connect", source, target });
      setConnectFrom(null);
    },
    onConnectCancel: () => {
      report({ type: "connectCancel" });
      setConnectFrom(null);
    },
  };
}

/** The result with `count` new people who know the node `id`. */
function grow(result: QueryResult, id: string, count: number): QueryResult {
  const ids = Array.from({ length: count }, (_, k) => `${id}-${result.nodes.length + k}`);
  return {
    ...result,
    nodes: [...result.nodes, ...ids.map((n) => ({ id: n, labels: ["Person"], properties: { name: n } }))],
    edges: [...result.edges, ...ids.map((n) => ({ id: `${n}-knows`, type: "KNOWS", source: id, target: n, properties: {} }))],
  };
}

/** The result with the node `id` marked as edited, as a property change. */
function edited(result: QueryResult, id: string): QueryResult {
  return { ...result, nodes: result.nodes.map((n) => (n.id === id ? { ...n, properties: { ...n.properties, edited: true } } : n)) };
}

type Shown = { result: QueryResult; anchorId: string | null; relayout: "auto" | "none" };

/** &before=1: each node of the sample at 0.3.4's layout's position, for layout="given". */
function beforePositions(result: QueryResult): QueryResult {
  const at = beforeSample as Record<string, { x: number; y: number }>;
  return { ...result, nodes: result.nodes.map((n) => (at[n.id] ? { ...n, position: at[n.id] } : n)) };
}

function GraphPart() {
  // &sample=star: the Playground's first Pied Piper view; &home=1: the Playground's look (surface, sans, no arrows)
  const make = (): Shown => ({
    result:
      nodes > 0 ? generated(nodes, edges)
      : params.get("sample") === "star" ? starResult()
      : params.has("before") ? beforePositions(sampleResult())
      : located ? locatedResult()
      : sampleResult(),
    anchorId: null,
    relayout: "auto",
  });
  const [{ result, anchorId, relayout }, setShown] = useState(make);
  const [running, setRunning] = useState(false);
  const interaction = useInteraction();
  // ?legend=1: the legend's hide toggles and fold, held here as an app would
  const [hiddenNow, setHiddenNow] = useState<(string | null)[]>(params.get("hide")?.split(",").map((h) => (h === "null" ? null : h)) ?? []);
  const [folded, setFolded] = useState(params.has("folded"));
  const legend: Partial<GraphViewProps> = params.has("legend")
    ? {
        hiddenCategories: hiddenNow,
        onToggleCategory: (c) => {
          setHiddenNow((h) => (h.includes(c) ? h.filter((x) => x !== c) : [...h, c]));
        },
        legendFolded: folded,
        onLegendFoldChange: setFolded,
      }
    : {};
  useEffect(() => {
    window.__gu = {
      ...window.__gu,
      rerun: () => setShown(make()),
      run: () => {
        setRunning(true);
        setTimeout(() => {
          setShown(make());
          setRunning(false);
        }, 0);
      },
      show: (answer) =>
        setShown({ result: answer === "one" ? oneResult() : answer === "star" ? starResult() : sampleResult(), anchorId: null, relayout: "auto" }),
      expand: (id, count = 6) => setShown((s) => ({ result: grow(s.result, id, count), anchorId: id, relayout: "auto" })),
      edit: (id) => setShown((s) => ({ result: edited(grow(s.result, id, 1), id), anchorId: null, relayout: "none" })),
    };
  }, []);
  const shared: Omit<GraphViewProps, "result" | "layout" | "hide" | "onHideChange"> = {
    running,
    layoutCapMs: capMs,
    ...(params.get("natural") === "0" ? { fitNatural: false } : {}),
    ...(budget || theta ? { layoutOptions: { ...(budget ? { budget: budget === "auto" ? budget : Number(budget) } : {}), ...(theta ? { theta: Number(theta) } : {}) } } : {}),
    anchorId,
    relayout,
    ...interaction,
    ...legend,
    ...floats,
    ...(params.has("home") ? { stage: "surface" as const, labelFont: "sans" as const, edgeTone: sampleEdgeTone, arrows: false } : {}),
    onReady: (api) => {
      window.__gu = { ...window.__gu, graph: api?.graph, sigma: api?.sigma, focusTarget: api?.focusTarget, settled: api?.settled, layoutState: api?.layoutState, screenOf: api?.screenOf, drawing: api?.drawing, unpin: api?.unpin };
    },
    onSelect: (id) => {
      window.__gu = { ...window.__gu, selected: id };
    },
  };
  const [dimension, setDimension] = useState(() => DIMENSIONS.find((d) => d === params.get("dimension")) ?? null);
  const pickDimension = (d: Dimension) => {
    setDimension(d);
    params.set("dimension", d);
    history.replaceState(null, "", `?${params}`);
  };
  const [view, setView] = useState<MainView>("graph");
  // The switch shows the other views of the same result, as the workbench's main area does
  return (
    <div className={`demo-canvas demo-main demo-main-${view}`}>
      {view === "table" ? (
        <ResultsTable result={result} />
      ) : view === "json" ? (
        <JsonView value={{ columns: result.columns, rows: result.rows }} total={result.rows.length} />
      ) : view === "plan" ? (
        <PlanView plan={result.plan} />
      ) : (
        <ShellCoverContext.Provider value={cover}>
        {dimension ? (
          // &dimension=: the graph on GraphStage, with the 2D | 2.5D | 3D switch in its tools
          <GraphStage
            result={result}
            dimension={dimension}
            onDimensionChange={pickDimension}
            layout={layout}
            {...placed}
            view={shared}
            view3d={{ ...floats, onReady: (api) => void (window.__gu = { ...window.__gu, three: api }) }}
          />
        ) : (
          <GraphView
            result={result}
            {...(params.has("layers") ? { hide: params.get("layers") === "auto" ? ("auto" as const) : { node: params.get("layers")! } } : {})}
            layout={layout}
            {...placed}
            {...shared}
          />
        )}
        </ShellCoverContext.Provider>
      )}
      <ViewSwitch value={view} onChange={setView} />
    </div>
  );
}

// ?part=graph3d: count the workers, so the tests can tell that a StrictMode mount starts one layout, and that it ends
if (part === "graph3d" && typeof Worker === "function") {
  const counts = { created: 0, live: 0 };
  window.__gu.workers = counts;
  window.Worker = class extends Worker {
    #done = false;
    constructor(...args: ConstructorParameters<typeof Worker>) {
      super(...args);
      counts.created++;
      counts.live++;
    }
    terminate() {
      if (!this.#done) counts.live--;
      this.#done = true;
      super.terminate();
    }
  };
}

/** ?given=1: each node at the PCA of a made-up 8-dimensional vector, as a vector space would place it. */
function givenPositions(result: QueryResult): Map<string, Point3> {
  const vectors = result.nodes.map((_, i) => Array.from({ length: 8 }, (_, d) => Math.sin(i * 1.7 + d * 0.9) * (8 - d)));
  const points = pca3(vectors);
  return new Map(result.nodes.map((n, i) => [n.id, points[i]]));
}

function Graph3DPart() {
  const result = useMemo(() => (nodes > 0 ? generated(nodes, edges) : located ? locatedResult() : sampleResult()), []);
  const given = useMemo(() => (params.has("given") ? givenPositions(result) : undefined), [result]);
  const [view, setView] = useState<MainView>("3d");
  const [mount, setMount] = useState(0);
  // ?toggles=1: the Edges and Labels switches, held here as an app would
  const [showEdges, setShowEdges] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const toggles = params.has("toggles") ? { onShowEdgesChange: setShowEdges, onShowLabelsChange: setShowLabels } : {};
  useEffect(() => {
    window.__gu = { ...window.__gu, remount: () => setMount((m) => m + 1) };
  }, []);
  return (
    <div className={`demo-canvas demo-main demo-main-${view}`}>
      {view === "table" ? (
        <ResultsTable result={result} />
      ) : view === "graph" ? (
        <GraphView result={result} {...placed} />
      ) : (
        <GraphView3D
          key={mount}
          result={result}
          {...placed}
          positions={given}
          showEdges={showEdges}
          showLabels={showLabels}
          {...toggles}
          tools={floats.tools}
          note={floats.note}
          onReady={(api) => {
            window.__gu = { ...window.__gu, three: api, firstPositions: [...api.positions()] };
          }}
          onSelect={(id) => {
            window.__gu = { ...window.__gu, selected: id };
          }}
        />
      )}
      <ViewSwitch value={view} onChange={setView} views={["graph", "3d", "table"]} />
    </div>
  );
}

const SAMPLE_QUERY = [
  "MATCH (p:Person {name: 'Richard'})-[:KNOWS]->(f)",
  "OPTIONAL MATCH (f)-[w:WORKS_AT]->(c:Company)",
  "RETURN p, f, w, c LIMIT 50",
].join("\n");

function EditorPart() {
  const [query, setQuery] = useState(SAMPLE_QUERY);
  const [language, setLanguage] = useState<LanguageId>("gql");
  return (
    <div className="demo-editor">
      <QueryEditor
        value={query}
        onChange={(v) => {
          setQuery(v);
          window.__gu = { ...window.__gu, query: v };
        }}
        language={language}
        onLanguageChange={setLanguage}
        onRun={() => {
          window.__gu = { ...window.__gu, runs: (window.__gu?.runs ?? 0) + 1 };
        }}
        onExplain={() => {}}
        onSave={() => {}}
        running={params.has("running")}
        database="silicon-valley"
      />
    </div>
  );
}

// &points=1: the forms offer points too
const POINT_TYPES: PropertyType[] = ["string", "number", "boolean", "null", "list", "vector", "date", "point"];
const types = params.has("points") ? POINT_TYPES : undefined;

/** Richard with a point in each system, as grafeo 0.6.4 writes them. */
function withPoints(result: QueryResult): QueryResult {
  const places = {
    office: { $point: { crs: "wgs-84", longitude: -122.143, latitude: 37.4419 } },
    campus: { $point: { crs: "wgs-84-3d", longitude: -122.0839, latitude: 37.3861, height: 32.5 } },
    desk: { $point: { crs: "cartesian", x: 3, y: -0.5 } },
    rack: { $point: { crs: "cartesian-3d", x: 0.1, y: 0.2, z: 0.3 } },
  };
  return { ...result, nodes: result.nodes.map((n) => (n.id === "richard" ? { ...n, properties: { ...n.properties, ...places } } : n)) };
}

function InspectorPart() {
  const result = useMemo(() => (params.has("points") ? withPoints(sampleResult()) : sampleResult()), []);
  const { assignFrom } = useCategories();
  const [selected, setSelected] = useState<string | null>("richard");
  useEffect(() => assignFrom(result), [assignFrom, result]);
  return (
    <div className="demo-inspector">
      <Inspector result={result} selectedId={selected} onSelect={setSelected} editing={params.has("edit") ? demoEditing : undefined} types={types} />
    </div>
  );
}

// ?part=inspector&edit=1: every write succeeds and reports a statement; nothing changes in the sample
const wrote = (statement: string) => Promise.resolve<EditOutcome>({ ok: true, statement });
const demoEditing: GraphEditing = {
  createNode: () => wrote("INSERT (n)"),
  updateNode: (id, { set, remove }) =>
    wrote(`MATCH (n) WHERE id(n) = '${id}' ${[...set.map((p) => `SET n.${p.key} = '${p.raw}'`), ...remove.map((k) => `REMOVE n.${k}`)].join(" ")}`),
  deleteNode: (id) => wrote(`MATCH (n) WHERE id(n) = '${id}' DETACH DELETE n`),
  createEdge: () => wrote("INSERT ()-[r]->()"),
  updateEdge: (id) => wrote(`MATCH ()-[r]->() WHERE id(r) = '${id}' SET r = {}`),
  deleteEdge: (id) => wrote(`MATCH ()-[r]->() WHERE id(r) = '${id}' DELETE r`),
};

// ?part=model&edit=1: every write succeeds and reports a statement
const modelEditing: ModelEditing = {
  rename: (_, from, to) => wrote(`MATCH (n:${from}) SET n:${to} REMOVE n:${from}`),
  fillProperty: (_, name, key, raw) => wrote(`MATCH (n:${name}) WHERE n.${key} IS NULL SET n.${key} = '${raw}'`),
  removeProperty: (_, name, key) => wrote(`MATCH (n:${name}) REMOVE n.${key}`),
  deleteAll: (_, name) => wrote(`MATCH (n:${name}) DETACH DELETE n`),
  createIndex: (_, name, key) => wrote(`CREATE INDEX ${name.toLowerCase()}_${key} FOR (n:${name}) ON (n.${key})`),
  dropIndex: (_, __, index) => wrote(`DROP INDEX ${index}`),
  renameProperty: (_, name, from, to) => wrote(`MATCH (n:${name}) SET n.${to} = n.${from} REMOVE n.${from}`),
  addProperty: (_, name, key, raw) => wrote(`MATCH (n:${name}) SET n.${key} = '${raw}'`),
  createConstraint: (_, name, key, constraint) =>
    wrote(`CREATE CONSTRAINT FOR (n:${name}) REQUIRE n.${key} ${constraint === "unique" ? "IS UNIQUE" : "IS NOT NULL"}`),
  dropConstraint: (_, __, constraint) => wrote(`DROP CONSTRAINT ${constraint}`),
};

function ModelPart() {
  return (
    <div className="demo-inspector">
      <ModelCard
        kind="label"
        name="Person"
        count={13}
        properties={[
          { key: "name", types: ["string"], filled: 13 },
          { key: "age", types: ["number"], filled: 9 },
          { key: "founded", types: ["date"], filled: 2 },
          ...(params.has("points") ? [{ key: "office", types: ["point" as const], filled: 4 }] : []),
        ]}
        types={types}
        indexes={[{ name: "person_name", property: "name" }]}
        constraints={[{ name: "person_name_unique", property: "name", kind: "unique" }]}
        existingNames={["Person", "Company"]}
        editing={params.has("edit") ? modelEditing : undefined}
      />
    </div>
  );
}

/** The match of "Who Richard knows": Richard, everyone a KNOWS joins him to (either way), and those relationships. */
const RICHARD_KNOWS = sampleGraph.edges.filter((e) => e.type === "KNOWS" && (e.source === "richard" || e.target === "richard"));
const KNOWS_MATCH: GraphMatch = {
  nodes: ["richard", ...RICHARD_KNOWS.map((e) => (e.source === "richard" ? e.target : e.source))],
  edges: RICHARD_KNOWS.map((e) => `${e.source}>${e.target}`),
};

function SamplePart() {
  // &arrive: mounted with no result, as the Playground's arrival is, then given the sample by __gu.arrive()
  const [result, setResult] = useState(() => (params.has("arrive") ? null : homeSample()));
  useEffect(() => {
    window.__gu = {
      ...window.__gu,
      arrive: () => setResult(homeSample()),
      insert: (id) =>
        setResult((r) => r && ({ ...r, nodes: [...r.nodes, { id, labels: ["Person"], properties: { name: id }, position: { x: 310, y: 200 } }] })),
    };
  }, []);
  return (
    <div className="demo-canvas demo-main">
      <GraphView
        result={result}
        layout="given"
        viewBox={samplePositions.viewBox}
        stage="surface"
        labelFont="sans"
        edgeTone={sampleEdgeTone}
        arrows={false}
        match={params.get("match") === "knows" ? KNOWS_MATCH : null}
        litTone="spark"
        onReady={(api) => {
          window.__gu = { ...window.__gu, graph: api?.graph, sigma: api?.sigma, focusTarget: api?.focusTarget, settled: api?.settled };
        }}
      />
    </div>
  );
}

/** ?corner=tl|br|mid: a point 1px inside that corner of the window, or its middle; otherwise the parts' usual spot. */
function openAt(): { x: number; y: number } {
  const corner = params.get("corner");
  if (corner === "tl") return { x: 1, y: 1 };
  if (corner === "br") return { x: window.innerWidth - 1, y: window.innerHeight - 1 };
  if (corner === "mid") return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  return { x: 120, y: 140 };
}

function NodePopoverPart() {
  const result = useMemo(() => sampleResult(), []);
  const { assignFrom } = useCategories();
  useEffect(() => assignFrom(result), [assignFrom, result]);
  const [open, setOpen] = useState(true);
  const base = result.nodes.find((n) => n.id === "richard") ?? result.nodes[0];
  const node = { ...base, properties: { ...base.properties, city: "Palo Alto", founded: 2014, active: true, tags: ["lead", "founder"], bio: "Middle-out compression" } };
  return (
    <div className="demo-canvas gu-graph">
      {/* A stand-in for GraphView's focus target, where the card returns focus */}
      <div className="gu-graph-focus" tabIndex={0} role="group" aria-label="Graph canvas" />
      {open && (
        <NodePopover node={node} anchor={openAt()} pinned onExpand={() => {}} onUnpin={() => {}} onOpenProperties={() => {}} onClose={() => setOpen(false)} sheet={params.has("sheet")} />
      )}
    </div>
  );
}

function GraphMenuPart() {
  const [open, setOpen] = useState(true);
  return (
    <div className="demo-canvas gu-graph">
      {open && <GraphMenu target={{ kind: "node", id: "richard" }} point={openAt()} canEdit onAction={() => {}} onClose={() => setOpen(false)} />}
    </div>
  );
}

function ResultsPart() {
  const result = useMemo(
    // &warnings=1 turns the two warnings on; a larger number asks for that many
    () =>
      params.has("points") ? pointsSample()
      : params.has("warnings") ? withWarnings(resultsSample(), Math.max(2, Number(params.get("warnings")) || 0))
      : resultsSample(),
    [],
  );
  const { assignFrom } = useCategories();
  const [collapsed, setCollapsed] = useState(params.has("collapsed"));
  // &select=1: node and relationship cells are buttons; the last one chosen shows under the table
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => assignFrom(result), [assignFrom, result]);
  return (
    <div className="demo-results">
      <ResultsPanel result={result} collapsed={collapsed} onCollapsedChange={setCollapsed} onSelect={params.has("select") ? setChosen : undefined} />
      {chosen !== null ? <p className="demo-chosen">Selected {chosen}</p> : null}
    </div>
  );
}

// ?part=details: a relationship's card, or with &node=1 a node's full properties; &sheet=1 as on a phone
function DetailsPart() {
  const result = useMemo(() => sampleResult(), []);
  const { assignFrom } = useCategories();
  useEffect(() => assignFrom(result), [assignFrom, result]);
  const [open, setOpen] = useState(true);
  const nodeOf = (id: string) => result.nodes.find((n) => n.id === id);
  const edge = result.edges.find((e) => e.source === "richard") ?? result.edges[0];
  const end = (id: string) => {
    const node = nodeOf(id);
    return node ? displayName(node) : id;
  };
  const place = { anchor: openAt(), sheet: params.has("sheet"), onClose: () => setOpen(false) };
  const base = nodeOf("richard") ?? result.nodes[0];
  return (
    <div className="demo-canvas gu-graph">
      {/* A stand-in for GraphView's focus target, where the card returns focus */}
      <div className="gu-graph-focus" tabIndex={0} role="group" aria-label="Graph canvas" />
      <button type="button" className="gu-button" onClick={() => setOpen(true)}>
        Open the card
      </button>
      {open &&
        (params.has("node") ? (
          <NodeDetailsCard
            {...place}
            name={String(base.properties.name)}
            labels={base.labels}
            properties={{ ...base.properties, _schema: true, city: "Palo Alto", founded: 2014, a_longer_property_key: "kept whole in the sheet" }}
            hideUnderscored
          />
        ) : (
          <RelationshipCard {...place} type={edge.type} from={end(edge.source)} to={end(edge.target)} properties={{ since: 2014, role: "CEO", equity: 0.42, _internal: "hidden" }} hideUnderscored />
        ))}
    </div>
  );
}


// ?part=panels: the inspector with the transaction, stats, import and vector tabs; every call answers from the sample
const panelLog = [
  { at: new Date(2026, 10, 27, 14, 3, 5).getTime(), statement: "INSERT (:Person {name: 'Richard'})", ok: true },
  { at: new Date(2026, 10, 27, 14, 3, 41).getTime(), statement: "MATCH (n:Person) SET n.age = 'x", ok: false },
];

function PanelsPart() {
  const [state, setState] = useState<"idle" | "open">(params.has("open") ? "open" : "idle");
  const [log, setLog] = useState(panelLog);
  const [openedAt] = useState(() => Date.now() - 125000);
  const sendHits = async ({ query }: { query: string }) =>
    query === "none" ? [] : [{ id: "richard", name: "Richard", score: 0.98765 }, { id: "dinesh", name: "Dinesh", score: 0.8123 }];
  const tabs = [
    {
      id: "transaction",
      name: "Transaction",
      content: (
        <TransactionPanel
          state={state}
          log={log}
          openedAt={state === "open" ? openedAt : undefined}
          onClearLog={() => setLog([])}
          onBegin={() => setState("open")}
          onCommit={() => setState("idle")}
          onRollback={() => setState("idle")}
        />
      ),
    },
    {
      id: "stats",
      name: "Memory",
      content: (
        <StatsPanel
          onRefresh={() => {}}
          stats={[
            { label: "Nodes", value: 1234567, group: "Graph" },
            { label: "Relationships", value: 2469134, group: "Graph" },
            { label: "Memory", value: 48.2, unit: "MB", group: "Storage" },
            { label: "Quota", value: 48.2, max: 120, unit: "MB", group: "Storage" },
            { label: "Mode", value: "in-memory", group: "Storage" },
            { label: "Unknown", value: undefined },
          ]}
        />
      ),
    },
    {
      id: "import",
      name: "Import",
      content: (
        <ImportPanel
          formats={[
            { id: "cypher", name: "Cypher", accepts: "Cypher statements", input: "text" },
            { id: "ttl", name: "Turtle", accepts: ".ttl,.nt", input: "file" },
            {
              id: "csv",
              name: "CSV",
              accepts: ".csv",
              input: "file",
              fields: [
                { id: "mode", name: "Mode", kind: "choice", choices: ["Nodes", "Edges"] },
                { id: "label", name: "Label", kind: "text", when: { field: "mode", equals: "Nodes" } },
                { id: "edgeType", name: "Edge type", kind: "text", when: { field: "mode", equals: "Edges" } },
              ],
            },
            { id: "json", name: "JSON", accepts: ".json", input: "file" },
          ]}
          onImport={async (input) =>
            input.text?.includes("bad") ? { ok: false, message: "Line 1 is not valid Cypher." } : { ok: true, message: "Imported 3 nodes and 2 relationships." }
          }
        />
      ),
    },
    {
      id: "vector",
      name: "Vector",
      content: (
        <VectorPanel
          indexes={[
            { name: "person_emb", label: "Person", key: "embedding", kind: "vector", dims: 3 },
            { name: "person_bio", label: "Person", key: "bio", kind: "text" },
          ]}
          onViewInGraph={() => {}}
          onCreateIndex={({ label, key, kind }) => wrote(`CREATE ${kind.toUpperCase()} INDEX ON :${label}(${key})`)}
          onSearch={sendHits}
        />
      ),
    },
  ];
  return (
    <div className="demo-inspector">
      <Inspector result={null} selectedId={null} onSelect={() => {}} tabs={tabs} />
    </div>
  );
}

// ?part=compare: one query in every language; &running shows the running note, &empty the empty one
function ComparePart() {
  const rows: CompareRow[] = params.has("running") || params.has("empty")
    ? []
    : [
        { language: "gql", rows: 1234, timeMs: 4.2, query: "MATCH (p:Person) RETURN p" },
        { language: "cypher", rows: 1234, timeMs: 5.8, query: "MATCH (p:Person) RETURN p" },
        { language: "gremlin", rows: 1230, timeMs: 21.5, query: "g.V().hasLabel('Person')" },
        { language: "sparql", rows: null, timeMs: null, error: "This language needs RDF data.", query: "SELECT ?p WHERE { ?p a :Person }" },
      ];
  if (params.has("header")) {
    return (
      <div className="demo-results">
        <section className="gu-results" aria-label="Compare">
          <ResultsHeader title="Compare" meta="4 languages">
            <Button size="sm">Show table</Button>
          </ResultsHeader>
          <CompareView rows={rows} running={params.has("running")} />
        </section>
      </div>
    );
  }
  return (
    <div className="demo-results">
      <CompareView rows={rows} running={params.has("running")} />
    </div>
  );
}

// ?part=fold: a schema section with the procedures folded under it, as the IDE's sidebar
function FoldPart() {
  return (
    <div className="demo-sidebar">
      <Sidebar>
        <SidebarSection title="Schema" plain>
          <SidebarList aria-label="Labels">
            <SidebarItem label="Person" meta="13" />
            <SidebarItem label="Company" meta="4" />
          </SidebarList>
          <Fold title="Procedures">
            <h3 className="gu-eyebrow" id="fold-algorithms">Algorithms</h3>
            <SidebarList aria-labelledby="fold-algorithms">
              <SidebarItem label="pagerank" />
              <SidebarItem label="louvain" />
              <SidebarItem label="shortest_path" />
            </SidebarList>
          </Fold>
        </SidebarSection>
      </Sidebar>
    </div>
  );
}

// ?part=toast: the toast over a small page
function ToastPart() {
  const toast = useToast();
  useEffect(() => {
    if (params.has("show")) toast.show("Link copied.");
  }, [toast]);
  return (
    <div className="demo-results">
      <Button onClick={() => toast.show("Link copied.")}>Copy link</Button>
    </div>
  );
}

// ?part=tooltip: disabled controls that say why
function TooltipPart() {
  return (
    <div className="demo-results demo-tooltip">
      <Button disabled disabledReason="Load a database first.">
        Clear database
      </Button>
      <Choice
        label="Mode"
        value="lpg"
        options={[{ id: "lpg", name: "LPG" }, { id: "rdf", name: "RDF" }]}
        onChange={() => {}}
        disabled
        disabledReason="The database holds LPG data."
      />
    </div>
  );
}

// ?part=app-parts: the parts and slots an app builds its own screens with
function AppPartsPart() {
  const result = useMemo(() => sampleResult(), []);
  const [query, setQuery] = useState("MATCH (n:Person) RETURN n.name");
  return (
    <div className="demo-app-parts">
      <QueryEditor
        value={query}
        onChange={setQuery}
        language="gql"
        onRun={() => {}}
        actions={
          <>
            <Choice label="Mode" value="lpg" options={[{ id: "lpg", name: "LPG" }, { id: "rdf", name: "RDF" }]} onChange={() => {}} />
            <Menu>
              <MenuButton>Compare</MenuButton>
              <MenuPopup align="end">
                <MenuItem value="current" description="Run the editor query in every language of this mode.">
                  Compare this query
                </MenuItem>
                <MenuItem value="friends" description="Who knows whom, two steps out.">
                  Friends of friends
                </MenuItem>
              </MenuPopup>
            </Menu>
          </>
        }
      />
      <div className="demo-app-parts-row">
        <Sidebar>
          <SidebarSection title="Data" plain>
            <SidebarGroup title="Downloads">
              <SidebarList aria-label="Downloads">
                <SidebarItem label="LDBC SF1" meta="1.2 GB" />
                <SidebarItem label="Movies" meta="4 MB" />
              </SidebarList>
            </SidebarGroup>
            <SidebarGroup title="Import">
              <Field label="Batch size" hint="Rows per transaction." error="A whole number is needed.">
                <input className="gu-input gu-input-sm" defaultValue="1.5" />
              </Field>
            </SidebarGroup>
          </SidebarSection>
        </Sidebar>
        <ModelCard kind="label" name="Person" count={13} properties={[{ key: "name", types: ["string"], filled: 13 }]} indexes={[]} constraints={[]} onClose={() => {}} />
      </div>
      <ResultsPanel
        result={result}
        view={{ title: "Compare", actions: <Button size="sm">Show table</Button>, content: <p>GQL, Cypher and SQL/PGQ return the same 4 rows.</p> }}
      />
    </div>
  );
}

// ?part=card: a form at a point, on AnchoredCard
function CardPart() {
  const [open, setOpen] = useState(true);
  return (
    <div className="demo-canvas gu-graph">
      {open && (
        <AnchoredCard title="New node" anchor={{ x: 120, y: 140 }} onClose={() => setOpen(false)}>
          {(close) => (
            <form
              className="gu-panel-form"
              onSubmit={(e) => {
                e.preventDefault();
                close();
              }}
            >
              <Field label="Label">
                <input className="gu-input" defaultValue="Person" />
              </Field>
              <Field label="Name" hint="Shown as the node's caption.">
                <input className="gu-input" />
              </Field>
              <div className="gu-panel-actions">
                <Button type="submit" size="sm" variant="primary">
                  Create
                </Button>
              </div>
            </form>
          )}
        </AnchoredCard>
      )}
    </div>
  );
}

const SHELLS: Record<string, () => React.JSX.Element> = {
  workbench: WorkbenchDemo,
  simple: SimpleDemo,
  lesson: LessonDemo,
  page: PageDemo,
  explorer: ExplorerDemo,
};

const SHORTCUTS = [
  { keys: ["Ctrl", "Enter"], action: "Run the query" },
  { keys: ["?"], action: "Show keyboard shortcuts" },
  { keys: ["Esc"], action: "Close a dialog" },
];

const screen = (params.get("screen") ?? undefined) as PagesScreen | undefined;
const refusedParam = params.get("refused");
const refused: Refusal | undefined =
  refusedParam === "unauthenticated" || refusedParam === "forbidden" ? refusedParam : undefined;

function Demo() {
  // The shell demos are the whole page, without the demo header
  const Shell = SHELLS[part];
  if (Shell) return <Shell />;
  return (
    <div className={part === "pages" && !screen ? "gu-root demo demo-tall" : "gu-root demo"}>
      <header className="demo-top">
        <span className="demo-name">Grafeo UI</span>
        <span className="demo-part">{part}</span>
        <span className="demo-spacer" />
        {part === "pages" || part === "forms" ? <ShortcutHelp shortcuts={SHORTCUTS} /> : null}
        <ThemeSwitch />
      </header>
      {part === "graph" ? <GraphPart />
        : part === "graph3d" ? <StrictMode><Graph3DPart /></StrictMode>
        : part === "inspector" ? <InspectorPart />
        : part === "model" ? <ModelPart />
        : part === "node-popover" ? <NodePopoverPart />
        : part === "sample" ? <SamplePart />
        : part === "graph-menu" ? <GraphMenuPart />
        : part === "panels" ? <PanelsPart />
        : part === "compare" ? <ComparePart />
        : part === "fold" ? <FoldPart />
        : part === "results" ? <ResultsPart />
        : part === "editor" ? <EditorPart />
        : part === "params" ? <ParamsPart />
        : part === "toast" ? <ToastPart />
        : part === "tooltip" ? <TooltipPart />
        : part === "app-parts" ? <AppPartsPart />
        : part === "card" ? <CardPart />
        : part === "forms" ? <FormsPart />
        : part === "details" ? <DetailsPart />
        : part === "pages" ? <PagesPart screen={screen} refused={refused} />
        : <p className="demo-missing">No part named {part}.</p>}
    </div>
  );
}

const app = (
  <ThemeProvider defaultTheme={theme}>
    <CategoryProvider initialStyles={part === "sample" ? sampleStyles : savedStyles} onStylesChange={keepStyles} shapes={part === "sample"}>
      {/* Only this part has a toast: its status region would be a second one in the others */}
      {part === "toast" ? <ToastProvider><Demo /></ToastProvider> : <Demo />}
    </CategoryProvider>
  </ThemeProvider>
);
createRoot(document.getElementById("root")!).render(params.get("strict") === "1" ? <StrictMode>{app}</StrictMode> : app);
