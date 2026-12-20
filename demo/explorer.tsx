import { useEffect, useRef, useState } from "react";
import {
  AppShell, Button, GraphMenu, GraphStage, Inspector, NodePopover, Page, QueryEditor, ResultsTable, SelectionBar, SelectionTable,
  ShortcutHelp, Sidebar, SidebarSection, StatusBar, StatusItem, TopBar, ViewSwitch, selectedText,
  useStageShortcuts, useWorkingSet, type Dimension, type GraphTarget, type LanguageId, type MainView, type QueryResult,
  type Selection,
} from "../src/index.js";
import { sampleResult } from "./sample.js";

// ?part=explorer: the Explorer parts in the workbench shell, on the sample. The working set on GraphStage (2D, 2.5D and
// 3D), the selection bar in the views' tools, the selection table as an Inspector tab, the Inspector's summary and a
// node's actions, the stage's keys in the help with its single-key switch, and the count in the status bar. A
// right-click on a node opens its menu (Expand), a double click its card. Expand answers after 300 ms with three new
// people around each node (nothing new the second time); Query writes the ids into the editor; Run runs the sample again.
//   &dimension=2.5d|3d   start in that dimension
//   &slow=1              each expansion waits for window.__gu.answer()
// window.__gu: graph, sigma and settled (the 2D view), three (the 3D view), ws (the working set), expands (each onExpand's
// ids) and queries (each Query's selection).

/** Where the demo keeps the single-key switch, as an app keeps it under its own name. */
export const EXPLORER_KEYS = "grafeo-ui-demo:character-keys";

const params = new URLSearchParams(location.search);
const SLOW = params.get("slow") === "1";
const START: Dimension = params.get("dimension") === "3d" ? "3d" : params.get("dimension") === "2.5d" ? "2.5d" : "2d";
const QUERY = "MATCH (p:Person)-[r]->(n)\nRETURN p, r, n";

/** One hop from each node: three people who know it, the same three each time, so a second expand adds nothing. */
function neighbours(result: QueryResult | null, ids: string[]): QueryResult {
  const nodes = ids.flatMap((id) => {
    const node = result?.nodes.find((n) => n.id === id);
    return [...(node ? [node] : []), ...[1, 2, 3].map((k) => ({ id: `${id}~${k}`, labels: ["Person"], properties: { name: `${id} ${k}` } }))];
  });
  const edges = ids.flatMap((id) => [1, 2, 3].map((k) => ({ id: `${id}~${k}-knows`, type: "KNOWS", source: `${id}~${k}`, target: id, properties: {} })));
  return { columns: [], rows: [], nodes, edges };
}

function DatabasesPage({ onBack }: { onBack(): void }) {
  return (
    <Page title="Databases" meta="1 database on this server" actions={<Button onClick={onBack}>Back to the graph</Button>}>
      <p>The graph stays mounted behind this page, inert.</p>
    </Page>
  );
}

