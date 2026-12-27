<picture>
  <source media="(max-width: 556px) and (prefers-color-scheme: dark), (min-width: 768px) and (max-width: 844px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/GrafeoDB/grafeo-ui/main/docs/header-narrow-dark.svg">
  <source media="(max-width: 556px), (min-width: 768px) and (max-width: 844px)" srcset="https://raw.githubusercontent.com/GrafeoDB/grafeo-ui/main/docs/header-narrow-light.svg">
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/GrafeoDB/grafeo-ui/main/docs/header-dark.svg">
  <img alt="@grafeo-db/ui: The Grafeo apps' parts: the workbench, the query editor and the graph in 2D and 3D." src="https://raw.githubusercontent.com/GrafeoDB/grafeo-ui/main/docs/header-light.svg" width="100%">
</picture>

[![CI](https://github.com/GrafeoDB/grafeo-ui/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/GrafeoDB/grafeo-ui/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush)
[![npm](https://img.shields.io/npm/v/@grafeo-db/ui.svg)](https://www.npmjs.com/package/@grafeo-db/ui)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

React parts for the Grafeo apps: the workbench shell, the query editor, the graph view in 2D and 3D, results, the inspector, label styling, the IDE panels and full-page screens. Every part follows the Grafeo design in dark and light from one set of tokens, and its text passes WCAG AA contrast (4.5:1) in both themes.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="https://cdn.jsdelivr.net/npm/@grafeo-db/ui@0.6.1/docs/workbench-light.png">
  <img alt="The Grafeo workbench: query tabs, a sidebar with databases and schema, the query editor, a graph of people and companies, the inspector and the results table" src="https://cdn.jsdelivr.net/npm/@grafeo-db/ui@0.6.1/docs/workbench-dark.png">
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

- `AppShell` fills its parent, so give the parent the viewport: `html, body, #root { height: 100%; margin: 0 }`.
- Parts used outside `AppShell` need an ancestor with the `gu-root` class, which sets the fonts and the box model.
- Map HTTP 401 to `refused="unauthenticated"` and 403 to `"forbidden"`: the part then says the server refused the request, never that there is nothing to show.

## Choosing an entry

The root, `@grafeo-db/ui`, exports every part and stays: every import from it keeps working. Beside it, entries by function hold the same parts cut by what they do, and two facades say what a kind of page imports. A name that two entries export is one binding, so an app can mix the root and the entries, and move to them at its own pace or never.

| Entry | Holds | Heavy dependency |
| --- | --- | --- |
| `/editor` | `QueryEditor`, `QueryParameters` with `paramsJson` and `parseParamsJson`, the query languages and the editor theme | CodeMirror |
| `/results` | `ResultsPanel`, `ResultsTable`, `JsonView`, `PlanView`, `CompareView`, `CopyResults`, `DataTable`, `StateNote` and the notes, `QueryResult`, `toCsv`, `toJson`, the categories (`CategoryProvider`, `useCategories`) | none |
| `/inspector` | `Inspector`, `LabelChip`, `PropertyList` | none |
| `/editing` | `PropertiesForm`, `ModelCard`, `SchemaList`, `ImportPanel`, `VectorPanel`, `TransactionPanel`, `parseInput` and the edit types | none |
| `/shell` | `AppShell`, `TopBar`, `QueryTabs`, `Sidebar` and its parts, `PhoneTabs`, `StatusBar`, `ShortcutHelp`, `StatsPanel`, the theme | none |
| `/graph` | `GraphView`, `GraphView3D`, `GraphStage`, `Timeline`, kosmeo-view's graph parts, the working set (`useWorkingSet`, `SelectionBar`, `SelectionTable`, `useStageShortcuts`), the theme | sigma and graphology; three.js loads with the 3D view |
| `/parts` | `Field`, `FieldSet`, `TextInput`, `NumberInput`, `Checkbox`, `CheckboxGroup`, `FileInput`, `Dialog`, `ConfirmDialog`, `Choice`, `Page`, `PageSection`, `Fold`, `ToastProvider`, `useToast`, `Button`, `Tooltip`, `Select`, the `Menu` parts, `AnchoredCard` | none |

| Facade | For | Exports | Stylesheet | Theme and page state |
| --- | --- | --- | --- | --- |
| `/app` | Full apps: the IDE, the Playground, the Studio | Everything: the same module as the root | `style.css` | `ThemeProvider` sets `data-theme` on `<html>` and stores it under `grafeo-theme`; `AppShell` sets `--gu-shell-bottom` on `<html>`; `ShortcutHelp` listens for `?` on the page |
| `/page` | Static and docs pages | `/results`, `/parts` and the theme; no shell, editor or graph | `page.css`: every part but the shell | The page's own `data-theme`, or `ThemeProvider`; nothing stored unless it renders one |

Every entry but `/graph` takes the kit's parts from `kosmeo-view/parts`, so no graph library reaches it. The entries carry no stylesheet, so plain Node imports each of them: import `style.css` or `page.css` once. A full app keeps the root, or names it `/app`:

```tsx
import "@grafeo-db/ui/style.css";
import { AppShell, QueryEditor, ResultsPanel, ThemeProvider } from "@grafeo-db/ui/app";
```

A docs page takes the light parts; one that also shows the editor or a graph imports `/editor` or `/graph` beside them, which `page.css` already styles:

```tsx
import "@grafeo-db/ui/page.css";
import { ResultsTable, type QueryResult } from "@grafeo-db/ui/page";

export function ResultOnPage({ result }: { result: QueryResult }) {
  return (
    <div className="gu-root">
      <ResultsTable result={result} />
    </div>
  );
}
```

An `/embed` facade, for notebooks and embeds with scoped styles and no page-wide state, comes in a later 0.6.x release.

## Parts

| Part | What it does |
| --- | --- |
| `AppShell`, `TopBar`, `QueryTabs`, `Sidebar`, `StatusBar`, `Fold` | The shell in three shapes, with resizable areas, drawers on narrow screens and one view at a time on a phone. |
| `QueryEditor` | CodeMirror 6 for GQL, Cypher, Gremlin, GraphQL, SPARQL and SQL/PGQ; Ctrl+Enter or Cmd+Enter runs. |
| `QueryParameters` | A query's parameters as rows of name, type and value, given as grafeo's JSON `params`. |
| `GraphView`, `Legend`, `ZoomControls`, `ViewSwitch` | The result as a graph (Sigma, WebGL), laid out by kosmeo in a worker. |
| `GraphView3D` | The result in 3D (three.js, loaded only with this view), laid out by kosmeo. |
| `NodePopover`, `GraphMenu`, `RelationshipCard`, `NodeDetailsCard`, `PropertyList`, `AnchoredCard` | Cards for nodes and relationships, and the graph's context menu. |
| `Menu`, `MenuPopup`, `MenuItem`, `MenuGroup`, `MenuGroupLabel`, `MenuSeparator`, `MenuButton` | An app's own menus in the graph menu's look. |
| `ResultsPanel`, `ResultsHeader`, `ResultsTable`, `JsonView`, `PlanView`, `CopyResults` | Table, JSON and plan tabs, with copies and query warnings. |
| `CompareView` | The same query in several languages: rows and time per language. |
| `Inspector`, `LabelChip`, `PropertiesForm` | The selected node or relationship, and the form that edits or creates one. |
| `useWorkingSet`, `SelectionBar`, `SelectionTable`, `useStageShortcuts` | A multi-selection: what the graph shows with expand, remove, keep only and one undo, the selection's bar and table, and the stage's keys. |
| `ModelCard` | A label's or edge type's properties, indexes and constraints, with editing. |
| `SchemaList`, `LabelSwatch`, `LabelStylePopover` | The schema list, and each label's colour, caption, size and shape. |
| `TransactionPanel`, `StatsPanel`, `ImportPanel`, `VectorPanel` | The IDE panels: transactions, statistics, import and vector search. |
| `Page`, `PageSection`, `DataTable`, `Button`, `Dialog`, `ConfirmDialog`, `ShortcutHelp`, `Choice`, `Tooltip` | Full-page screens and the controls they are built from. |
| `Field`, `FieldSet`, `TextInput`, `NumberInput`, `Checkbox`, `CheckboxGroup`, `FileInput`, `Select` | An app's own forms: a labelled field with its hint and error, a set of fields under a legend, and the controls in the package's look. |
| `StateNote`, `ToastProvider`, `useToast` | A part's empty, running, failed or refused state in words, and one short message for 4 s. |

The interactive parts run on [UI SDK](https://ui-sdk.dev), which npm installs with this package. `style.css` declares its `ui-sdk` cascade layer first; an app with layers of its own (Tailwind) declares `@layer ui-sdk;` first in its global stylesheet too.

<details>
<summary><strong>The shell</strong></summary>

- `AppShell` takes `variant`: `workbench` (studio, IDE), `simple` (playground) or `lesson`. Areas resize by drag or keyboard. Below `NARROW_QUERY` (900px, `useNarrow()`) the sidebar and inspector are drawers.
- `page` shows in place of the work areas, which stay mounted: a visit keeps the graph, the editor and the panel sizes.
- With `phoneTabs`, a phone (`PHONE_QUERY`, `usePhone()`) shows one view at a time in `PhoneTabs`. A tab's `count` shows after its name, and `countLabel` gives its unit to screen readers ("Table, 13 rows").
- The shell sets `--gu-shell-top-height`, `--gu-shell-status-height` and, on a phone, `--gu-shell-tabs-height` and `--gu-shell-bottom`, for parts that sit above the bars, such as a toast.
- `QueryTabs` with `onRename`: F2 or a double-click renames a tab. In an `AppShell`, a new tab from + puts focus in the query editor.
- `TopBar`'s `href` makes the Grafeo mark and the app name one link, named by the app.
- `StatusBar` never cuts its `end` items (counts). Of the `start` items only the first is cut, so a long state (an error) leaves the language and model after it whole; it carries its full text as its title.
- `Fold` folds a group under its eyebrow, such as the procedures in a sidebar section.
- `SidebarItem` takes `disabled` with `disabledReason`; `SidebarList` is a section's item list, and `SidebarGroup` a group under its own eyebrow.
- `QueryEditor` shows the `languages` given, in their order, with Run, and Explain and Save when `onExplain` and `onSave` are given. `actions` adds the app's own controls at the end of its toolbar. With `onHistoryStep`, Ctrl+Up or Cmd+Up calls it with `1` (an older query) and Ctrl+Down or Cmd+Down with `-1`, ahead of the editor's own keys. In an `AppShell`, Ctrl+Enter or Cmd+Enter runs the query from anywhere in the shell, not only from the editor.

</details>

<details>
<summary><strong>The graph view</strong></summary>

Layout and drawing:

- `layout` takes a kosmeo preset (`classic` by default, in a worker), `circular`, `random`, or `given`: each node at its `position`, with no layout run. `layoutPositions(result, preset, options)` lays a result out once, for an app that places a graph itself.
- `layoutOptions` sets kosmeo's own options over the view's, so a [kosmeo recipe](https://github.com/GrafeoDB/kosmeo/tree/main/recipes)'s `options` go in as they are, with its `preset` as `layout`.
- `layoutCapMs` is the layout time limit: 30,000 ms by default, 0 or null for none. At the limit kosmeo ends the run with a finished layout, and `drawing().stopped` says how far it got.
- A layout kosmeo refuses is drawn with classic (or on a circle), the view's note says why, and `onLayoutFallback` gets kosmeo's message, `code` and `detail`.
- With `viewBox`, given positions are in that box (y down, as in SVG) and the graph scales as an SVG with that `viewBox` would.
- Nodes are coloured by label and sized by degree, and keep their colour across queries. A label's style can draw them as squares or diamonds.
- `stage` (`"background"` or `"surface"`), `labelFont` (`"mono"` or `"sans"`), `edgeTone(type)` (`"input"`, 3:1, or `"edge-strong"`, 4.5:1) and `arrows` set the look.
- A small graph is drawn at no more than 3 px per layout unit, centred; `fitNatural={false}` stretches it.
- The fit and the captions keep clear of the floats (tools, legend, note, view switch) and of a drawer at the stage's bottom.
- A result with neither nodes nor rows says what its write changed, from `counters` (grafeo-server's write counters, such as `nodes_created`), or that the query returned no rows; one with rows only points at the table. A failed query's note shows a syntax error's source line and marker in a mono block.

Selection and highlight:

- Selection or hover lights a node's relationships and dims the rest. `match` (node and edge ids) keeps those lit in `litTone` and fades the rest; `highlight` is a text search, and the view frames its matches each time they change. `highlightIndex` centres one match and `onHighlightMatches` gives their ids.
- With `onSelect`, a click on a relationship selects it, with the edge's id (keep node and edge ids apart, as with an `e:` prefix). A relationship picks 13px on each side of its line.
- Above `EDGE_PICKING_MAX` (3,000) relationships, a view with only `onSelect` stops picking relationships by pointer, to keep pans fast in software rendering; the keyboard cursor still reaches them all.
- `onSelectMany` adds Shift+click (Ctrl+click, Cmd+click on macOS), box select and lasso select, and gets the ids, `by` (`"box"`, `"lasso"` or `"click"`) and the relationships between them; `selectionMode` sets the mode. `hiddenCategories`, `pinnedIds`, `anchorId`, `connectFrom`, `onContextMenu` and `onDoubleClick` are props too.
- With classic in 2D and 2.5D, the graph follows a dragged node: the nodes up to 3 hops away move with it. A dropped node stays pinned until `unpin(id)`.

Paths and time:

- Nodes selected one by one (a click, then Shift+click; `onSelectMany` is needed) light the shortest path through them in the loaded graph, leg by leg, with the hops in the note, at most three lines under the tools (the badges on the graph show each leg). `directed` follows relationships from source to target only.
- `onFindPath(request)` adds "Find in the database" to the path's note. The app queries each leg (`request.ids` in order, `request.directed`, aborted through `request.signal`), merges what it found into its result with `mergeGraph(result, found)`, and resolves with `{ legs }`: a leg's nodes and edges, or null where the database has no path. The view sends no query itself.
- `Timeline` over the same `result` draws a histogram of a date property with a range and play; Grafeo's DATE and DATETIME values count as dates from every transport. Pass its `onShownChange` value to `shown`, which fades the rest (`outside: "hide"` hides it), in 2D and 2.5D.

Keyboard:

- Tab reaches the canvas; the arrow keys move a cursor between nodes (Home and End: first and last); R and Shift+R step through the node's relationships.
- Enter selects, Shift+F10 or the menu key opens `onContextMenu`, Escape steps back. A status named "Graph cursor" reads the cursor out.

Floats and the api:

- `tools` puts the app's controls in a float at the top right; `note` is a short status centred under the view switch, announced when it changes.
- The legend's hide toggles are named `Hide <name>`, with the state in `aria-pressed`. `onLegendFoldChange` and `legendFolded`, or `defaultLegendFolded`, fold it.
- `ViewSwitch` scrolls within the room left of the zoom column on a narrow stage; `--gu-view-switch-clear` is the space under it.
- `onReady` hands out `focusTarget()`, `sigma`, `screenOf(id)`, `layoutState()`, `settled()`, `unpin(id)` and `drawing()`. Remove a listener added to `sigma` on `onReady(null)`.
- A slot given `false` or `""` is left out, here and in every part.

</details>

<details>
<summary><strong>The 3D view</strong></summary>

- `GraphView3D` draws the result in the 2D view's colours, laid out by kosmeo (classic by default) or at given positions, such as `pca3` of vectors. It starts WebGL once its box has a size, so a hidden tab costs nothing.
- Orbit, zoom and Fit by pointer; a tap picks the nearest node, and the node under the mouse says its name. On the canvas the arrow keys step between nodes, Home, End, Enter and Escape work as in 2D, Shift with an arrow turns the view, + and - zoom and 0 fits.
- `selectedIds`, `onSelectMany`, `directed` and `onFindPath` work as in 2D: Shift+click (Ctrl+click, Cmd+click on macOS) or Shift+Enter adds a node, and the path through nodes picked one by one is lit, with P and Shift+P to walk it. Box and lasso select are 2D only.
- Fly, beside Fit, switches to first-person: the arrow keys move (Shift faster), the wheel moves forward and back, a click takes pointer lock so the mouse looks, Esc frees the pointer and then leaves fly mode.
- `layout` takes a kosmeo preset or a 3D name: `"ball"`, `"orbit"`, `"stack"`, `"cone"`, `"onion"`, `"bubble"`, `"islands"`. A refused one goes to `onLayoutFallback`.
- `tools` and `note` work as in 2D; `onShowEdgesChange` and `onShowLabelsChange` add Edges and Labels switches.
- `hide` and `onHideResult` work as in 2.5D: the hidden types lie behind the rest, drawn faint, with the paths through them thin and light.

</details>

<details>
<summary><strong>Cards and menus</strong></summary>

- `NodePopover` is a node's card (labels, up to 6 properties, Expand neighbours, Properties, Unpin); `GraphMenu` the graph's context menu (New node, Edit, Connect from here, Expand neighbours, Delete).
- `RelationshipCard` and `NodeDetailsCard` are read-only cards that take focus and are announced by their title.
- The cards list properties as `PropertyList` does, and take `hideUnderscored` (leave out keys that start with `_`) and `formatCell(value, key)`.
- Focus goes back to the element that opened a card, or to the graph when that is gone; pass GraphView's `focusTarget` as `returnFocus` to always send it to the graph.
- With `sheet` (`sheet={usePhone()}`), a card is a sheet along the bottom of its shell.
- `AnchoredCard` is the card itself, for a card of the app's own such as a New node form.
- `Menu` and its parts build an app's own menus, placed below the trigger and at most 320px wide. `MenuButton` is a `MenuTrigger` in the `Button` look. An app that imports from `@ui-sdk/react` itself pins the exact version this package uses (`0.1.0-beta.17`).

</details>

<details>
<summary><strong>Results, the inspector and editing</strong></summary>

- `ResultsPanel` draws the first 1,000 rows with a count line; Copy CSV and Copy JSON copy every row. `json` sets what the JSON tab shows and copies.
- With `onSelect`, a node or edge cell is a button that selects it; the buttons are one Tab stop, with the arrow keys inside.
- `formatCell` renders a value such as a vector (`vectorCell(value, max)`); keep it and `onSelect` stable with `useCallback`, as a new function redraws every row.
- `tab` and `onTabChange` hold the tab in the app; `collapsible={false}` drops the collapse toggle; `view` shows a view of the app's own in place of the tabs.
- `Inspector` shows the selected node or relationship. `tab` and `onTabChange` choose the tab; `content` replaces the selection, such as a label's `ModelCard`.
- The app runs the writes: `Inspector` takes a `GraphEditing` and `ModelCard` a `ModelEditing`, each write returning an `EditOutcome`. Without one, the part is read-only.
- `PropertiesForm` with `mode="edit"` saves a patch of what changed; with `mode="create"` it hands every row to `onSubmit`.
- `parseInput` and `valueText` read and write typed values. An integer past 2^53 is a bigint; `float: true` (and `floatPaths` in a list) marks a number typed with a point or an exponent, so an app can write it as a float.
- `deleteQuestion(target, result)` gives a delete's confirmation title and body.

</details>

<details>
<summary><strong>Points and timestamps</strong></summary>

grafeo 0.6.4 writes a point as `{"$point": {"crs": "wgs-84", "longitude": 4.9041, "latitude": 52.3676}}` (`"wgs-84-3d"` adds `"height"`, `"cartesian"` has `"x"` and `"y"`, `"cartesian-3d"` adds `"z"`). grafeo marks the tag experimental: its reading and writing here may change in a later 0.6.x.

- `ResultsTable`, `DataTable`, the `Inspector` and the kit's details cards show a point as `pointText` writes it: `52.3676, 4.9041`, `45.8326, 6.8652, 4805.59 m`, `x 3, y -0.5`. A list of points, Copy CSV and the JSON keep the tag.
- A form edits points where the app offers them: `types={[...the others, "point"]}` on `PropertiesForm`, `ModelCard` or `Inspector` gives a system and a text field per coordinate, checked as grafeo reads a point (`readPoint`) and saved as a `PropertyDraft` of type `"point"` whose `raw` is the tag. Without `"point"`, a stored point stays a read-only map row.
- `positionOf={locationOf}` on `GraphView`, `GraphView3D` or `GraphStage` draws each node at its first point property: on a map in 2D, a globe in 3D, the others laid out around them; without it the layout places every node.
- `pointOf(value)` is a value's point or null, exactly where grafeo reads one; a map with other keys beside `$point` stays a map.
- `{"$timestamp_us": n}` shows as ISO 8601 in UTC with every microsecond (`2026-12-20T11:46:43.123456Z`, a whole second without a fraction, from the integer or bigint, not through a `Date`), and `$date`, `$datetime`, `$zoned_datetime`, `$time` and `$duration` as their text. `temporalText(value)` gives that text, or undefined, for `formatCell` on the kit's cards.

</details>

<details>
<summary><strong>Query parameters</strong></summary>

`QueryParameters` lists a query's parameters as rows of `$name`, type and value, and gives them as grafeo 0.6.4's JSON `params` object, the one grafeo-server's HTTP API reads.

- The types: string, integer, float, boolean, null, point (a system and a text field per coordinate), timestamp (ISO 8601, in UTC unless the text names an offset) and JSON for lists, maps and grafeo's other tags.
- Each value goes out as grafeo reads it: an integer as a number, past 2^53 as a bigint and past 64 bits as `{"$decimal": "..."}`; a float that JSON would write as an integer as `{"$float": 2}`, and `NaN`, `Infinity` and `-Infinity` as `{"$float": "NaN"}`; a point as its `$point` tag; a timestamp as `{"$timestamp_us": n}`.
- `onChange` gets the object on every change, in the rows' order, or `null` while a name is empty, taken or no parameter name, or a value does not read; the message shows on the field. A row left empty is left out.
- `defaultValue` loads a saved query's parameters when the part mounts: give it a `key` per query. Each row has Move up, Move down and Remove buttons, and Add parameter puts the focus in the new row's name.
- `paramsJson(params)` writes the object as JSON with a bigint as its digits (`JSON.stringify` throws on one), and `parseParamsJson(text)` reads it back with an integer past 2^53 kept exact. It reads a server's answer the same way (`parseParamsJson(await response.text())`): only the integers past 2^53 become bigints, and the results, `JsonView`, Copy CSV and Copy JSON show and copy every digit.

```tsx
import { paramsJson, QueryParameters } from "@grafeo-db/ui/editor";

/** A saved query's parameters under its editor; `onParams` gets the JSON to send, or null while a row does not read. */
export function Parameters({ id, saved, onParams }: { id: string; saved: Record<string, unknown>; onParams(json: string | null): void }) {
  return <QueryParameters key={id} defaultValue={saved} onChange={(params) => onParams(params && paramsJson(params))} />;
}
```

</details>

<details>
<summary><strong>Exploring a graph</strong></summary>

The working set holds what the graph shows, the selection and one undo; the parts around it show the selection and act on it. All of it is opt-in: an app that passes none of it sees no change.

```tsx
import { useRef, useState } from "react";
import {
  GraphStage, Inspector, SelectionBar, SelectionTable, ShortcutHelp, StatusItem, selectedText, useStageShortcuts, useWorkingSet,
  type Dimension, type QueryResult, type Selection,
} from "@grafeo-db/ui";

const KEYS = "my-app:character-keys";

export function Explorer({ result, expand, query, covered }: {
  result: QueryResult | null;
  /** One hop from these nodes, queried in the database the result came from. */
  expand(ids: string[]): Promise<QueryResult | null>;
  /** Writes the selection as a statement in the app's editor; runs nothing. */
  query(selection: Selection): void;
  /** True while the app shows another view (a table, JSON) over the graph. */
  covered: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [dimension, setDimension] = useState<Dimension>("2d");
  const [tab, setTab] = useState("inspector");
  // A row of the table opens its item in the Inspector's own tab; Back returns to the table
  const ws = useWorkingSet(result, { stage, onExpand: expand, onOpen: (id) => setTab(id === null ? "selection" : "inspector") });
  const keys = useStageShortcuts({ stage, enabled: !covered, dimension, workingSet: ws, characterKeys: KEYS });
  const bar = <SelectionBar workingSet={ws} onQuerySelection={query} />;
  return (
    <>
      <div ref={stage} tabIndex={-1}>
        <GraphStage
          result={ws.result}
          dimension={dimension}
          onDimensionChange={setDimension}
          view={{ ...ws.view, ...keys.view, tools: bar }}
          view3d={{ ...ws.view3d, ...keys.view3d, tools: bar }}
        />
      </div>
      <Inspector
        {...ws.inspector}
        tab={tab}
        onTabChange={setTab}
        tabs={[{ id: "selection", name: "Selection", content: <SelectionTable workingSet={ws} onQuerySelection={query} /> }]}
      />
      <ShortcutHelp shortcuts={keys.shortcuts} characterKeys={KEYS} />
      {ws.hasSelection ? <StatusItem>{selectedText(ws.selection.nodes.length)}</StatusItem> : null}
    </>
  );
}
```

- `useWorkingSet(result, options)` returns `view` for `GraphView` or `GraphStage`'s `view`, `view3d` for the 3D view and `inspector` for `Inspector`, so they read one selection. `hasSelection` is true for a box or lasso selection too, for an app that opens its inspector drawer on it. A new `result` starts afresh; pins stay on the nodes it still has.
- Its actions: `expand(ids)`, `remove(ids)`, `keepOnly(ids)`, `focus(id)` ("Show neighbours only"), `pin(id)`, `unpin(id)`, `undo()` (the last change to what is shown, one step), `clear()`, `open(id)` and `back()`. In 2D no shown node moves: the new nodes of one node's expansion ring it, those of several go beside their neighbours, and undo puts a removed node back where it was. In 3D the graph is laid out again, and undo restores what is shown but not where.
- `onExpand(ids)` is the app's query, against the database the result came from: it resolves with the answer, merged by id, or null. One expansion at a time: Expand and Undo wait while one is under way, an answer for an older result is dropped, and an answer that adds nothing says so. The package sends no query; `onQuerySelection` gets the ids, nodes and relationships apart, in the selection's order, for the app to write in its language.
- `SelectionBar` goes in the views' `tools`: from two selected nodes "12 selected" with Expand, Query and Clear, Undo named for the last change ("Undo remove"), and one polite status for every outcome. Keep it mounted with the view. Focus goes to Undo after Remove or Keep only, and back to the count after Undo.
- `SelectionTable` is a part the app places: an `InspectorTab` as above, a sidebar section or a phone tab. Nodes and Relationships tabs, sortable, with a filter and at most 1,000 rows; Download CSV writes the shown tab's filtered rows, each value as the table shows it (a point, a timestamp or a decimal as its text); Keep only, Remove and Expand act on the whole selection. A row's button opens its item through `open(id)`, and "Back to 12 selected" in the Inspector returns focus to it.
- `Inspector` with `selection` sums up two or more items: the nodes by label, the relationships by type within, out of and into the selection, and each numeric property's count, sum (bigints exactly), minimum and maximum. A node's details offer the working set's actions as plain handlers (`onFocusNode`, `onExpand`, `onPin`, `onUnpin`, `onRemove`), each shown only when given, as on `NodePopover`.
- `useStageShortcuts` gives B (box select), S (lasso select), L (labels), F (fit) and Escape (clear the selection), page-wide while the graph shows: never while typing in a field or the editor, in a popover, menu or dialog, while the stage is hidden or inert (a page or drawer over the work area), or with `enabled` false. B and S work in 2D. `ShortcutHelp`'s `characterKeys` names where its switch for single-key shortcuts is stored (WCAG 2.1.4); pass the same key to both.
- `DataTable` takes the table's `sortable`, `oneTabStop` (the row buttons as one Tab stop, Up and Down between them) and `rowLimit` for an app's own lists.

</details>

<details>
<summary><strong>Labels, panels and pages</strong></summary>

- A label's colour dot opens a popover for its colour, caption, size and, with `CategoryProvider`'s `shapes`, its shape. A `size` is a fixed size or a radius from 3 to 24 px.
- The parts assign label colours from the results they show; `assignCounts` from `useCategories()` gives the largest labels the first colours.
- `CategoryProvider` keeps the styles: `initialStyles`, `onStylesChange`, and `scope` to load another database's styles. `categoryOf`, `propertyOrder` and `hideProperties` decide categories and which keys the cards show.
- `TransactionPanel`, `StatsPanel`, `ImportPanel` and `VectorPanel` take the app's callbacks, so any backend fits. `Field` is their labelled field.
- `Button`, `Choice` and `SidebarItem` with `disabledReason` stay focusable and show the reason as tooltip and description. Pass `disabledReason` whether or not the control is disabled, so it stays the same element and keeps focus.
- `ConfirmDialog` is an alert dialog (`role="alertdialog"`): it opens on Cancel, and only an answer or Escape closes it, not a press on the backdrop. It can ask for a name to be typed before it enables, and then opens on that field; `finalFocus` says where focus goes when it closes.
- `Tooltip` is its control's description, or with `type="label"` its name.
- `isEditableTarget(target)` tells whether a key belongs to where it was pressed, before an app's own shortcut.

</details>

<details>
<summary><strong>Forms</strong></summary>

- `Field` labels one control and gives it its `hint` and `error`: the control is named by the label, described by the error then the hint, and marked `aria-invalid` with an error. `FieldSet` groups fields under a legend with an optional hint.
- The controls take data props (`value`, `onChange`, `options`) and a `name`, under which each submits in a native form, the chosen file too.
- `Select` is the kit's: a button with `role="combobox"` and a listbox, not a native `<select>`. An option can carry a `detail`, shown after its label and read with it.
- `TextInput` takes the native text attributes (`pattern`, `maxLength`, `placeholder`, `autoComplete`, `spellCheck`, `inputMode`) and listens to the `input` event, so a test fires `input`, not `change`.
- `NumberInput` keeps its text as typed (`value` and `onChange` are strings, so `52.3676` and `1.000` stay), and Up, Down, Page Up and Page Down step it on its `step`'s grid from `min`; the app checks the value through `Field`'s `error`.
- `Checkbox` and `CheckboxGroup` (`value` as a list of strings) take a hint per option. `FileInput` shows the chosen file's name with a remove button and refuses a file its `accept` rules out.
- `Dialog` with `onSubmit` holds its body and footer in one form: Enter in a field and a footer button of `type="submit"` both submit, and the default submit is prevented.
- `Choice` takes `null` for none chosen (the field holds a value no option has) and an option `detail`, a second line such as a backup's epoch and age.
- An Escape that an open list or an app's own popup inside a dialog or form takes closes that layer only; the next one closes the dialog.

</details>

<details>
<summary><strong>Accessible names</strong></summary>

Tests can find the parts by role and name. These names are a public contract: a change to one is a breaking change.

- The query editor: `textbox` named `Query editor`. Run: `button` named `Run` (`Running…` while running, then `aria-disabled`), with `aria-keyshortcuts="Control+Enter"`.
- The results table: `table` named `Results`. A node button is named as it reads, label then name: `Person Richard`. A relationship button is named by its type and ends: `WORKS_AT, Richard Hendricks to Pied Piper`.
- The inspector's tab list: `tablist` named `Inspector panels`. The phone tab list: `tablist` named `Views`; a tab with a count is named `Table, 13 rows`.
- A sidebar section's list: `list` named by the section title, its items `button`s named by their label.
- The graph canvas: `group` named `Graph canvas`. Its status `Graph cursor` reads `Richard, Person, 1 of 34` or `KNOWS, Richard to Big Head, relationship 1 of 5`.
- A legend toggle: `button` named `Hide <name>`, `aria-pressed="true"` while hidden.
- A relationship's card: `dialog` named by its type and described by its ends; a node's details card by the node's name.
- The top bar's home link: `link` named by the app. An empty or refused note: `status`. An error: `alert`. A tooltip: `tooltip`.
- The icon buttons: `Zoom in`, `Zoom out`, `Fit to view`, `Box select`, `Lasso select`, `New query tab`, `Keyboard shortcuts`, `Switch to light theme` or `Switch to dark theme`, and `Change style of <label>`.
- A label's colour dot (`.gu-swatch`) carries its drawn colour in `data-colour` as a hex value, under a `ThemeProvider`.

What a selection, hover or highlight dims is faint on purpose (about 1.6:1 in dark, 1.5:1 in light, 1.3:1 for the rest of a `match`): the dimmed nodes stay in the keyboard cursor's reach and in the results table.

</details>

## Theme

The theme is `document.documentElement.dataset.theme`, `"dark"` or `"light"`. `ThemeProvider` opens dark, stores the choice in `localStorage` under `grafeo-theme`, and doesn't follow `prefers-color-scheme`; `ThemeSwitch` (in `TopBar`) toggles it. A switch only changes the attribute: the graph keeps its layout, zoom and selection.

Colours are CSS custom properties named `--gu-<token>`, and class names start with `gu-`. An app's own markup can use `gu-input` (a field in the package's look), `gu-input-sm` (the small button's height and font), `gu-eyebrow` (the small uppercase heading), `gu-sr-only` and `gu-float` (a control over the graph). `style.css` hides every element with the `hidden` attribute.

<details>
<summary><strong>The stored theme from the first frame</strong></summary>

Set the attribute before the app loads, in a small script in `<head>`:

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

</details>

## More entries

- `@grafeo-db/ui/testing`: stand-ins for unit tests in jsdom, which has no WebGL.
- `@grafeo-db/ui/headless`: the parts' logic without React, Sigma or CSS: `selectAllInput`, `pca3`, `principalAxes` and the layout-quality helpers.
- `@grafeo-db/ui/sample`: the Grafeo home page's sample graph as data.
- `@grafeo-db/ui/brand/`: the Grafeo mark as a favicon, `favicon.svg` (light and dark) and `favicon-32.png`.

The subpaths' types resolve with `moduleResolution` set to `bundler`, `node16` or `nodenext`.

<details>
<summary><strong>Testing</strong></summary>

`GraphViewStub` and `GraphView3DStub` record their props (`.props`, `.renders`, `.reset()`), draw the "Graph canvas" group and call `onReady` once per result. GraphViewStub's api is smaller: `graph` answers only `hasNode`, `order` and `size`, `sigma` is undefined, and `settled()` resolves at once. `installDomShims({ matches })` adds what jsdom lacks (`matchMedia`, `scrollIntoView`, `CSS.supports`, the popover API, `<dialog>`) and returns a function that undoes it. The package's selects are buttons with a listbox: `chooseOption(user, combobox, option)` opens one and clicks the option by its name (a string or a pattern), for any `user` with a `click`, such as user-event's.

```tsx
import { PHONE_QUERY } from "@grafeo-db/ui";
import { chooseOption, installDomShims } from "@grafeo-db/ui/testing";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

// vi.mock runs before the file's imports, so the stub is imported inside it
vi.mock("@grafeo-db/ui", async (original) => {
  const { GraphViewStub } = await import("@grafeo-db/ui/testing");
  return { ...(await original<object>()), GraphView: GraphViewStub };
});
installDomShims({ matches: [PHONE_QUERY] });
// After a render, GraphViewStub.props holds what the app gave the graph view

// A select is a button and a listbox: open it, then click the option by its name
export async function chooseLanguage(language: string) {
  await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "Query language" }), language);
}
```

In Playwright, the same two steps, where `selectOption` worked on a native select:

```ts
await page.getByRole("combobox", { name: "Query language" }).click();
await page.getByRole("option", { name: "Cypher" }).click();
```

</details>

<details>
<summary><strong>The sample graph</strong></summary>

`sampleGraph` (34 nodes, 67 relationships), `samplePositions` (in a 620 by 400 `viewBox`), `sampleStyles`, `sampleEdgeTone`, `sampleQueries` with `sampleMatch(columns, rows)`, `toInserts()` (the GQL that loads it) and `sampleResult()`, the whole sample at its positions:

```tsx
import { sampleEdgeTone, samplePositions, sampleResult, sampleStyles } from "@grafeo-db/ui/sample";

// Once, outside the component: a new result on each render would lay the graph out again
const sample = sampleResult();

<CategoryProvider initialStyles={sampleStyles} shapes>
  <GraphView result={sample} layout="given" viewBox={samplePositions.viewBox} stage="surface" labelFont="sans" edgeTone={sampleEdgeTone} arrows={false} />
</CategoryProvider>
```

</details>

<details>
<summary><strong>The app icon</strong></summary>

With a bundler, import the URLs; React 19 puts `<link>` elements in the `<head>` wherever they render:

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

Without one, copy the files from `node_modules/@grafeo-db/ui/dist/brand/` next to the page and link them in its `<head>`.

</details>

## Bundling and CSP

The graph views come from [kosmeo-view](https://www.npmjs.com/package/kosmeo-view), which npm installs with this package. Their layouts run in Web Workers that ship as files beside kosmeo-view's `index.js`, with kosmeo's `kosmeo_bg.wasm`, loaded through `new URL("…", import.meta.url)`. Vite, webpack 5 and Rspack emit them. A production build needs nothing more.

`style.css` opens with `@import "kosmeo-view/style.css"`: the app's bundler (Vite, webpack, esbuild) resolves it to the stylesheet of the kosmeo-view the app installed, and Grafeo's rules and tokens follow it, so Grafeo's colours win. A page without a bundler links `kosmeo-view/dist/style.css` before `style.css`.

<details>
<summary><strong>Vite's dev server</strong></summary>

No `optimizeDeps` setting is needed: with kosmeo-view 0.4.1 the dev server pre-bundles this package and kosmeo-view as it does any dependency, starts the layout workers and serves `kosmeo_bg.wasm` as `application/wasm`. An app that copied the `exclude` and `include` lists from an earlier version of this README can drop them.

</details>

<details>
<summary><strong>Content Security Policy</strong></summary>

The parts run under a strict policy with these allowances:

- `font-src 'self'`: the fonts ship as `woff2` files next to `style.css`.
- `worker-src 'self'`: kosmeo-view's layout workers. A page that refuses them gets the same layout on the main thread, in slices of 6 ms.
- `script-src 'self' 'wasm-unsafe-eval'` and `connect-src 'self'` in the worker's own policy, when a server sends one policy on every response; without them kosmeo runs its JavaScript build, about half as fast. A policy sent only with the page leaves the worker free.
- `style-src 'self' 'unsafe-inline'`: CodeMirror and UI SDK add a `<style>` element. With split directives that is `style-src-elem`; `style-src-attr` can stay `'none'` unless the markup is server-rendered.

</details>

## Develop

`npm test` runs the unit tests and `npm run e2e` the Playwright tests. The Playwright tests run in Playwright's Linux image through Docker (`scripts/e2e.sh`), on a developer's machine as on CI, so every screenshot is checked against baselines written with the same Chromium and fonts; local e2e needs Docker running, as kosmeo-view's does. `npm run e2e:serial -- --update-snapshots=all` rewrites the baselines.

## Licence

Apache-2.0 for the code. The bundled fonts, Instrument Sans and JetBrains Mono, are under the SIL Open Font License 1.1 (`dist/OFL-instrument-sans.txt`, `dist/OFL-jetbrains-mono.txt`); `dist/THIRD-PARTY.txt` holds the licences of the packages npm installs with this one.
