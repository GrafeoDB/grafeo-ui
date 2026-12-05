import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AppShell, Button, categoryOf, CopyResults, countBy, GraphView, Inspector, JsonView, LANGUAGES, Menu, MenuButton, MenuItem, MenuPopup, NodePopover, PlanView, QueryEditor, QueryTabs,
  Page, ResultsPanel, ResultsTable, SchemaList, ShortcutHelp, Sidebar, SidebarItem, SidebarSection, StateNote, StatusBar,
  StatusItem, TopBar, ViewSwitch, type LanguageId, type MainView, type QueryResult, type QueryTab, type Shortcut,
} from "../src/index.js";
import { oneResult, workbenchResult } from "./sample.js";

// The shell demos: ?part=workbench (studio and IDE), ?part=simple (playground), ?part=lesson (Learn) and
// ?part=page (a full page in the shell; &sidebar=0 drops the sidebar). They share an in-memory adapter that answers
// any query with the sample after 300 ms.
//   &phonetabs=1    workbench only: on a phone the shell shows Query, Graph, Table, Data and Tools one at a time,
//                   with the IDE's status counts (nodes, relationships)
//   &sheet=1         with &phonetabs=1: start on Graph with Richard's node card open as a sheet
//   &run=1           run the first tab's query on load
//   &select=<id>     start with that node selected
//   &drawer=1        simple only: open the results drawer
//   &inspectortabs=N workbench only: N inspector tabs (5 or 6, as the IDE's), more than the column is wide

const params = new URLSearchParams(location.search);
const RUN_ON_LOAD = params.get("run") === "1";
const PHONE_TABS = params.get("phonetabs") === "1";
const SHEET = PHONE_TABS && params.get("sheet") === "1";
// &compare=1: a Compare menu in the editor whose item shows the Table tab, as the IDE's does
const COMPARE = PHONE_TABS && params.get("compare") === "1";
const START_SELECTION = params.get("select");
const IDE_TABS = params.has("inspectortabs")
  ? ["Transaction", "Stats", "Import", "Vector", "Schema"]
      .slice(0, Number(params.get("inspectortabs")) - 1)
      .map((name) => ({ id: name.toLowerCase(), name, content: <p>{name}</p> }))
  : undefined;
const ANSWER_MS = 300;

/** The demo's adapter: whatever the query and language, the sample comes back after 300 ms (&one=1: one company). */
const memoryAdapter: { run(query: string, language: LanguageId): Promise<QueryResult> } = {
  run() {
    return new Promise((resolve) => setTimeout(() => resolve(params.has("one") ? oneResult() : workbenchResult()), ANSWER_MS));
  },
};

interface TabState extends QueryTab {
  query: string;
  result: QueryResult | null;
  running: boolean;
}

const FIRST_QUERY = [
  "MATCH (p:Person {name: 'Richard'})-[:KNOWS]->(f)",
  "OPTIONAL MATCH (f)-[w:WORKS_AT]->(c:Company)",
  "RETURN p, f, w, c LIMIT 50",
].join("\n");

const START_TABS: TabState[] = [
  { id: "t1", name: "friends of Richard", language: "gql", query: FIRST_QUERY, result: null, running: false },
  {
    id: "t2",
    name: "AIs and their builders",
    language: "cypher",
    query: "MATCH (p:Person)-[r:BUILT|OWNS]->(a:AI)\nRETURN p.name, type(r), a.name",
    result: null,
    running: false,
  },
];

const languageName = (id: LanguageId) => LANGUAGES.find((l) => l.id === id)?.name ?? id;

function countLine(result: QueryResult | null): string | null {
  if (!result) return null;
  return `${result.nodes.length.toLocaleString("en")} nodes · ${result.edges.length.toLocaleString("en")} edges`;
}

