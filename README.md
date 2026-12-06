# @grafeo-db/ui

React parts for the Grafeo apps: the workbench shell, the query editor, the graph view in 2D and 3D, results, the inspector, label styling, the IDE panels and full-page screens. Every part follows the Grafeo design in dark and light, from one set of design tokens. In both themes its text passes WCAG AA contrast (4.5:1).

<picture>
  <source media="(prefers-color-scheme: light)" srcset="https://cdn.jsdelivr.net/npm/@grafeo-db/ui@0.4.0/docs/workbench-light.png">
  <img alt="The Grafeo workbench: query tabs, a sidebar with databases and schema, the query editor, a graph of people and companies, the inspector and the results table" src="https://cdn.jsdelivr.net/npm/@grafeo-db/ui@0.4.0/docs/workbench-dark.png">
</picture>

## Install

```sh
npm install @grafeo-db/ui react react-dom
```

React 19 is a peer dependency. The package is ESM only and ships its TypeScript types.

## Use

Import the stylesheet once, then compose the parts. The app owns the data: an adapter maps the backend's answer to a `QueryResult`, and the parts draw it.

```tsx
import "@grafeo-db/ui/style.css";
import { useState } from "react";
import {
  AppShell, CategoryProvider, GraphView, Inspector, QueryEditor, ResultsPanel, ShortcutHelp, StateNote,
  StatusBar, StatusItem, ThemeProvider, TopBar, type LanguageId, type QueryResult, type Refusal,
} from "@grafeo-db/ui";

// The backend's answer, as one server might send it. A row cell that is a node or an edge repeats the
// object from `nodes` or `edges`.
interface Answer {
  columns: string[];
  rows: unknown[][];
  nodes: { id: number; labels: string[]; properties: Record<string, unknown> }[];
  edges: { id: number; type: string; from: number; to: number; properties: Record<string, unknown> }[];
  elapsed_ms: number;
}

// The adapter: the backend's answer in, a QueryResult out
function toResult(answer: Answer): QueryResult {
  const nodes = new Map(
    answer.nodes.map((n) => [n.id, { id: String(n.id), labels: n.labels, properties: n.properties }]),
  );
  const edges = new Map(
    answer.edges.map((e) => [
      e.id,
      { id: String(e.id), type: e.type, source: String(e.from), target: String(e.to), properties: e.properties },
    ]),
  );
  // Row cells go through the same lookup, so the table draws a node as a node and an edge as an edge
  const cell = (value: unknown): unknown => {
    if (typeof value !== "object" || value === null || !("id" in value)) return value;
    const id = value.id as number;
    if ("labels" in value) return nodes.get(id) ?? value;
    if ("type" in value) return edges.get(id) ?? value;
    return value;
  };
  return {
    columns: answer.columns,
    rows: answer.rows.map((row) => row.map(cell)),
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    timeMs: answer.elapsed_ms,
  };
}

const SHORTCUTS = [
  { keys: ["Ctrl", "Enter"], action: "Run the query" },
  { keys: ["?"], action: "Show keyboard shortcuts" },
];

export function Workbench() {
  const [query, setQuery] = useState("MATCH (p:Person)-[:KNOWS]->(f) RETURN p, f");
  const [language, setLanguage] = useState<LanguageId>("gql");
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState<Refusal | undefined>();
  const [running, setRunning] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setError(null);
    setRefused(undefined);
    try {
      const response = await fetch("/query", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, language }),
      });
      if (response.ok) {
        setResult(toResult(await response.json()));
        return;
      }
      // A failed or refused request drops the old result, so nothing stale stays on screen
      setResult(null);
      setSelected(null);
      // A refused request is never shown as an empty result
      if (response.status === 401) setRefused("unauthenticated");
      else if (response.status === 403) setRefused("forbidden");
      else setError(await response.text());
    } catch (failure) {
      // The request never got an answer: the network, or an answer that is not JSON
      setResult(null);
      setSelected(null);
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setRunning(false);
    }
  }

  return (
    <ThemeProvider>
      <CategoryProvider>
        <AppShell
          variant="workbench"
          top={<TopBar appName="My graph app" help={<ShortcutHelp shortcuts={SHORTCUTS} />} />}
          editor={
            <QueryEditor
              value={query}
              onChange={setQuery}
              language={language}
              onLanguageChange={setLanguage}
              onRun={run}
              running={running}
            />
          }
          main={
            <GraphView
              result={result}
              running={running}
              error={error}
              refused={refused}
              selectedId={selected}
              onSelect={setSelected}
            />
          }
          inspector={<Inspector result={result} selectedId={selected} onSelect={setSelected} />}
          results={
            refused ? <StateNote kind={refused} />
              : result ? <ResultsPanel result={result} onSelect={setSelected} />
              : <StateNote kind={running ? "running" : "empty"} />
          }
          status={<StatusBar start={<StatusItem tone="ok">Ready</StatusItem>} />}
        />
      </CategoryProvider>
    </ThemeProvider>
  );
}
```