export function ExplorerDemo() {
  const [result, setResult] = useState<QueryResult | null>(sampleResult);
  const [query, setQuery] = useState(QUERY);
  const [language, setLanguage] = useState<LanguageId>("gql");
  const [view, setView] = useState<MainView>("graph");
  const [dimension, setDimension] = useState<Dimension>(START);
  const [inspectorTab, setInspectorTab] = useState("inspector");
  const [page, setPage] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const answers = useRef<(() => void)[]>([]);
  const ws = useWorkingSet(result, {
    stage,
    // The app's query against the database the result came from; here, made up
    onExpand: (ids) => {
      window.__gu?.expands?.push(ids);
      const shown = ws.result;
      return new Promise((resolve) => {
        const answer = () => resolve(neighbours(shown, ids));
        if (SLOW) answers.current.push(answer);
        else setTimeout(answer, 300);
      });
    },
    // A row of the table opens its item in the Inspector's own tab; Back returns to the table
    onOpen: (id) => setInspectorTab(id === null ? "selection" : "inspector"),
  });
  const keys = useStageShortcuts({ stage, enabled: view === "graph" && !page, dimension, workingSet: ws, characterKeys: EXPLORER_KEYS });
  const [menu, setMenu] = useState<{ target: GraphTarget & { kind: "node" }; point: { x: number; y: number } } | null>(null);
  const [card, setCard] = useState<{ id: string; anchor: { x: number; y: number } } | null>(null);
  const returnFocus = () => ws.apis().view?.focusTarget() ?? null;
  const querySelection = (selection: Selection) => {
    window.__gu?.queries?.push(selection);
    // The app writes the statement in its language; the package hands over the ids only
    setQuery(`MATCH (n) WHERE id(n) IN [${selection.nodes.map((id) => JSON.stringify(id)).join(", ")}]\nRETURN n`);
  };
  useEffect(() => {
    window.__gu = { ...window.__gu, expands: window.__gu?.expands ?? [], queries: window.__gu?.queries ?? [], answer: () => answers.current.shift()?.() };
  }, []);
  useEffect(() => {
    window.__gu = { ...window.__gu, ws };
  }, [ws]);

  const bar = <SelectionBar workingSet={ws} onQuerySelection={querySelection} />;
  const node = card ? ws.result?.nodes.find((n) => n.id === card.id) : undefined;
  return (
    <AppShell
      variant="workbench"
      page={page ? <DatabasesPage onBack={() => setPage(false)} /> : undefined}
      top={<TopBar appName="Grafeo Explorer" version="0.6.0" help={<ShortcutHelp shortcuts={[{ keys: ["Ctrl", "Enter"], action: "Run the query" }, ...keys.shortcuts]} characterKeys={EXPLORER_KEYS} />} />}
      sidebar={
        <Sidebar>
          <SidebarSection title="Server" plain>
            <Button size="sm" variant="ghost" onClick={() => setPage(true)}>
              Databases
            </Button>
          </SidebarSection>
        </Sidebar>
      }
      editor={<QueryEditor value={query} onChange={setQuery} language={language} onLanguageChange={setLanguage} onRun={() => setResult(sampleResult())} database="sample" />}
      main={
        <div className="demo-main">
          <ViewSwitch value={view} onChange={setView} />
          {/* The stage stays mounted under the table, as the Studio keeps it; the keys are off while the table shows */}
          <div ref={stage} className="demo-explorer-stage" tabIndex={-1}>
            <GraphStage
              result={ws.result}
              dimension={dimension}
              onDimensionChange={setDimension}
              view={{
                ...ws.view,
                ...keys.view,
                onReady: (api) => {
                  ws.view.onReady(api);
                  window.__gu = { ...window.__gu, graph: api?.graph, sigma: api?.sigma, settled: api?.settled };
                },
                tools: bar,
                onContextMenu: (target, point) => {
                  if (target.kind === "node") setMenu({ target: { kind: "node", id: target.id }, point });
                },
                onDoubleClick: (target) => {
                  const at = target.kind === "node" ? ws.apis().view?.screenOf(target.id) : null;
                  if (target.kind === "node" && at) setCard({ id: target.id, anchor: at });
                },
              }}
              view3d={{
                ...ws.view3d,
                ...keys.view3d,
                onReady: (api) => {
                  ws.view3d.onReady(api);
                  window.__gu = { ...window.__gu, three: api };
                },
                tools: bar,
              }}
            />
          </div>
          {view !== "graph" && ws.result ? (
            <div className="demo-explorer-over">
              <ResultsTable result={ws.result} />
            </div>
          ) : null}
          {menu ? (
            <GraphMenu
              target={menu.target}
              point={menu.point}
              canEdit={false}
              onAction={(action) => {
                if (action === "expand") void ws.expand([menu.target.id]);
              }}
              returnFocus={returnFocus}
              onClose={() => setMenu(null)}
            />
          ) : null}
          {card && node ? (
            <NodePopover
              node={node}
              anchor={card.anchor}
              pinned={ws.pinnedIds.includes(node.id)}
              onExpand={() => void ws.expand([node.id])}
              onFocusNode={ws.focus}
              onPin={ws.pin}
              onUnpin={() => ws.unpin(node.id)}
              onRemove={(id) => ws.remove([id])}
              returnFocus={returnFocus}
              onClose={() => setCard(null)}
            />
          ) : null}
        </div>
      }
      inspector={
        <Inspector
          {...ws.inspector}
          tab={inspectorTab}
          onTabChange={setInspectorTab}
          tabs={[{ id: "selection", name: "Selection", content: <SelectionTable workingSet={ws} onQuerySelection={querySelection} /> }]}
        />
      }
      inspectorOpen={ws.hasSelection}
      onInspectorClose={ws.clear}
      status={
        <StatusBar
          start={<StatusItem tone="ok">Ready</StatusItem>}
          end={
            <>
              {ws.hasSelection ? <StatusItem>{selectedText(ws.selection.nodes.length)}</StatusItem> : null}
              <StatusItem>{`${ws.result?.nodes.length ?? 0} nodes`}</StatusItem>
            </>
          }
        />
      }
    />
  );
}