/** Query tabs with a result each, run through the adapter. */
function useTabs() {
  const [tabs, setTabs] = useState<TabState[]>(START_TABS);
  const [activeId, setActiveId] = useState("t1");
  const [history, setHistory] = useState<string[]>([
    "MATCH (c:Company)<-[:WORKS_AT]-(p) RETURN c, count(p)",
    "INSERT (:Person {name: 'Richard', role: 'CEO'})",
  ]);
  const next = useRef(3);
  const active = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const update = useCallback((id: string, change: Partial<TabState>) => {
    setTabs((all) => all.map((t) => (t.id === id ? { ...t, ...change } : t)));
  }, []);

  const run = useCallback(
    (tab: TabState) => {
      update(tab.id, { running: true });
      window.__gu = { ...window.__gu, query: tab.query };
      setHistory((h) => [tab.query.split("\n")[0], ...h.filter((q) => q !== tab.query.split("\n")[0])].slice(0, 6));
      void memoryAdapter.run(tab.query, tab.language).then((result) => update(tab.id, { result, running: false }));
    },
    [update],
  );

  const add = () => {
    const id = `t${next.current++}`;
    setTabs((all) => [...all, { id, name: `query ${all.length + 1}`, language: "gql", query: "", result: null, running: false }]);
    setActiveId(id);
  };

  const close = (id: string) => {
    const index = tabs.findIndex((t) => t.id === id);
    const rest = tabs.filter((t) => t.id !== id);
    if (rest.length === 0) {
      const fresh: TabState = { id: `t${next.current++}`, name: "query 1", language: "gql", query: "", result: null, running: false };
      setTabs([fresh]);
      setActiveId(fresh.id);
      return;
    }
    setTabs(rest);
    if (id === activeId) setActiveId(rest[Math.min(index, rest.length - 1)].id);
  };

  return { tabs, active, activeId, setActiveId, update, run, add, close, history };
}

const byName = (a: { name: string }, b: { name: string }) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/** The schema of the last result: its labels and relationship types with their counts, largest first. */
function Schema({ result }: { result: QueryResult | null }) {
  const { labels, edgeTypes } = useMemo(() => {
    if (!result) return { labels: [], edgeTypes: [] };
    // Each node once, however many rows repeat it, as the graph counts them
    const nodes = new Map(result.nodes.map((n) => [n.id, n]));
    const entries = (counts: Map<string, number>) =>
      [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || byName(a, b));
    return {
      labels: entries(countBy(nodes.values(), (n) => categoryOf(n) ?? undefined)),
      edgeTypes: entries(countBy(result.edges, (e) => e.type)),
    };
  }, [result]);
  return (
    <SidebarSection title="Schema" plain>
      <SchemaList labels={labels} edgeTypes={edgeTypes} />
    </SidebarSection>
  );
}

const WORKBENCH_SHORTCUTS: Shortcut[] = [
  { keys: ["Ctrl", "Enter"], action: "Run the query" },
  { keys: ["?"], action: "Show keyboard shortcuts" },
  { keys: ["Delete"], action: "Close the focused query tab" },
  { keys: ["←", "→"], action: "Move between query tabs" },
];

function ServerRows() {
  return (
    <dl className="demo-kv">
      <div>
        <dt>Status</dt>
        <dd>
          <StatusItem tone="ok">Connected</StatusItem>
        </dd>
      </div>
      <div>
        <dt>Engine</dt>
        <dd className="demo-mono">0.6.2</dd>
      </div>
      <div>
        <dt>Storage</dt>
        <dd className="demo-mono">in memory</dd>
      </div>
      <div>
        <dt>Uptime</dt>
        <dd className="demo-mono">3 h 12 m</dd>
      </div>
    </dl>
  );
}

const DATABASES: [string, string][] = [["silicon-valley", "34 n · 67 e"], ["airline-routes", "10 n · 18 e"], ["papers", "31 n · 52 e"]];

function Databases({ title = "Databases", onManage }: { title?: string; onManage?(): void }) {
  const [db, setDb] = useState("silicon-valley");
  return (
    <SidebarSection title={title}>
      {DATABASES.map(([name, meta]) => (
        <SidebarItem key={name} label={name} meta={meta} active={name === db} onClick={() => setDb(name)} />
      ))}
      {onManage ? <SidebarItem label="Manage databases" onClick={onManage} /> : null}
    </SidebarSection>
  );
}

