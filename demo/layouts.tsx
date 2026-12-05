// ?part=layouts: layouts side by side in the real graph view, on the same stage and under the same 3 s cap, one after
// another so no run takes CPU from another. Under each: its numbers, as drawn.
//   &views=classic,tree,radial,balloon,layered   which views, in order (default classic,multilevel)
//   &graph=lab-tree, tree-100, dag-500, folders-grafeo-ui-src …     which graph (links on the page)
import { useEffect, useRef, useState } from "react";
import { GraphView, type LayoutName, type QueryResult } from "../src/index.js";
import { GRAPHS } from "./graphs.js";
import { engineErrors, measure, type Numbers } from "./measure.js";

/** A view on the page: a kosmeo layout. */
interface View {
  key: string;
  name: string;
  layout: LayoutName;
}

function viewOf(key: string): View {
  return { key, name: `kosmeo ${key}`, layout: key as LayoutName };
}

const viewsParam = new URLSearchParams(location.search).get("views");
const VIEWS = (viewsParam ?? "classic,multilevel").split(",").filter(Boolean).map(viewOf);

/** `startedAt`: when this column's turn came, before its view lays out (its api can come after the layout is done). */
function Column({ result, view, run, startedAt, onDone }: { result: QueryResult; view: View; run: boolean; startedAt: number; onDone: () => void }) {
  const [numbers, setNumbers] = useState<(Numbers & { fellBack: string | null }) | null>(null);
  const begun = useRef(0);
  const measured = useRef(false);
  return (
    <figure className="demo-layouts-column">
      <figcaption>{view.name}</figcaption>
      <div className="demo-layouts-stage">
        {run ? (
          <GraphView
            result={result}
            layout={view.layout}
            onReady={(api) => {
              if (!api || measured.current) return;
              measured.current = true;
              begun.current = startedAt;
              void measure(api, begun.current).then((n) => {
                if (!n) return;
                setNumbers({ ...n, fellBack: engineErrors.last });
                engineErrors.last = null;
                onDone();
              });
            }}
          />
        ) : null}
      </div>
      <dl className="demo-layouts-numbers" data-layout-numbers={view.key}>
        {numbers ? (
          <>
            {numbers.fellBack ? (
              <>
                <dt>Fell back</dt>
                <dd>{numbers.fellBack}</dd>
              </>
            ) : null}
            <dt>Time</dt>
            <dd>{numbers.ms} ms</dd>
            <dt>Crossings</dt>
            <dd>{numbers.crossings ?? "in the ladder report"}</dd>
            <dt>Overlaps</dt>
            <dd>{numbers.overlaps ?? "in the ladder report"}</dd>
            <dt>Node hits</dt>
            <dd>{numbers.hits ?? "in the ladder report"}</dd>
            <dt>Median edge</dt>
            <dd>{numbers.edgePx} px</dd>
            <dt>Width × height</dt>
            <dd>
              {numbers.width} × {numbers.height} px
            </dd>
          </>
        ) : (
          <dd>{run ? "Laying out" : "Waiting for the view before it"}</dd>
        )}
      </dl>
    </figure>
  );
}

export function LayoutsPart() {
  const key = new URLSearchParams(location.search).get("graph") ?? "sample";
  const graph = GRAPHS.find((g) => g.key === key) ?? GRAPHS[0];
  const [result] = useState(graph.make);
  // The views run one at a time: the next starts when the one before it is measured
  const [running, setRunning] = useState(0);
  const [startedAt, setStartedAt] = useState(() => performance.now());
  useEffect(() => {
    window.__gu = { ...window.__gu, layoutsDone: running >= VIEWS.length };
  }, [running]);
  const views = viewsParam ? `&views=${viewsParam}` : "";
  return (
    <div className="demo-layouts">
      <nav className="demo-layouts-graphs" aria-label="Graphs">
        {GRAPHS.map((g) => (
          <a key={g.key} href={`?part=layouts&graph=${g.key}${views}`} aria-current={g.key === graph.key ? "page" : undefined}>
            {g.name}
          </a>
        ))}
      </nav>
      <h1>
        {graph.name}: {result.nodes.length.toLocaleString("en")} nodes, {result.edges.length.toLocaleString("en")} edges
      </h1>
      <div className="demo-layouts-row">
        {VIEWS.map((view, i) => (
          <Column
            key={view.key}
            result={result}
            view={view}
            run={i <= running}
            startedAt={startedAt}
            onDone={() => {
              setStartedAt(performance.now());
              setRunning((r) => Math.max(r, i + 1));
            }}
          />
        ))}
      </div>
    </div>
  );
}