`AppShell` fills its parent, so give the parent the viewport (`html, body, #root { height: 100%; margin: 0 }`). Parts used outside `AppShell` need an ancestor with the `gu-root` class, which sets the fonts and the box model. An app's own markup can use these classes too, which keep their names: `gu-input` (a text field or select in the package's look), `gu-input-sm` (with `gu-input`: the small button's 24px height and font), `gu-eyebrow` (the small uppercase heading), `gu-sr-only` (text for screen readers only) and `gu-float` (a floating control over the graph, which the keyboard cursor pans clear of). `style.css` hides every element with the `hidden` attribute (`display: none !important`), in the parts and outside them.

The interactive parts (tabs, menus, popovers, toggles, the warnings list, the legend fold and the toast) run on [UI SDK](https://ui-sdk.dev), which npm installs with this package. It adds a few rules in the `ui-sdk` cascade layer, which `style.css` declares first; an app with cascade layers of its own (Tailwind) declares `@layer ui-sdk;` first in its global stylesheet too.

## Parts

| Part | What it does |
| --- | --- |
| `AppShell`, `TopBar`, `QueryTabs`, `Sidebar`, `StatusBar`, `Fold` | The shell in three shapes: `workbench` (studio, IDE), `simple` (playground) and `lesson`. Areas resize by drag or keyboard; below 900px the sidebar and inspector become drawers. A `page` shows in place of the work areas, which stay mounted, so a visit keeps the graph, the editor and the panel sizes as they were. With `onRename`, F2 or a double-click renames a query tab. With `phoneTabs`, a phone (`PHONE_QUERY`, read with `usePhone()`) shows one view at a time in `PhoneTabs` (a tab shown while focus was in the one that hides takes focus at its `initialFocus()`, else its panel; a tab's `count`, such as the table's rows, shows after its name, and `countLabel` gives screen readers its unit, "Table, 13 rows"); below `NARROW_QUERY` (read with `useNarrow()`) the sidebar and inspector are drawers. The shell root sets `--gu-shell-top-height`, `--gu-shell-status-height` and, on a phone, `--gu-shell-tabs-height`, for parts that sit above the bars; a shell at phone width also sets `--gu-shell-bottom` (its phone tabs, if any, plus status bar) on the page root, for a part outside it such as the toast. The status bar never cuts the `end` items (counts); a `start` text item, which can be cut, carries its full text as its title. `TopBar`'s `href` makes the Grafeo mark and the app name one link, such as home, named by the app. `Fold` folds a group under its eyebrow, such as a list of procedures in a section. `SidebarItem` takes `disabled` (still focusable, with `disabledReason` read as its description and shown after its label as its tooltip, on a press too); `SidebarList` is the section's item list, for more lists inside a `plain` section, and `SidebarGroup` a group in one under its own eyebrow heading, 12px after the last. |
| `QueryEditor` | CodeMirror 6 with GQL, Cypher, Gremlin, GraphQL, SPARQL and SQL/PGQ. Ctrl+Enter or Cmd+Enter runs. Its toolbar holds the language picker (the `languages` given, in their order) and Run, plus Explain and Save when `onExplain` and `onSave` are given; `actions` puts controls of the app's own at its end, wrapping under it on a narrow editor. In a phone tab the editor fills the tab, also inside an app's own wrapper when that wrapper is a flex column. |
| `GraphView`, `Legend`, `ZoomControls`, `ViewSwitch` | Sigma (WebGL) with a kosmeo layout (classic by default, in a worker), a circular or random one, or `layout="given"`: each node at its `position`, with no layout run (`layoutPositions(result, preset, options)` lays a result out with kosmeo once and resolves to each node's position by id, for an app that places a graph itself). With `viewBox` the positions are that box's (y down, as in SVG) and the graph draws as an SVG with that `viewBox` does: the box fills the stage, and node sizes, rings and edges (the home page's strokes: rings 1.5 units, lit rings 2.2, edges 1, lit edges 2) and captions (11 units but never under 11 px, 4 units past each node, every one on the right) scale with the box and the zoom. Nodes are coloured by label, sized by degree and keep their colour across queries; a label's style can draw its nodes as squares or diamonds (`shape`, in 2D; the 3D view draws spheres). Selection or hover lights a node's relationships and dims the rest. `match` (node and edge ids, such as what a query matched; list an edge's two nodes with it) keeps those lit, their edges at 2px in `litTone` (`"highlight"` or `"spark"`), and fades the rest to 18%, never the keyboard cursor or the selection; a match of no nodes and no edges is no match. With a `highlight` too, the text search still dims what it does not match. The look has four options, all defaulting to the spec look: `stage` (`"background"` or `"surface"`), `labelFont` (`"mono"` or `"sans"`, read when the renderer starts), `edgeTone(type)` (`"input"`, 3:1 on the stage, or `"edge-strong"`, 4.5:1, per relationship type; keep it stable; the deprecated `"border-strong"` draws as `"input"`) and `arrows` (default true). With `onSelect`, a click or a tap on a relationship selects it as a click on a node does, with the edge's id (keep node and edge ids apart, as with an `e:` prefix), and `selectedId` may be a relationship, drawn 2px and lit with its two ends; on a phone it pans clear of a drawer by its middle. A line picks 13px on each side for every pointer, a target of about 27px for a 1px hairline (WCAG 2.5.8), the pointer shows a hand over it, and a node drawn over a relationship takes the click. Picking draws every relationship into Sigma's picking buffer each frame: nothing measurable on a GPU, but under software rendering a pan's slow frames take 100 ms at 3,000 relationships and about twice as long at 5,000 (167 ms, against 83 ms without picking). So a view with `onSelect` alone picks relationships up to `EDGE_PICKING_MAX` (3,000) of them; above it the keyboard cursor reaches every relationship, and the results table those a query returns as values; a view with `onContextMenu` or `onDoubleClick` picks at any size. With `onSelectMany`, Shift+click, or Shift+Enter on the cursor node, adds a node to the selection (the box-selected nodes and the selected node) or takes it out; the single selected node joins them through `onSelect(null)`. Shift+click on a relationship does nothing. The fitted camera and the caption placement leave out what a drawer covers at the stage's bottom, keeping Sigma's padding above it (a drawer that opens, folds or resizes fits the graph again while nothing is selected and the camera is where the last fit put it, and a graph of one node, one point, or one row or column is centred in what shows), and the fit places captions as the placement does, making room for one that would only fit past the stage's edge while the graph keeps at least 85% of its size without captions (past that the widest give way and stay hidden), so no caption is cut at the stage's edge, under a float or under a drawer; the framed `viewBox` path keeps its box. A small graph is drawn at no more than 3 px per layout unit, centred, rather than stretched across the stage; `fitNatural={false}` stretches it as before (given positions always fit). With kosmeo's classic in 2D and no `hide`, the graph follows a dragged node, while the layout runs and once it is done: the nodes up to 3 hops away move with it and the rest stay where they are; elsewhere the node moves alone. A dropped node stays pinned, and `unpin(id)` frees it, the graph settling around it. Box select, pinning by drag, a highlight, hidden categories, connecting two nodes and the target of a right-click or double click are props; an expanded graph keeps its place around `anchorId`. With a highlight and a selection, the highlight decides what dims and the selection keeps its ring. `onReady` hands out `focusTarget()`, the graph canvas (a group named "Graph canvas") to return focus to, and the same `sigma` for every result of a mounted view: tell results apart by `graph`, and remove a listener added to `sigma` on `onReady(null)`. It also hands out `screenOf(id)` (a node's place in window pixels, for an app's own card or float), `layoutState()` (`"running"`, `"held"` behind the layout note, or `"done"`), `settled()` (the layout done, the camera fitted and still; it waits for a page in view, and rejects with an Error named `"GraphViewGone"` when that result's view goes) and `unpin(id)` for a pin the view keeps itself (not one given through `pinnedIds`). From the keyboard: Tab reaches the canvas, the arrow keys move a cursor between nodes (Home and End: first and last), R and Shift+R step it through the node's relationships (in the result order, read as "WORKS_AT, Richard Hendricks to Pied Piper, relationship 1 of 3", or "Richard has no relationships shown."; R first starts the cursor where an arrow would), Enter selects the node or relationship, Shift+F10 or the menu key opens `onContextMenu` for it, Escape goes back from a relationship to its node and then clears the cursor; a cursor node off screen or under a floating control pans into view, and a status named "Graph cursor" reads it out. The canvas is described as a graph, with its keys, to assistive technology. `tools` puts controls of the app's own (a Find field, a layout choice) in a float at the top right, under the view switch on a stage up to 600px wide; captions, the keyboard cursor and the fitted camera keep clear of it, and the legend and Box select keep below it and the note. Above 600px the tools share the top row with the view switch, so keep them narrower than the stage less the switch and 36px (about 290px beside the four-view switch at 601px). On a stage whose height above a drawer is under about 200px, the zoom column can meet the tools, and a caption can sit under a control the app lays over the graph (such as a `ViewSwitch` outside the view), which the fit and the placement do not know of. The legend's hide toggles keep the name `Hide <name>` and carry the state in `aria-pressed`; with `onLegendFoldChange` its "Legend" header folds the list (`legendFolded` is the state), and `defaultLegendFolded` adds the header with the legend keeping the fold itself, starting folded when true (`defaultLegendFolded={usePhone()}`). `note` is a short status of the app's own, such as a connect prompt, in a polite float centred under the view switch; a change to it is announced. `layoutOptions` (`LayoutEngineOptions`) sets kosmeo's own options over the view's, so a [kosmeo recipe](https://github.com/GrafeoDB/kosmeo/tree/main/recipes)'s `options` object goes in as it is, with its `preset` as `layout`. `layoutCapMs` is the layout time limit (30,000 ms by default; 0 or null for none): at it kosmeo finishes the run early with a clean, finished layout, and the `drawing()` the view hands out says so in `stopped` (`{ early: true, fraction }`, or null for a layout that ran to its end); `GraphView3D` takes it for its kosmeo layouts. A layout kosmeo refuses (a size or option its preset does not take) is drawn with classic and the view's own settings, without `layoutOptions`, or on a circle when kosmeo refuses that too: the view's own note, under the app's, says so, and `onLayoutFallback` gets a `LayoutFallback` with kosmeo's message, `code` and `detail` and what ran instead. A slot given `false` or `""` (as `open && <Find />` gives) is left out, here and in every part's slots. On a narrow stage `ViewSwitch` scrolls within the room left of the zoom column, faded at a cut edge; `--gu-view-switch-clear` on `.gu-root` is the space under it, for a view of the app's own beside the graph. |
| `NodePopover`, `GraphMenu`, `RelationshipCard`, `NodeDetailsCard`, `PropertyList` | A node's card (labels, up to 6 properties, Expand neighbours, Properties, Unpin) and the graph's context menu (New node, Edit, Connect from here, Expand neighbours, Delete). `RelationshipCard` (`type`, `from`, `to`, `properties`) is a relationship's card, its ends written "from A to B" and read with its title, and `NodeDetailsCard` (`name`, `labels`, `properties`, and `node` for its category under a `categoryOf`) a node's full properties under its label chips; both are read only and take focus themselves, announced by their title. All three list properties as `PropertyList` does, hairline rows of a mono key (titled with its full name) and a mono value, the keys in one column of at least 72px that grows with them up to 40% of the card. They take `hideUnderscored` to leave out the keys that start with `_`, such as `_schema` (off by default, as in the results table), and `formatCell(value, key)`: a swap from cards of an app's own that did both by default passes both. Focus goes back to the element that opened the card (the graph, for a card opened by a press on one), or when that is gone, to the graph nearest the card. Pass GraphView's `focusTarget` as `returnFocus` to send focus to the graph always. With `sheet` (on a phone, `sheet={usePhone()}`), the card is a sheet along the bottom of its shell, above the bars, with a Close button; a sheet needs no `anchor`. `AnchoredCard` is the card itself, for a card of the app's own such as a New node form: `title` names it, `header` goes above the title, `initialFocus` is `"first-field"` (default), `"card"` (the card itself, for a read-only card), `"none"` or a selector, `description` is a line under the title read with it, focus goes back where it was when the card opened (the graph, for a press on one) or, when that element is gone, to the graph nearest the card, and a function child gets `close` for after a save. |
| `Menu`, `MenuPopup`, `MenuItem`, `MenuGroup`, `MenuGroupLabel`, `MenuSeparator`, `MenuButton` | An app's own menus in the graph menu's look, inside `Menu` (UI SDK's, exported here): placed below the trigger in the body, 8px from the window edges, at most 320px wide, scrolling when longer than the room. A `MenuItem`'s `description` is a muted line under its label, read as its description. `MenuButton` is UI SDK's `MenuTrigger` in the `Button` look (`variant`, `size`). `finalFocus` on `MenuPopup` says where focus goes when the menu closes: an element, a function, or `false` for nowhere, when the app moves focus itself. For `MenuTrigger` or `createMenuController`, the app imports from its own `@ui-sdk/react`, pinned to the exact version this package uses (`0.1.0-beta.17`), so only one copy is installed. |
| `Choice` | One of a few options as a segmented group (`label`, `value`, `options`, `onChange`): arrows, Home and End move between them. With `disabled` and `disabledReason` the options stay focusable and show the reason as their tooltip (on a press too) and description; `aria-describedby` links a note of the app's own to the group. |
| `Tooltip` | A short hint on a control (`content`, `side`), on hover and on keyboard focus; Escape hides it. It is the control's description, or with `type="label"` its name, as for an icon button. The package's icon buttons show their names this way, not as a `title`. `disabled` switches it off (no hint, no description) and `openOnPress` opens it on a press or tap too. The hint sits in the page right after its control, hidden while closed: it counts in a container's `textContent`, and a selector between two hinted controls takes `~` rather than `+`. |
| `GraphView3D` | The result in 3D (three.js, loaded only with this view), in the 2D view's colours, laid out by kosmeo in its worker (classic by default, as in 2D) or at given positions such as `pca3` of vectors. Orbit, zoom and Fit by pointer and keyboard; a tap picks the nearest node. Fly, beside Fit, switches to first-person and moves focus to the canvas: there the arrow keys move (Shift faster), the wheel moves forward and back, a click takes pointer lock so the mouse looks (dragging looks where there is no lock), and Esc frees the pointer, then leaves fly mode; its help opens once, the first time it is switched on (`localStorage` `grafeo-fly-help`). It loads three.js and starts WebGL once its box has a size, so a hidden tab costs nothing. It takes `tools` and `note` as the 2D view does; with `onShowEdgesChange` and `onShowLabelsChange`, Edges and Labels switches in its tools turn `showEdges` and `showLabels` over to the app. `layout` takes a kosmeo preset or one of its 3D names (`"ball"`, `"orbit"`, `"stack"`, `"cone"`, `"onion"`, `"bubble"`, `"islands"`). One the installed kosmeo refuses (a name it hasn't built, a graph too large) goes to `onLayoutFallback` with kosmeo's message, `code` and `detail`, and classic draws the graph; where kosmeo refuses classic too, the view shows its reason in place of the graph. `hide` and `onHideResult` work as in 2.5D: with a kosmeo `layout`, the hidden type lies behind the rest (the camera starts on +z, looking along -z), drawn faint with its captions, and the paths through it are dashed; a change lays the graph out again from the start. |
| `ResultsPanel`, `ResultsHeader`, `ResultsTable`, `JsonView`, `PlanView`, `CopyResults` | Table, JSON and plan tabs. The table draws the first 1,000 rows with a count line, and with `hideUnderscored` leaves out the columns whose name starts with `_` (such as a query's `_keys`; the copies and the JSON tab keep them); Copy CSV and Copy JSON copy every row, and `json` sets what the JSON tab shows and Copy JSON copies (such as the rows as the server sent them). `CopyResults` offers the same copies where the panel is hidden. Query warnings show in the panel, and stay as a summary line while it is collapsed or hidden. With `onSelect`, a node cell is a button that selects its node, and an edge cell a button that selects the relationship, named by its type and ends ("WORKS_AT, Richard Hendricks to Pied Piper", or "Relationship, A to B" without a type; `relationshipName(edge, nodeOf)` gives the same text); the buttons are one tab stop, with the arrow keys, Home and End inside, and `formatCell` renders a value such as a vector; keep both stable (`useCallback`), as a new function redraws every row. `tab` and `onTabChange` hold the tab in the app, such as Plan after Explain. `collapsible={false}` drops the collapse toggle, for a panel that fills a phone tab. `view` (`title`, `actions`, `content`) shows a view of the app's own, such as a comparison, in place of the tabs, with its title and actions in the header; `ResultsHeader` is that header row (eyebrow, meta, actions) for an app that builds the area itself. `vectorCell(value, max)` is the text `formatCell` can return for a long vector, `vector (n)`. |
| `CompareView` | The same query in several languages: query, row count and time per language, with "Differs" on a differing count. |
| `Inspector`, `LabelChip` | The selected node (its labels, properties and relationships) or edge (its type and properties). With `editing`, Edit opens a form that saves only what changed; each new `editRequest` opens it from outside, such as a menu's Edit. `tab` and `onTabChange` let the app choose the tab (`"inspector"` is the built-in one, named by `propertiesName`); more tabs than fit scroll sideways in the strip, which fades out at a cut edge. `content` shows in the built-in tab in place of the selection, such as a label's `ModelCard`. |
| `PropertiesForm` | The Inspector's form for labels and typed properties. `mode="edit"` saves a patch of what changed through `onSave`; `mode="create"` hands the labels and every property row to `onSubmit(labels, properties)`, for a New node form; a given key left empty is not sent, so `properties={{ name: "" }}` offers a name row. Children render inside the form before the labels, for fields of the app's own such as a new relationship's type. `ref` gives the form element. |
| `ModelCard` | A label's or edge type's properties with their types and fill counts, its indexes and constraints. With `editing`, it renames, adds, fills and removes properties, creates and drops indexes and unique or required constraints, and deletes all behind a confirm; each optional `ModelEditing` method adds its controls only when present. `onClose` adds Close to its header. |
| `TransactionPanel`, `StatsPanel`, `ImportPanel`, `VectorPanel`, `Field` | Begin, Commit and Roll back with a log; database statistics with meters; import of text or a file per format; vector search by vector, text or both, and vector index creation. Each takes the app's callbacks, so any backend fits. `Field` is their labelled field (`label`, `hint`, `error`, one control), wired to the control by ids: an input, a select or a textarea sits in its label; a component such as a `Choice` sits beside it, keeps the name it gives itself and takes the hint and error through its `aria-describedby`. |
| `SchemaList`, `LabelSwatch`, `LabelStylePopover` | A label's colour dot, in the schema list, the legend and the inspector, opens a small popover for its colour, caption and size, and with `CategoryProvider`'s `shapes` its shape (circle, square or diamond); the dot takes the label's shape. A style's `size` is one of the fixed sizes or a radius in pixels from 3 to 24. The app keeps the styles: `CategoryProvider` takes `initialStyles` and reports changes through `onStylesChange`, and a new `scope` (the open database) loads that scope's styles without remounting anything. With `onOpen`, each name in the schema list is a button that opens its label or type. `CategoryProvider`'s `categoryOf` decides what a node's category is for every view under it (default its first label; null is Other), its `propertyOrder` lists the keys the node and relationship cards show first, and its `hideProperties` the keys they leave out (the inspector keeps them). |
| `Page`, `PageSection`, `DataTable`, `Button`, `Dialog`, `ConfirmDialog`, `ShortcutHelp` | Full-page screens inside the shell, such as database lists and settings. A `Button` with `disabled` and `disabledReason` stays focusable (`aria-disabled`), ignores presses and shows the reason as its tooltip (on a press too, as a tap has no hover) and description; an `aria-describedby` given as well replaces the reason as the description. Pass `disabledReason` to a `Button`, `Choice` or `SidebarItem` whether or not it is disabled: the control then stays the same element when `disabled` changes, and keeps focus. A confirmation can ask for a name to be typed before it enables, and `finalFocus` says where focus goes when it closes (an element, a function that finds one, or `false`), for a confirm whose action removes its opener. |
| `StateNote` | The written state of a part with nothing to draw: empty, running, failed, or refused. |
| `ToastProvider`, `useToast` | One short polite message, such as "Link copied.", for 4 s. |

The parts assign label colours themselves from the results they show (the graph view, the results and the inspector), so a label has its colour wherever it first appears. An app with a schema can call `assignCounts` from `useCategories()` first, so the largest labels take the first colours; `SchemaList` does this from its counts.

`GraphView`, `ResultsPanel`, `Inspector`, `SchemaList`, `Sidebar` and `DataTable` take `refused?: "unauthenticated" | "forbidden"`; the views inside the results panel (`ResultsTable`, `JsonView`, `PlanView`) get it from the panel. Map HTTP 401 to `"unauthenticated"` and 403 to `"forbidden"`: the part then says the server refused the request, never that there is nothing to show.

The app runs the writes. `Inspector` takes a `GraphEditing` and `ModelCard` a `ModelEditing`, both implemented by the app over its backend, and `deleteQuestion(target, result)` gives a delete's confirmation title and body; each write returns an `EditOutcome`, the statement that ran or the message to show. Without one, the part stays read-only. `parseInput` and `valueText` read and write the typed property values the forms use. An integer past 2^53 comes back as a bigint, also in a list. A JavaScript number cannot tell 2.0 from 2, so `parseInput` reports how a number was typed: `float: true` for a number written with a point or an exponent (`2.0`, `1e3`), and for a list `floatPaths`, the index paths of such numbers (`[[0], [2, 0]]` for `[2.0, 3, [1e3, 4]]`); an app that writes typed literals writes those as floats. A row left as loaded (key, type and text) is not sent, so a stored float keeps its type; a row that is sent is written from its text, so a whole number in it keeps FLOAT only when typed with its point (the form shows a stored 2.0 as `2`).

### Accessible names

Tests can find the parts by role and name. These names are a public contract; a change to one is a breaking change.

- The query editor: role `textbox`, name `Query editor`.
- Run: role `button`, name `Run`, and `Running…` while a query runs, with `aria-keyshortcuts="Control+Enter"`. While running it is `aria-disabled`, so it keeps keyboard focus.
- The results table: role `table`, name `Results`. With `onSelect`, its node and relationship buttons are one Tab stop, and its description reads "Arrow keys, Home and End move between the nodes." ("the relationships", or "the nodes and relationships", when it has those). A relationship button is named by its type and ends: `WORKS_AT, Richard Hendricks to Pied Piper`.
- The inspector's tab list: role `tablist`, name `Inspector panels`.
- A sidebar section's list: role `list`, named by the section title. Each item is a `button` named by its label.
- The graph canvas: role `group`, name `Graph canvas` (also `GraphViewApi.focusTarget()`). Its status `Graph cursor` reads a node as `Richard, Person, 1 of 34` and a relationship as `KNOWS, Richard to Big Head, relationship 1 of 5`.
- A legend toggle: role `button`, name `Hide <name>`, with `aria-pressed="true"` while the entry is hidden (0.3.1 named it `Show <name>` then).
- A relationship's card: role `dialog`, named by its type (`Relationship` without one) and described by its ends, `from Richard to Big Head`; a node's details card by the node's name.
- The top bar's home link (with `href`): role `link`, named by the app.
- A phone tab with a `count`: role `tab`, named by its name, count and `countLabel`, `Table, 13 rows`.
- The phone tab list: role `tablist`, name `Views`.
- An empty or refused note: role `status`. An error: role `alert`.
- A tooltip: role `tooltip`, named by its text. It is its control's description, or with `type="label"` its name.
- A `Button`, `Choice` option or `SidebarItem` disabled with a reason: `aria-disabled="true"`, focusable, the reason as its description.
- The package's icon buttons, named through their tooltips: `Zoom in`, `Zoom out`, `Fit to view`, `Box select`, `New query tab`, `Keyboard shortcuts`, the theme switch's `Switch to light theme` or `Switch to dark theme`, and a label swatch's `Change style of <label>`, with the description `Change style`.

A label's colour dot (`.gu-swatch`, in the legend, the schema list, chips and the style popover) carries its drawn colour in `data-colour`, as a hex value from the theme, for a test to compare. Without a `ThemeProvider` above it, the attribute is absent.

`isEditableTarget(target)` tells whether a key belongs to where it was pressed (a text field, editable text, a dialog, a menu or a listbox) before an app's own shortcut, as GraphView's Escape does.

### Contrast

What stays in focus draws at full contrast. The context a selection, hover or highlight dims is deliberately faint: its captions are about 1.6:1 against the background in the dark theme and 1.5:1 in the light one, and the rest of a `match` fades further, to about 1.3:1. That is the emphasis itself, not a lapse; the dimmed nodes stay in the keyboard cursor's reach and in the results table, and `hiddenCategories` takes them out of view instead.

## Theme

The theme lives on `document.documentElement.dataset.theme`: `"dark"` or `"light"`. `ThemeProvider` opens dark, stores the choice under the `localStorage` key `grafeo-theme`, and does not follow `prefers-color-scheme`. If storage is blocked, the switch still works for the session. `ThemeSwitch` (in `TopBar`) toggles it.

To paint the stored theme from the first frame, set the attribute before the app loads, in a small script in `<head>`:

```js
(function () {
  var theme = "dark";
  try {
    if (localStorage.getItem("grafeo-theme") === "light") theme = "light";
  } catch (e) {
    // Storage blocked: stay on the default
  }
  document.documentElement.dataset.theme = theme;
})();
```

Colours are CSS custom properties named `--gu-<token>`, and class names start with `gu-`. The graph's two relationship tones are `--gu-input` (3:1 on the stage) and `--gu-edge-strong` (4.5:1, dark `#75819b`, light `#6b707c`), which `edgeTone` picks between. A theme switch only changes the attribute: no part is rebuilt, and the graph keeps its layout, zoom and selection.

## Testing and headless entries

`@grafeo-db/ui/testing` holds stand-ins for an app's unit tests in jsdom, which has no WebGL: `GraphViewStub` and `GraphView3DStub` record their props (`.props`, `.renders`, `.reset()`), draw the "Graph canvas" group, take Escape while `connectFrom` is set as GraphView does, and call `onReady` once per result. GraphViewStub's api is smaller than GraphView's: `graph` answers only `hasNode`, `order` and `size`, `sigma` is undefined, `screenOf` puts every node of the result at the canvas's centre, `unpin` does nothing, and `settled()` resolves at once (rejecting with `GraphViewGone` once its result went). `installDomShims({ matches })` adds what jsdom lacks and the parts use, each only when missing: `matchMedia` (with `matches`, it answers true for exactly those queries, such as `PHONE_QUERY`), `scrollIntoView`, the popover API (an open popover shows, a closed one stays hidden) and `<dialog>`. Call it before rendering; it returns a function that undoes it.

```tsx
import { PHONE_QUERY } from "@grafeo-db/ui";
import { installDomShims } from "@grafeo-db/ui/testing";
import { vi } from "vitest";

// vi.mock runs before the file's imports, so the stub is imported inside it
vi.mock("@grafeo-db/ui", async (original) => {
  const { GraphViewStub } = await import("@grafeo-db/ui/testing");
  return { ...(await original<object>()), GraphView: GraphViewStub };
});
installDomShims({ matches: [PHONE_QUERY] });
// After a render, GraphViewStub.props holds what the app gave the graph view
```

The subpaths' types resolve with `moduleResolution` set to `bundler`, `node16` or `nodenext`.

`@grafeo-db/ui/headless` is the parts' logic without React, Sigma or CSS, for an app on another framework: `selectAllInput` (the query editor's CodeMirror input handler for select-all then typing), `pca3` and `principalAxes`, and the layout-quality helpers (`layoutQuality`, `refinePlacement`, `rotateToFit`, `compactLayout`, `bloomSeeds`).

## Sample graph

`@grafeo-db/ui/sample` is the Grafeo home page's sample as data only, with no React, no Sigma and no CSS: `sampleGraph` (34 nodes, 67 relationships, each node with a stable `key`), `samplePositions` (each key's place in the 620 by 400 `viewBox`), `sampleStyles` for `initialStyles` (the home page's colours, shapes and radii), `sampleEdgeTone` for `edgeTone`, `sampleQueries` (the home page's five queries, which return the keys they matched in `_keys` and `_path` columns), `sampleMatch(columns, rows)` (those columns as a `match`), `toInserts()` (the GQL that loads it) and `sampleResult()`, the whole sample as a result at its positions, for `layout="given"` before any engine runs.

```tsx
import { sampleEdgeTone, samplePositions, sampleResult, sampleStyles } from "@grafeo-db/ui/sample";

// Once, outside the component: a new result on each render would lay the graph out again
const sample = sampleResult();

<CategoryProvider initialStyles={sampleStyles} shapes>
  <GraphView result={sample} layout="given" viewBox={samplePositions.viewBox} stage="surface" labelFont="sans" edgeTone={sampleEdgeTone} arrows={false} />
</CategoryProvider>
```

## App icon

The Grafeo mark for a browser tab ships under `@grafeo-db/ui/brand/`:

- `favicon.svg` (1.1 KB) switches between its light and dark colours with `prefers-color-scheme`.
- `favicon-32.png` (32 by 32) is the fallback for browsers without SVG icons: the light G on a dark square, which reads on light and dark tabs alike.

With a bundler such as Vite, import the files' URLs and render the links in a component; React 19 puts `<link>` elements in the document's `<head>`, wherever they render:

```tsx
import favicon from "@grafeo-db/ui/brand/favicon.svg";
import faviconPng from "@grafeo-db/ui/brand/favicon-32.png";

export function AppIcons() {
  return (
    <>
      <link rel="icon" type="image/svg+xml" href={favicon} />
      <link rel="icon" type="image/png" sizes="32x32" href={faviconPng} />
    </>
  );
}
```

Without a bundler, copy the files from `node_modules/@grafeo-db/ui/dist/brand/` next to the page and link them in its `<head>`:

```html
<link rel="icon" type="image/svg+xml" href="favicon.svg" />
<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png" />
```

## Bundling

The graph layouts run in Web Workers that ship as files beside `index.js` (`engine-wasm.worker-*.js` and `engine-js.worker-*.js`, for the 2D and 3D views), started with `new Worker(new URL("…", import.meta.url), { type: "module" })`, and kosmeo's WebAssembly module beside them (`kosmeo_bg.wasm`). The browser fetches and compiles a worker and the module off the main thread, the first time a layout needs them.

- An app's bundler emits each file a `new URL("…", import.meta.url)` names. Vite does (checked with Vite 7); webpack 5 and Rspack handle the same pattern. The URLs carry `?no-inline`, so Vite keeps even the small 3D worker a file instead of a `data:` URL; a server ignores the query.
- Vite's dev server pre-bundles dependencies into `node_modules/.vite/deps`, away from the worker files. Leave the package out of that, and pre-bundle the CommonJS packages it uses:

```ts
// vite.config.ts
export default defineConfig({
  optimizeDeps: {
    exclude: ["@grafeo-db/ui"],
    include: [
      "@grafeo-db/ui > graphology",
      "@grafeo-db/ui > sigma",
      "@grafeo-db/ui > sigma/rendering",
      "@grafeo-db/ui > @sigma/node-border",
      "@grafeo-db/ui > graphology-layout/circular.js",
      "@grafeo-db/ui > graphology-layout/random.js",
    ],
  },
});
```

Without it, a layout on the dev server runs on the main thread. A production build needs none of it.

## Content Security Policy

The parts run under a strict policy with these allowances:

- `font-src 'self'`: Instrument Sans and JetBrains Mono ship as `woff2` files next to `style.css`, not as data URLs.
- `worker-src 'self'`: the layout workers are files of the package, served from the app's origin. A page that refuses them gets the same layout from kosmeo on the main thread, in slices of 6 ms.
- `script-src 'wasm-unsafe-eval'`, in the worker's own policy: kosmeo compiles WebAssembly in its worker. A worker loaded from its URL takes the policy of its own response, not the page's:
  - A policy sent on every response (a server-wide header) also reaches the worker's file, so it needs `script-src 'self' 'wasm-unsafe-eval'`, and `connect-src 'self'` for the worker's fetch of `kosmeo_bg.wasm`. Without them, kosmeo runs its plain-JavaScript build instead, about half as fast.
  - A policy sent only with the page (a header on the HTML, or a `<meta>` element) leaves the worker's response without one: the page needs `worker-src 'self'` and nothing for WebAssembly.
- `style-src 'self' 'unsafe-inline'`: the query editor (CodeMirror) and UI SDK add their styles in a `<style>` element. A few computed values, such as swatch colours and area sizes, are inline styles set through the element's `style` property, which a policy does not block.
- With the split directives, the `<style>` element needs `style-src-elem 'self' 'unsafe-inline'`, and `style-src-attr` can stay `'none'` for a page rendered in the browser. Server-rendered markup carries those inline styles as `style` attributes, which then need `style-src-attr 'unsafe-inline'`.

## Licence

Apache-2.0 for the code. The bundled fonts, Instrument Sans and JetBrains Mono, are under the SIL Open Font License 1.1; their licence texts ship in the package as `dist/OFL-instrument-sans.txt` and `dist/OFL-jetbrains-mono.txt`. `dist/THIRD-PARTY.txt` holds the licences of the packages npm installs with this one.