/** The workbench's own page: the work areas stay mounted behind it, so Back finds the graph as it was. */
function DatabasesPage({ onBack }: { onBack(): void }) {
  return (
    <Page title="Databases" meta="3 databases on this server" actions={<Button onClick={onBack}>Back to the query</Button>}>
      <p>Pick a database in the sidebar, or go back to the query.</p>
    </Page>
  );
}

function History({ entries }: { entries: string[] }) {
  return (
    <SidebarSection title="History" plain>
      {entries.map((q) => (
        <p className="demo-history" key={q} title={q}>
          <b>{q.split(" ")[0]}</b> {q.slice(q.indexOf(" ") + 1)}
        </p>
      ))}
    </SidebarSection>
  );
}

/** The graph, or another view of the result, with the floating view switch. */
function MainArea({ result, running, view, onView, selected, onSelect }: {
  result: QueryResult | null;
  running: boolean;
  view: MainView;
  /** Shows the view switch when given. */
  onView?(view: MainView): void;
  selected: string | null;
  onSelect(id: string | null): void;
}) {
  let body: ReactNode;
  if (view === "graph" || !result || running) {
    body = (
      <GraphView
        result={result}
        running={running}
        selectedId={selected}
        onSelect={onSelect}
        onReady={(api) => {
          window.__gu = { ...window.__gu, graph: api?.graph, sigma: api?.sigma, settled: api?.settled };
        }}
      />
    );
  } else if (view === "table") {
    // The results panel is hidden in this view, so the copies sit here
    body = (
      <>
        <ResultsTable result={result} onSelect={onSelect} />
        <div className="demo-main-copy">
          <CopyResults result={result} />
        </div>
      </>
    );
  } else if (view === "json") {
    body = <JsonView value={{ columns: result.columns, rows: result.rows }} total={result.rows.length} />;
  } else {
    body = <PlanView plan={result.plan} />;
  }
  return (
    <div className={`demo-main demo-main-${view}`}>
      {/* First in the DOM, so Tab reaches it before the view it switches; CSS places it */}
      {onView ? <ViewSwitch value={view} onChange={onView} /> : null}
      {body}
    </div>
  );
}

function resultsArea(result: QueryResult | null, running: boolean, onSelect: (id: string) => void, hidden = false, collapsible = true): ReactNode {
  // A node cell selects its node, so the keyboard reaches the inspector without the graph. Hidden while the main area
  // shows the table: only the warnings line stays, and the shell's row is as tall as that
  if (result && !running) return <ResultsPanel result={result} onSelect={onSelect} hidden={hidden} collapsible={collapsible} />;
  return <StateNote kind={running ? "running" : "empty"} />;
}

function useSelection() {
  const [selected, setSelected] = useState<string | null>(START_SELECTION);
  const select = useCallback((id: string | null) => {
    setSelected(id);
    window.__gu = { ...window.__gu, selected: id };
  }, []);
  useEffect(() => {
    window.__gu = { ...window.__gu, selected: START_SELECTION };
  }, []);
  return [selected, select] as const;
}

function useRunOnLoad(run: () => void) {
  const done = useRef(false);
  useEffect(() => {
    if (!RUN_ON_LOAD || done.current) return;
    done.current = true;
    run();
  }, [run]);
}

export function WorkbenchDemo() {
  const { tabs, active, activeId, setActiveId, update, run, add, close, history } = useTabs();
  const [selected, select] = useSelection();
  const [view, setView] = useState<MainView>("graph");
  // &page=databases opens on the page, so the graph lays out before it was ever shown
  const [page, setPage] = useState(params.get("page") === "databases");
  const runActive = useCallback(() => run(active), [run, active]);
  useRunOnLoad(runActive);
  const { result, running } = active;
  const [phoneTab, setPhoneTab] = useState(SHEET ? "graph" : "query");
  const [sheet, setSheet] = useState(SHEET);
  const richard = sheet && result && !running ? result.nodes.find((n) => n.id === "richard") : undefined;
  const phoneTabs = PHONE_TABS
    ? {
        active: phoneTab,
        onChange: setPhoneTab,
        tabs: [
          { id: "query", name: "Query", content: (
            <QueryEditor
              value={active.query}
              onChange={(query) => update(active.id, { query })}
              language={active.language}
              onLanguageChange={(language) => update(active.id, { language })}
              onRun={runActive}
              onExplain={() => {}}
              onSave={() => {}}
              running={running}
              database="silicon-valley"
              actions={COMPARE ? (
                <Menu onAction={() => setPhoneTab("table")}>
                  <MenuButton>Compare</MenuButton>
                  <MenuPopup align="end">
                    <MenuItem value="current">Compare this query</MenuItem>
                  </MenuPopup>
                </Menu>
              ) : undefined}
            />
          ) },
          { id: "graph", name: "Graph", content: (
            <>
              <MainArea result={result} running={running} view={view} onView={setView} selected={selected} onSelect={select} />
              {richard ? (
                <NodePopover sheet node={richard} pinned={false} onExpand={() => {}} onOpenProperties={() => {}} onClose={() => setSheet(false)} />
              ) : null}
            </>
          ) },
          // Alone in its tab: collapsing it would leave an empty view
          { id: "table", name: "Table", count: result?.rows.length, countLabel: "rows", content: resultsArea(result, running, select, false, false) },
          { id: "data", name: "Data", content: <Schema result={result} /> },
          { id: "tools", name: "Tools", content: <Inspector result={result} selectedId={selected} onSelect={select} /> },
        ],
      }
    : undefined;

  return (
    <AppShell
      variant="workbench"
      phoneTabs={phoneTabs}
      page={page ? <DatabasesPage onBack={() => setPage(false)} /> : undefined}
      top={
        <TopBar
          appName="Grafeo Studio"
          version="0.6.2"
          tabs={<QueryTabs tabs={tabs} activeId={activeId} onSelect={setActiveId} onClose={close} onAdd={add} onRename={(id, name) => update(id, { name })} />}
          help={<ShortcutHelp shortcuts={WORKBENCH_SHORTCUTS} />}
        />
      }
      sidebar={
        <Sidebar>
          <SidebarSection title="Server" plain>
            <ServerRows />
          </SidebarSection>
          <Databases onManage={() => setPage(true)} />
          <Schema result={result} />
          <History entries={history} />
        </Sidebar>
      }
      editor={
        <QueryEditor
          value={active.query}
          onChange={(query) => update(active.id, { query })}
          language={active.language}
          onLanguageChange={(language) => update(active.id, { language })}
          onRun={runActive}
          onExplain={() => {}}
          onSave={() => {}}
          running={running}
          database="silicon-valley"
        />
      }
      main={<MainArea result={result} running={running} view={view} onView={setView} selected={selected} onSelect={select} />}
      inspector={<Inspector result={result} selectedId={selected} onSelect={select} tabs={IDE_TABS} propertiesName={IDE_TABS && "Properties"} />}
      inspectorOpen={selected !== null && result !== null && !running}
      onInspectorClose={() => select(null)}
      // The results panel hides while the main area itself shows the table
      results={resultsArea(result, running, select, view === "table")}
      status={
        <StatusBar
          start={
            <>
              {running ? <StatusItem>Running…</StatusItem> : <StatusItem tone="ok">Ready</StatusItem>}
              <StatusItem>{languageName(active.language)}</StatusItem>
              <StatusItem>LPG</StatusItem>
            </>
          }
          end={
            <>
              {PHONE_TABS && result ? (
                <>
                  <StatusItem>{`${result.nodes.length} nodes`}</StatusItem>
                  <StatusItem>{`${result.edges.length} relationships`}</StatusItem>
                </>
              ) : countLine(result) ? (
                <StatusItem>{countLine(result)}</StatusItem>
              ) : null}
              <StatusItem>in memory</StatusItem>
            </>
          }
        />
      }
    />
  );
}

export function SimpleDemo() {
  const { active, update, run } = useTabs();
  const [selected, select] = useSelection();
  const runActive = useCallback(() => run(active), [run, active]);
  useRunOnLoad(runActive);
  const { result, running } = active;
  const [drawer, setDrawer] = useState(params.get("drawer") === "1");
  // The drawer opens by itself for a result without a graph
  const resultsOpen = drawer || (result !== null && !running && result.nodes.length === 0);

  return (
    <AppShell
      variant="simple"
      top={<TopBar appName="Grafeo Playground" actions={
        <button type="button" className="demo-text-button" aria-pressed={drawer} onClick={() => setDrawer((d) => !d)}>
          Results
        </button>
      } />}
      sidebar={
        <Sidebar>
          <Databases title="Datasets" />
          <Schema result={result} />
        </Sidebar>
      }
      editor={
        <QueryEditor
          value={active.query}
          onChange={(query) => update(active.id, { query })}
          language={active.language}
          onLanguageChange={(language) => update(active.id, { language })}
          onRun={runActive}
          running={running}
        />
      }
      main={<MainArea result={result} running={running} view="graph" selected={selected} onSelect={select} />}
      results={resultsArea(result, running, select)}
      resultsOpen={resultsOpen}
      status={
        <StatusBar
          start={running ? <StatusItem>Running…</StatusItem> : <StatusItem tone="ok">Ready</StatusItem>}
          end={countLine(result) ? <StatusItem>{countLine(result)}</StatusItem> : null}
        />
      }
    />
  );
}

export function LessonDemo() {
  const { active, update, run } = useTabs();
  const [selected, select] = useSelection();
  const runActive = useCallback(() => run(active), [run, active]);
  useRunOnLoad(runActive);
  const { result, running } = active;

  return (
    <AppShell
      variant="lesson"
      top={<TopBar appName="Grafeo Learn" />}
      lessonHeader={
        <div className="demo-lesson-header">
          <span className="gu-eyebrow">Lesson 2 of 6</span>
          <h1>Following relationships</h1>
          <span className="demo-spacer" />
          <button type="button" className="demo-text-button">Previous</button>
          <button type="button" className="demo-text-button">Next</button>
        </div>
      }
      lessonPanel={
        <article className="demo-lesson">
          <p>
            A pattern in <code>MATCH</code> reads like a drawing of the graph: nodes in round brackets, relationships
            in square brackets, and an arrow for the direction.
          </p>
          <p>
            The query on the right starts at Richard, follows each <code>KNOWS</code> relationship to a friend, and
            then looks for the company that friend works at.
          </p>
          <p>
            <code>OPTIONAL MATCH</code> keeps a friend in the result even without a company. Run the query, then click
            a node to see its properties.
          </p>
        </article>
      }
      editor={
        <QueryEditor value={active.query} onChange={(query) => update(active.id, { query })} language={active.language} onRun={runActive} running={running} />
      }
      main={<MainArea result={result} running={running} view="graph" selected={selected} onSelect={select} />}
      status={
        <StatusBar
          start={running ? <StatusItem>Running…</StatusItem> : <StatusItem tone="ok">Ready</StatusItem>}
          end={countLine(result) ? <StatusItem>{countLine(result)}</StatusItem> : null}
        />
      }
    />
  );
}

export function PageDemo() {
  const withSidebar = params.get("sidebar") !== "0";
  return (
    <AppShell
      variant="workbench"
      top={<TopBar appName="Grafeo Studio" version="0.6.2" />}
      sidebar={
        withSidebar ? (
          <Sidebar>
            <Databases />
          </Sidebar>
        ) : undefined
      }
      page={
        <div className="demo-page">
          <h1>Databases</h1>
          <p>Three databases on this server.</p>
        </div>
      }
      status={<StatusBar start={<StatusItem tone="ok">Ready</StatusItem>} end={<StatusItem>in memory</StatusItem>} />}
    />
  );
}
