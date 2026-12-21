# Changelog

All notable changes to @grafeo-db/ui, the shared React parts for the Grafeo apps.

## [0.6.1] - 2026-12-21

Fix release: the workbench passes axe on its query tabs and results, a syntax error keeps its marker under the text it marks, an empty or write result says so, and the selection's CSV and timestamps hold what the table shows. Before upgrading: a results table's node button is named `Person Richard` where it was `Richard`, a timestamp on a whole second drops its `.000000`, and the legend's rows are 24 px apart, so tests that find a node button by its exact name and screenshot baselines of a graph need updating.

### Added

- **`QueryResult` takes `counters`**: grafeo-server's write counters (`nodes_created`, `edges_created`, `properties_set` and the rest), with which a write without rows says what it changed in the graph views ("Created 2 nodes and 1 relationship."). `writtenText(counters)` gives that text and `EMPTY_RESULT_NOTE` the note for a result with no rows, from the root and `/graph`.

### Changed

- **A node button in the results table is named as it reads**: `Person Richard`, label then name, where it was `Richard` (WCAG 2.5.3, Label in Name). Tests that find it by its exact name add the label.
- **A timestamp on a whole second has no fraction**: `2026-12-20T11:46:43Z`, where it was `2026-12-20T11:46:43.000000Z`; any other timestamp keeps every microsecond.

### Fixed

- **The query tab list passes axe**: the close buttons sit outside the `tablist`, which now holds only its tabs (axe's critical `aria-required-children`). A close button still shows on the active, hovered or focused tab and closes it on a click.
- **An empty or write result no longer points at an empty table**: the graph views say "The query returned no rows." or, given `counters`, what the write changed, in 2D, 2.5D and 3D. They said "This result has no nodes or relationships. The table shows it.", and 3D said "Nothing to show yet. Run a query."
- **A syntax error's marker stands under the text it marks**: `StateNote`'s error shows the message's first line as text and the rest, the source line with its `^^^`, in a left-aligned mono block that scrolls sideways when wider than the note.
- **A long status no longer cuts the language and model**: of `StatusBar`'s `start` items only the first gives way, with an ellipsis and its full text as its title.
- **The selection table's CSV holds what the table shows**: Download CSV writes a point, a timestamp and a decimal as their text (`52.3676, 4.9041`, `2026-12-20T11:46:43Z`, `12.50`), where it wrote their `{"$point": ...}` tags. Copy CSV in the results keeps the tags, as before.
- **A new query tab puts focus in the editor**: in an `AppShell`, a tab added with + focuses the query editor, so typing writes its query.
- **Ctrl+Enter runs from anywhere in the workbench**: in an `AppShell`, Ctrl+Enter or Cmd+Enter runs the query with focus on a tab, the results or the sidebar, as in the editor. It does nothing while a page or a drawer covers the editor.
- **A long path's note keeps to three lines**: under the graph's tools, so a path through many nodes no longer covers the graph and its controls. The badges on the graph show each leg, and a screen reader hears the whole note.
- **Colour dots are 24 px targets**: the kit's swatch buttons in the legend, the schema list and the label chips grow from 20 px to 24 px around the same dot, and the legend's rows from 22 px to 24 px apart (WCAG 2.5.8).
- **The browser draws its own parts in the theme**: `color-scheme` is `dark` in the dark theme and `light` in the light one, so scrollbars and native controls match.

## [0.6.0] - 2026-12-21

Kit, points and selection release: the graph views move to kosmeo-view 0.4.1, with lasso select, the path in 3D and place by location; grafeo 0.6.4's points and timestamps show in the results and the inspector, and in the forms where an app adds `"point"` to their `types` (grafeo marks the `$point` tag experimental, so its reading may change in a later 0.6.x); and new opt-in parts show and act on a multi-selection: a selection bar, a selection table with CSV download, the Inspector's summary of several items, a working set with expand, remove, keep only and one undo, and stage shortcuts listed in the help. Before upgrading: `highlight` now moves the camera to its matches, `onSelectMany`'s `by` can be `"lasso"`, the 3D view's arrow keys step between nodes, and kosmeo 0.4 places a `classic` layout's nodes elsewhere, so screenshot tests of a laid-out graph need new baselines. The package's selects are the kit's `Select` and its text fields listen to `input`, so tests pick an option with `chooseOption` or a click and fire `input`, not `change`; `ConfirmDialog` is now an `alertdialog`, found by that role, which a backdrop click no longer closes and which opens with focus on Cancel or on its typed-name field.

### Added

- **Entry points by function**: `@grafeo-db/ui/editor`, `/results`, `/inspector`, `/editing`, `/shell`, `/graph` and `/parts` export the parts by what they do. A name two entries export is one binding, and every import from the root keeps working.
- **Two facades by environment**: `/app` is the root under a full app's name, and `/page` exports the results, the parts and the theme for a static or docs page, styled by `page.css` (every part but the shell, 6.4 KB gzipped against `style.css`'s 8.3 KB).
- **Form parts**: `TextInput`, `NumberInput`, `Checkbox`, `CheckboxGroup`, `FileInput` and `FieldSet` join `Field` in `/parts`, on UI SDK and in the package's look. `NumberInput` keeps its text as typed (`52.3676`, `1.000`), and Up, Down, Page Up and Page Down step it on its `step`'s grid.
- **The kit's `Select` is exported**: from `/parts` and the root, a button with a listbox; inside a `Field` the field's label names it and its error marks it.
- **Point values show as places**: a grafeo 0.6.4 `$point` shows as the kit writes it (`52.3676, 4.9041`, `x 3, y -0.5`) in `ResultsTable`, `DataTable` and the `Inspector`. A list of points, Copy CSV and the JSON keep the tag.
- **Points are typed in the forms that offer them**: `PropertiesForm`, `ModelCard` and `Inspector` take `types`, and with `"point"` a point is a system and a text field per coordinate, checked as grafeo reads it and written as its `$point` tag. Without it nothing changes, and a stored point stays a read-only map row.
- **`readPoint` checks a point as grafeo reads one**: in `/editing`, with a message and the coordinate at fault for each refusal; `parseInput`, `valueType` and `valueText` read and write the `"point"` type.
- **Place by location**: the root and `/graph` export the kit's `locationOf`, `pointOf`, `pointText`, `GraphPoint` and `PositionOf`, and `positionOf={locationOf}` on `GraphView`, `GraphView3D` or `GraphStage` draws nodes at their points, on a map in 2D and a globe in 3D. `/results` exports `pointOf` and `pointText`.
- **Timestamps show as dates**: `{"$timestamp_us": n}` shows as ISO 8601 in UTC with every microsecond (`2026-12-20T11:46:43.123456Z`), and `$date`, `$datetime`, `$zoned_datetime`, `$time` and `$duration` as their text, in the same three parts. `temporalText` in `/results` gives that text for an app's `formatCell`.
- **Grafeo's other tagged values show as text**: `$float` as its name (`NaN`, `Infinity`, `-Infinity`), `$decimal` as its digits, `$bytes` as `4 bytes` with the base64 in the title, `$term` as N-Triples writes it (`<http://example.org/a>`, `"Pomme"@fr`), `$gcounter` and `$pncounter` as their total and `$path` as `path (2 relationships)`, in `ResultsTable`, `DataTable` and the `Inspector`. Copy CSV and the JSON keep the tags.
- **A working set holds what the graph shows**: `useWorkingSet(result, options)` in `/graph` gives the 2D and 3D views and the `Inspector` one selection, with `expand`, `remove`, `keepOnly`, `focus` ("Show neighbours only"), pins and one `undo`. In 2D no shown node moves and undo puts removed nodes back where they were; `onExpand` is the app's query, against the database the result came from.
- **The selection bar**: `SelectionBar`, in the views' `tools`, shows "12 selected" with Expand, Query and Clear from two selected nodes, Undo named for the last change ("Undo remove"), and one polite status for every outcome.
- **The selection table**: `SelectionTable`, a part the app places, lists the selected nodes and relationships in two tabs, sortable and filtered, with Download CSV, Keep only, Remove and Expand, all on the tabs' line from 760 px wide. A row opens its item in the `Inspector`, and Back returns to the row.
- **The Inspector sums up a selection**: with `selection` and two or more items, its tab counts the nodes by label and the relationships by type within, out of and into the selection, with each numeric property's count, sum, minimum and maximum. A node's details take `onFocusNode`, `onExpand`, `onPin`, `onUnpin` and `onRemove`.
- **The stage's keys**: `useStageShortcuts` adds B (box select), S (lasso select), L (labels), F (fit) and Escape (clear the selection) while the graph shows, never while typing, in a popover or under a dialog, and lists them for `ShortcutHelp`. `ShortcutHelp`'s `characterKeys` adds a switch that turns the single-key shortcuts off, after a reload too.
- **Query parameters are typed in rows**: `QueryParameters` in `/editor` takes and gives a query's parameters as grafeo 0.6.4's JSON `params` (string, integer, float, boolean, null, point, timestamp and JSON rows), one line per row where the part is 600 px wide or more, a point's system and coordinates included. `paramsJson` writes the object with a bigint for an integer past 2^53, and `parseParamsJson` reads it, or a server's answer, back exactly.
- **`DataTable` sorts and takes one Tab stop**: `sortable` puts a sort button with `aria-sort` in each header (numbers and bigints compared exactly, empty values last), `oneTabStop` makes the row buttons one Tab stop with Up, Down, Home and End, and `rowLimit` caps the rows.
- **`nodesInPolygon` is exported**: from the root and `/graph`, beside `nodesInBox`, for an app's own lasso.
- **`Dialog` takes `onSubmit`**: its body and footer are then one form, so Enter in a field and a footer button of `type="submit"` both submit.
- **`Choice` takes `null` and an option `detail`**: `null` chooses none, for a field that holds a value no option has, and `detail` adds a second line, such as a backup's epoch and age.
- **`QueryEditor` takes `onHistoryStep`**: Ctrl+Up or Cmd+Up calls it with `1` and Ctrl+Down or Cmd+Down with `-1`, ahead of the editor's own keys.
- **`chooseOption` in `@grafeo-db/ui/testing`**: opens one of the package's selects and clicks an option by its name, for Testing Library tests.
- **Lasso select in 2D**: with `onSelectMany`, `GraphView` and `GraphStage` show a Lasso select toggle above Box select, and `selectionMode` takes `"lasso"`. Escape cancels a lasso under way.
- **A multi-selection reports its relationships**: `onSelectMany` gets a third argument, the relationships drawn between the selected nodes, each as its `id` or `[source, target]`.
- **Ctrl+click and Cmd+click add to a selection**: as Shift+click does, in 2D and 3D; Cmd+click on macOS, Ctrl+click elsewhere.
- **A search steps through its matches**: `highlightIndex` centres one match of `highlight`, and `onHighlightMatches` gives the matches' ids each time they change.
- **The path draws in 3D**: `GraphView3D` takes `selectedIds`, `onSelectMany`, `directed` and `onFindPath` as `GraphView` does, and `GraphStage` lights the path there in place of its note.
- **The 3D view names its nodes**: the node under the mouse says its name at any size, and on the canvas Home, End, Enter and Escape work as in 2D.
- **`hide` takes several types**: `hide={{ node: ["City", "Place"], edge: "NEAR" }}` in 2.5D and 3D, and `onHideResult` also gives `hiddenTypes`.
- **`print` draws four shapes**: under the `print` preset, the 8 category slots are circles, squares, triangles and diamonds in 2D, in the legend and on the details card. The style popover offers Triangle.

### Changed

- **`highlight` moves the camera to its matches**: the view frames them each time they change, zooming in up to 4 times past the fit, where the camera stayed put before.
- **`onSelectMany`'s `by` can be `"lasso"`**: as can `selectionMode` and `onSelectionModeChange`'s mode. Code that handles only `"box"` and `"click"` needs a case for it.
- **Arrow keys step between nodes in 3D**: they turned the view before; Shift with an arrow does that now.
- **`hide` is dropped on layouts that refuse it**: `tree`, `radial` and the other structured layouts draw without layers instead of an error.
- **Relationships through the hidden layer are solid and light**: in 2.5D and 3D, thinner than the rest and at half their alpha, instead of dashed.
- **Graphs are laid out anew**: kosmeo 0.4 places a `classic` layout's nodes elsewhere than 0.3 did, and `hide: "auto"` picks the type that takes out the most nodes and relationships (Company in the demo's graph, where it was KNOWS).
- **The package's selects are the kit's `Select`**: in `PropertiesForm`, `ModelCard`, `ImportPanel`, `VectorPanel` and `QueryEditor`'s language picker, a button with a listbox in place of a native select. Tests that call `selectOption` or `selectOptions` on them click the option instead, through `chooseOption` or the README's Playwright recipe.
- **Text fields listen to `input`**: the forms', panels' and `ConfirmDialog`'s fields are `TextInput`, so a Testing Library test fires `input`, not `change`, to type into them.
- **`ImportPanel`'s file is a `FileInput`**: it refuses a file the format's `accept` rules out, and its text is UI SDK's `Textarea`. Its label now names a button, so a test uploads to its `input[type="file"]`, with `pointerEventsCheck: 0` in user-event.
- **`PropertyType` gains `"point"`**: an exhaustive switch over it needs a case.
- **`ConfirmDialog` is an alert dialog**: tests find it by `role="alertdialog"`. It opens with focus on Cancel, or on its typed-name field, and a press on the backdrop no longer cancels it; `onCancel` runs on Cancel and Escape.
- **`Dialog` runs on UI SDK**: same props and `.gu-dialog` classes, and a press that starts in a field and ends on the backdrop no longer closes it. Inside, it is a `div` with `role="dialog"` in the top layer, and the backdrop is `.gu-dialog-backdrop` in place of `::backdrop`.
- **`Field` runs on UI SDK**: same props; a click on its label also focuses a `TextInput`, toggles a `Checkbox` or opens a `Select`, and the control keeps its place when an error appears, so typing goes on.
- **A `Dialog` in jsdom needs `installDomShims`**: a `Dialog` or `ConfirmDialog` opens through the popover API, which jsdom lacks, so a unit test that finds one calls `installDomShims()` from `/testing` before it renders. The shims now also cover `CSS.supports`, which UI SDK's modal dialogs call.
- **Vite's dev server needs no settings**: with kosmeo-view 0.4.1 it pre-bundles this package and kosmeo-view, starts the layout workers and serves `kosmeo_bg.wasm` as `application/wasm`, so the `optimizeDeps` lists the README asked for since 0.5.x can go.
- **A bigint is written as a JSON number**: `toJson`, the JSON tab, Copy JSON and a list or map in Copy CSV and the tables write `9007199254740993`, where they wrote `"9007199254740993"`, so a copy reads back as the number the server sent.
- **A results table brings neither CodeMirror nor graphology**: an app that imports `ResultsTable` without `QueryEditor` bundles 45 KB of gzipped JavaScript, down from 138 KB. The query languages are made when the editor first uses them, and the kit's parts come from `kosmeo-view/parts`.

### Removed

- **`ThemeProvider`'s `palettes`**: deprecated since 0.5.0; pass `preset` instead.

### Fixed

- **Negative numbers can be typed on iPhones**: a number value in `PropertiesForm` opens the full keyboard, as do a point's coordinates and a `NumberInput` that can go below 0, since iOS's decimal keypad has no minus.

### Dependencies

- **kosmeo-view 0.4.1** (requires `^0.4.1`): lasso select, the path in 3D, search steps, `print`'s shapes and the `kosmeo-view/parts` entry without the graph views, on kosmeo 0.4.

## [0.5.2] - 2026-12-09

Patch release: a `GraphView` given its nodes after it mounts frames them again. Apps on 0.5.1 that show a `viewBox` graph after a start-up, as the Playground does, should upgrade.

### Fixed

- **A `viewBox` graph given after mount is framed**: with `layout="given"` and a `viewBox`, nodes that arrive after the view mounts are drawn at their places, where 0.5.1 drew them all at one point when the fit ran before the first frame.

### Dependencies

- **kosmeo-view 0.3.3** (requires `^0.3.3`): its `viewBox` fit reads the graph only after it is framed.

## [0.5.1] - 2026-12-09

Sample release: the sample graph fills its frame and stays readable on a phone. No API changes, but `samplePositions` holds new places: a page that draws the sample shows it larger, and with kosmeo-view 0.3.2 graph views place some captions on another side of their node, so screenshot tests of a graph view need new baselines.

### Fixed

- **The sample fills its frame**: `samplePositions` reaches every edge of the 620 by 400 view box inside its padding, where the drawing stopped at y 286 of 364 and left an empty band below it.
- **The sample reads on a phone**: at a 390 px phone's scale no two captions overlap, where 0.5.0's places had 41 overlaps, and none runs past the view box's right edge. On desktop the drawing has 29 crossings and 2 captions behind a line.

### Dependencies

- **kosmeo-view 0.3.2** (requires `^0.3.2`): with `viewBox`, `GraphView` fits the box, keeping its aspect, into the room the legend and the view's tools leave clear, so a sample that fills its frame is not drawn under them. Captions in views of up to 300 nodes take a side of their node that no edge crosses.

## [0.5.0] - 2026-12-08

Views release: the graph views now come from kosmeo-view 0.3.1, and an app gives them its own names, colours and storage keys. Every export works as in 0.4.1, except that `onSelectMany` gets a second argument and a selection or hover no longer dims a lit `match`; `ThemeProvider`'s `palettes` is deprecated in favour of `preset`, and the views' workers and `kosmeo_bg.wasm` now ship in kosmeo-view's folder, which a strict CSP or a Vite dev-server config may need to allow. The light theme's `status-warn` text and the `status-ok` and `status-warn` dots stay below their contrast targets, a known issue fixed in a patch.

### Added

- **An app passes its own colours**: `ThemeProvider` takes `preset`, a kosmeo-view preset name or object with a palette and tokens per theme; the default is Grafeo's, `{ light: LIGHT, dark: DARK }`.
- **`LIGHT` and `DARK` carry every design token**: besides the graph palette, each has `tokens`, Grafeo's 76 design tokens by name (the `--gu-` variables without the prefix), with the values `style.css` sets.
- **An app names nodes and relationships**: `CategoryProvider` takes `caption` (a node to its name) and `relationshipCaption` (a relationship and its ends to its name), and the 2D and 3D views, `NodePopover`, the highlight search and the keyboard read-out use them. The defaults are `displayName` and `relationshipName`.
- **`relationshipName` takes a caption**: its third parameter names the ends (default `displayName`).
- **An app keeps the fly help under its own key**: `GraphView3D` and `GraphStage`'s `view3d` take `flyHelpKey`, the `localStorage` key that records the help was seen (default `grafeo-fly-help`).
- **The views draw without providers**: `GraphView`, `GraphView3D` and `GraphStage` with no `ThemeProvider` or `CategoryProvider` above draw in the dark theme with categories of their own, where they threw ("useTheme needs a ThemeProvider above it").
- **The database completes a path**: `GraphView` and `GraphStage` take `onFindPath` and `directed`; with `onFindPath`, the path through the selected nodes offers "Find in the database", and the app merges what its query finds into its result with `mergeGraph`. `findPath`, `mergeGraph` and the `FindPathRequest`, `FindPathAnswer`, `PathLeg` and `PathStatus` types are exported.
- **A timeline filters the graph by date**: `Timeline` takes a `result` and draws a histogram of a date property with a range brush and play; Grafeo's DATE, DATETIME and TIMESTAMP values count as dates from every transport, so `property="auto"` picks them (`grafeoTimeValue` reads one). Pass its `onShownChange` value to `GraphView`'s `shown`, which fades or hides the rest in 2D and 2.5D.
- **`onSelectMany` says how the nodes were picked**: `GraphView` calls it with a second argument, `by`, `"box"` for a box selection (also after Shift+clicks added to it) or `"click"` for nodes picked one by one, which draw a path. A handler that takes only the ids works as before; a test that checks the exact call arguments sees the new one.

### Fixed

- **A refused query shows in 3D**: `GraphStage` in 3D shows the refusal that `view.refused` gives (unauthenticated or forbidden), where it showed the empty note.
- **The table and inspector use the app's caption**: under a `CategoryProvider` with `caption`, `ResultsTable` and `Inspector` name a node with it, so a node is named as in the views. Apps without a caption see no change.

### Changed

- **`style.css` imports kosmeo-view's stylesheet**: it opens with `@import "kosmeo-view/style.css"`, which the app's bundler resolves to the installed kit's styles; Grafeo's rules and tokens follow and win. A page without a bundler links `kosmeo-view/dist/style.css` before `style.css`.
- **A selection or hover keeps a lit `match` lit**: in `GraphView`, only a search dims nodes and relationships that a `match` lights; selecting or hovering one no longer dims the rest of the match. An app that wants the 0.4.1 look drops its `match` while something is selected.

### Deprecated

- **`ThemeProvider`'s `palettes`**: still accepted, laid over Grafeo's preset with Grafeo's tokens, with one warning in development; it goes in 0.6.0. Pass `preset` instead.

### Dependencies

- **kosmeo-view 0.3.1** (requires `^0.3.1`): the graph views, the theme and categories, the timeline and the path search, new; it brings kosmeo 0.3.0, sigma, graphology and three.js with it.
- **kosmeo, sigma, @sigma/node-border, graphology, graphology-layout and three** are no longer direct runtime dependencies; kosmeo-view brings what the views need (were `^0.2.1`, `4.0.6`, `^4.0.0`, `^0.26.0`, `^0.6.1` and `^0.187.0`).

## [0.4.1] - 2026-12-06

Fixes release: a layout stopped by its time limit is drawn finished again, a fold's chevron points the usual way, and the README is cleaned up. Nothing in the API changes.

### Changed

- **The README is shorter**: it opens with the Grafeo banner, lists each part in one line and folds the reference into sections, at 27 KB instead of 42 KB. Every documented prop, name and allowance stays.

### Fixed

- **A layout stopped by its time limit is drawn finished**: on a large graph or a slow machine, a run that reached `layoutCapMs` could show its last progress frame instead of kosmeo's finished layout, with `drawing().stopped` null. It now ends on the finished layout and reports how far it got.
- **A fold's chevron points right when closed and down when open**: the chevron of a sidebar section's `.gu-fold-trigger` pointed up when closed, the reverse of the usual disclosure.

## [0.4.0] - 2026-12-06

Layout release: kosmeo lays graphs out, with its classic preset as the new default, drawn at 1,000 and 9,001 nodes in 0.35 to 0.95 s where ForceAtlas2 ran to its 3 s cap. ForceAtlas2 is removed, so positions differ from 0.3.4's and `layout="force"`, `layoutIterations` and `reducedMotionSyncMax` are gone (see Removed for what replaces them). React 19.2 is the new floor, graphs draw by their density by default (fainter edges and smaller nodes where they crowd; see Changed to turn it off), and a page with a Content-Security-Policy needs `worker-src 'self'` for the layout workers.

### Added

- **kosmeo lays the graph out**: `layout` takes kosmeo's twelve presets ("classic", "kosmeo", "stress", "multilevel", "springs", "focus", "layered", "tree", "radial", "balloon", "grouped", "circle"), as `LayoutName` lists them, run in a module worker on its WebAssembly build, or its plain-JavaScript build where the page refuses WebAssembly. On the ladder of test graphs (1,000 to 20,000 nodes, two families) classic is on par with or better than ForceAtlas2 on crossings, overlaps, edges through a node and stress at every size, in 211 to 1,503 ms from the call to done.
- **The graph follows a dragged node**: with `classic` in 2D and 2.5D, the nodes up to 3 hops from a dragged node move with it, while the layout runs and once it is done, and every other node stays exactly where it is; `unpin(id)` frees a dropped node and the graph settles around it. Under other presets the node moves alone and a drag stops a running layout, as in 0.3.4.
- **kosmeo's own options**: `layoutOptions` (`LayoutEngineOptions`) passes kosmeo's options over the ones the view sets, so the app's value wins.
- **A refused layout says so**: a preset kosmeo refuses (a size or option it doesn't take) runs again as classic with the view's own settings, then on a circle, and `onLayoutFallback` gets a `LayoutFallback` (`preset`, `ran`, `error`, `code`, `detail`). The stage shows the reason under the app's note, as `layoutFallbackNote` words it ("Shown with classic instead of focus: …").
- **The 2.5D view**: `hide` (`HideChoice`) puts a node or relationship type on a lower layer, drawn faint, with the paths through its nodes as dashed relationships; "auto" lets kosmeo pick the type that removes the most crossings, and `onHideChange` hears the choice. `derivedEdgeOf` tells a dashed relationship apart, and `DerivedRelationshipCard` shows its ends and the node it goes through.
- **A warm edit**: `relayout="warm"` lays an edit out with kosmeo's warm start under a kosmeo layout, so nodes move half an edge on average at most while pins and the camera stay; under any other layout it is "none".
- **An app decides what a category is**: `CategoryProvider` takes `categoryOf` (`CategoryOf`, a node to a category name or null), and every view under it reads that one function: the 2D and 3D graphs, the legend, the table's chips, the style popover and the colour slots. The default is still the first label; null draws the node in Other, as a node with no label.
- **A graph can be placed without a view**: `layoutPositions(result, preset, options)` lays a `QueryResult` out with a kosmeo preset (default "classic"), in the view's worker, and resolves to each node's position by id, so an app places a sample with kosmeo without importing it. `EnginePreset` is exported for its argument.
- **An app orders the cards' properties**: with `propertyOrder` on `CategoryProvider`, `NodePopover` and the details cards list those keys first, then the rest in the engine's order.
- **The final positions ease in up to 5,000 nodes**: when a layout finishes, the graph moves from its last drawn frame to the final positions over 160 ms instead of jumping; larger graphs, and reduced motion, swap them in as before.
- **An app keeps properties off the cards**: with `hideProperties` on `CategoryProvider`, `NodePopover` and the details cards leave those keys out; the inspector still shows them.
- **kosmeo lays the 3D view out**: `GraphView3D` takes `layout` as a 2D preset name and kosmeo lays it out in 3D, run in kosmeo's worker; the 3D names stay accepted ("cone" is "tree", and "ball", "orbit", "stack", "onion", "bubble" and "islands" are circle, focus, layered, radial, balloon and grouped). Every preset lays out in 3D, kosmeo, stress and springs each with its own energy in space (springs with classic's forces from 1,000 nodes, as in 2D); a layout the installed kosmeo refuses is drawn with classic, which the stage, `drawing()` and `onLayoutFallback` say.
- **The graph switches between 2D, 2.5D and 3D**: `GraphStage` draws `GraphView` or `GraphView3D` by `dimension` ("2d", "2.5d", "3d"), and with `onDimensionChange` puts `DimensionSwitch` and a hide menu at the head of the view's tools. A layout keeps its pick across a switch, and hide starts at "auto" in 2.5D and off in 3D.
- **A type hides in 3D too**: `GraphView3D` takes `hide` and `onHideResult` as the 2.5D view does, and kosmeo lays the hidden type out behind the rest, drawn faint, with the paths through it as dashed relationships; selecting a node draws its neighbours whole. A change of the hidden type lays the graph out again from the start.
- **The 2.5D view says what it hid**: `onHideResult` on `GraphView` gets the type on the lower layer, or null when nothing was worth hiding, which `GraphStage` shows as "Hide: nothing worth hiding".
- **A layout's 3D name**: `threeDName("tree")` is "cone", and `twoDName` maps back.
- **The 3D view flies**: a Fly toggle beside Fit switches `GraphView3D` to first-person: the arrow keys move along the view and strafe (Shift 3 times as fast), the wheel moves forward and back, and the mouse looks with pointer lock, or by dragging where the page has none. Esc frees the pointer, then leaves fly mode; Fit frames the graph and stays in it, and its help opens once (`localStorage` key `grafeo-fly-help`).
- **A dense graph keeps its nodes readable**: `GraphView` and `GraphView3D` take `edgeAlpha`, `edgeTint`, `nodeScale` and `edgesOnMove` (and `depthCue`, fog in the background colour, in 3D), each "auto" by default, "off" or a value (`DensityLook`). On auto, edges fade once their ink covers a quarter of the stage (to 0.05 at the faintest), nodes shrink where they crowd (to 0.3 at the least), and above 20,000 edges the edges hide while the camera moves.
- **The 3D spheres are sized at the fitted view**: on auto, `GraphView3D` scales its spheres so that three in four cover no neighbour by more than a third of a diameter, from 0.3 up to twice their size, and grows them only until their median radius reaches 4 px. The home sample draws at its old size, and on 9,001 nodes a tree or radial shell grows them 1.3 to 2 times.
- **A view says how it draws**: `drawing()` on `GraphViewApi` and `GraphView3DApi` gives the `Drawing` auto chose (edge alpha, tint, node scale, edges on move) and the measures it went by, so an app or a test reads the choice.
- **A note for a renderer that fails to load**: `GRAPH_LOAD_NOTE`, with the error after it, where the view said WebGL was turned off.

### Changed

- **The default layout is kosmeo's classic**: `layout` defaults to "classic" where it was "force". First load draws 1,000 nodes in 349 to 372 ms and 9,001 in 926 to 954 ms (page start to drawn, production build), where ForceAtlas2 took 3,245 to 3,613 ms.
- **The 3D view's default layout is classic**: `GraphView3D` without `layout` is laid out by kosmeo's classic, as `GraphView` is, where its own force layout ran; its worker (`layout3d.worker-*.js`) is gone from the package. Where kosmeo refuses classic, the view shows kosmeo's reason in place of the graph.
- **The layout time limit is 30 s**: `layoutCapMs` defaults to 30,000 ms (was 3,000), and 0 or null sets no limit; `GraphView3D` takes it too, for its kosmeo layouts. kosmeo's own preset does its full crossing work at every size (about 40 s at 1,000 nodes in a browser), so a large graph meets the limit.
- **A small result keeps its size**: `GraphView` draws a small graph at no more than 3 px per layout unit, centred, where 3 to 5 nodes were stretched corner to corner (a 3-node relationship drew at 14 times its length); the 34-node sample and larger graphs fit as before. `fitNatural={false}` stretches it to the stage again.
- **Graphs draw by their density by default**: a relationship between two nodes of one category takes that colour, half mixed into the grey, wherever a graph has 2 categories or more, and dense graphs draw fainter edges and smaller nodes. Set `edgeTint`, `edgeAlpha` and `nodeScale` to "off" for 0.3.4's drawing.
- **An expansion keeps every node shown before in place**: under every layout, kosmeo's classic places only the new nodes within about 2 edge lengths of the anchor, and the others don't move.
- **`LayoutName` widens**: it takes kosmeo's preset names, so an exhaustive switch over it needs those cases.
- **React 19.2 is the floor**: the peer dependencies are `react` and `react-dom` `^19.2.0` (were `^19.0.0`), for `useEffectEvent`.
- **A page that refuses workers lays out on the main thread**: under `worker-src 'none'`, or without `Worker`, kosmeo runs on the main thread in 6 ms slices, with the worker's positions. At 9,001 nodes that is 1 to 3 long tasks (longest 106 ms) where ForceAtlas2's fallback had 9 to 16 (longest 338 ms).
- **A strict policy needs `worker-src 'self'` and `'wasm-unsafe-eval'`**: the layout workers load from the package's files, so `blob:` is no longer needed, and without `worker-src 'self'` kosmeo lays out on the main thread. A policy that reaches the worker's file without `'wasm-unsafe-eval'` gets kosmeo's plain-JavaScript build, about half as fast (README, Content Security Policy).
- **Under reduced motion a layout is held until done**: the graph shows once, at its final positions, and the layout note shows above 1,000 nodes, as before.
- **The layout workers are files of the package**: kosmeo's workers, for the 2D and 3D views, start from `engine-wasm.worker-*.js` and `engine-js.worker-*.js` beside `index.js` (`new Worker(new URL(…, import.meta.url))`), not from `blob:` URLs, so a policy needs `worker-src 'self'` for them. The main thread no longer loads the 1 MB engine chunk before the worker starts: at 9,001 nodes the layout is drawn about 500 ms sooner (952 ms where 1,455 were, call to drawn, production build); Vite's dev server needs `optimizeDeps` settings for it (README, Bundling).
- **kosmeo's WebAssembly module is a file of the package**: `kosmeo_bg.wasm` ships beside the workers instead of as base64 inside `engine-wasm.worker-*.js` (1,184 KB down to 27 KB), so the package is 289 KB smaller (125 KB gzip). A policy that reaches the worker's file needs `connect-src 'self'` for its fetch of the module (README, Content Security Policy).
- **The sample's places are untangled**: kosmeo's classic preset places the 34 nodes in `samplePositions` anew, so 24 relationships cross where 47 did, no captions overlap, no two nodes sit closer than 30 units and the relationships are a fifth shorter (4,912 units where 6,045 were).
- **A framed caption has a backing in the stage colour**: with `viewBox`, each caption sits on a backing in the stage's colour (`stage`), 1px around its text, so relationships stop at the caption instead of crossing it; a caption faded outside a `match` has none, so the match's relationships always show. Graphs without `viewBox` draw as before.

### Deprecated

- **`MainView` "3d"**: `ViewSwitch` still offers it where an app lists it in `views`; set the dimension with `GraphStage` instead.

### Removed

- **ForceAtlas2 is removed**: `layout="force"` is gone from `LayoutName`; use "classic", the default. A "force" still passed from JavaScript is refused by kosmeo and drawn with classic, said to `onLayoutFallback`.
- **`layoutIterations` is removed**: the synchronous ForceAtlas2 run for tests and screenshots is gone. A test that needs fixed positions passes them with `layout="given"` (each node's `position`), or uses "circular", which runs no layout.
- **`reducedMotionSyncMax` is removed**: under reduced motion kosmeo holds every graph until its layout is done, and the layout note shows above 1,000 nodes.

### Fixed

- **The fit keeps the graph clear of the note and the view switch**: the first fit and Fit in `GraphView` frame the graph clear of the app's note and a `ViewSwitch` laid over the stage too, as they did of the tools and the legend, and `GraphView3D` frames it below the tools, the note and the switch. A lit result's nodes no longer hide under its note.
- **A node named by an IRI shows its local name**: a node with no `name`, `title` or `label` whose id is an http(s) IRI is named by its fragment, else the last segment of its path ("invested-in-russ-hanneman-pied-piper-1"), never by its query, where the whole IRI ran across the graph.
- **Dialogs stay open under StrictMode**: `Dialog` and `ConfirmDialog` no longer close themselves right after opening in a React development build, where they reported `onClose` or `onCancel` unasked.
- **The graph menu takes focus under StrictMode**: `GraphMenu` focuses its first item as it opens in a React development build too, so the arrow keys move in it.
- **The sample's KNOWS queries find every friend**: in `sampleQueries`, "Who Richard knows", "Friends of friends" and "Shortest path" follow KNOWS in either direction, as the graph draws it; "Who Richard knows" now returns 7 people where it returned 4. "Friends of friends" leaves out people already known.
- **Ron works at Pied Piper in the sample**: `sampleGraph` gives Ron's WORKS_AT to Pied Piper, as the demo has it, where it went to Endframe.
- **A layout stopped at its time limit is finished and said**: at `layoutCapMs` kosmeo finishes the run with a clean layout, and `drawing().stopped` gives `{ early: true, fraction }` (`LayoutStopped`), where the run was cut off where it stood and nothing said so.
- **Framed relationships scale with the box**: with `viewBox`, a relationship is 1 box unit wide and a lit one 2, scaled with the box and the zoom as the docs say, where they drew at 1 and 2 px whatever the box's scale (at a box scale of 1.9, a lit relationship now draws 3.8 px where it drew 2). Graphs without `viewBox` draw as before.
- **Framed nodes match the home page**: with `viewBox`, circles and squares draw at the home page's size with a 1.5-unit ring, at any stage width.
- **A node's card names its category as the graph does**: under a `categoryOf` that is not the first label, `NodePopover` and `NodeDetailsCard` (given `node`) lead with the category chip in its colour, then the labels.
- **The app's tools come first in the Tab order**: in `GraphView` and `GraphView3D`, Tab reaches the `tools` float before the graph canvas, as it sits above the canvas on screen; Tab reached the canvas first.
- **A phone tab keeps focus when its content arrives**: when `PhoneTabs` moves focus to a panel with no control yet (the Table tab while its query still runs), focus goes to the panel's first control once one renders, where the browser dropped it to the page.
- **Lists read as lists in the cards**: a list property shows its items comma separated (`Jacob Devlin, Ming-Wei Chang`) where it showed JSON.

### Dependencies

- **kosmeo 0.2.1** (requires `^0.2.1`): the layout engine, new; it loads its WebAssembly or JavaScript build in the layout worker, and only for a kosmeo layout. With 0.2.1 `stress` finishes about three times sooner from 1,000 nodes, so the time limit ends it early on fewer graphs, and `grouped` keeps its group boxes apart.
- **graphology-layout-forceatlas2** is dropped (was `^0.10.1`).
- **sigma 4.0.6** (requires exactly `4.0.6`, was `^4.0.6`): the renderer relies on internals of this version.

## [0.3.4] - 2026-11-29

Fit release: a result that replaces another in the same graph view is fitted where Fit puts it, also a result of one node, after the graph before it settled or while that graph still laid out. The first selection under a folded results header no longer moves the camera.

### Fixed

- **A result swapped into the view is fitted on its own positions**: in a `GraphView` that showed another result, the first fit of a new one could read its positions before Sigma had framed them, so a one-node result landed in a corner of the stage, or off it while the previous layout ran (0.3.3). It now shows where Fit puts it, and `screenOf` and the drawer's pan read the drawn place from the start.
- **A selection under the folded results header stays where it is**: in the simple shell the first node or relationship selected, while the results drawer was folded to its header, was taken for a drawer opening and panned to the middle of the stage (0.3.2). It now pans only when it is under the header or out of view; a drawer that opens over a selection still pans it clear.

## [0.3.3] - 2026-11-29

Fit release: a graph of one node, or of nodes on one row or column, shows in the middle of the stage again, no caption ends on the stage's edge, and the folded legend and a phone tab's count draw and read cleanly. A drawer that opens, folds or resizes now fits the graph again while nothing is selected and the camera is where the last fit put it; a camera the user moved stays.

### Fixed

- **A graph of one node shows in the middle**: a fit made while a drawer covered most of the stage put the node in the sliver above it, and once the drawer folded the node sat above the stage (0.3.2). A drawer change now fits again while the camera is still where the fit left it, and Fit brings the graph back.
- **A graph with no width or no height is centred above a drawer**: one node, every node at one point, or nodes on one row or column are centred in what shows of the stage, as 0.3.1 drew them, and their captions go beside them. A caption too long for either side of the centred graph keeps its room, while the graph keeps at least 85% of its size.
- **No caption ends on the stage's edge**: the placement keeps 4px between a caption and the stage's sides, so a name that would end on the edge goes to the node's other side, or the fit makes room for it.
- **A folded legend is just its header**: the gap under the header that the open list needs is gone while the legend is folded.
- **A phone tab's count reads as "Table, 13 rows"**: the tab takes its whole name as its label, where hidden text inside it was read with a space before the comma.

## [0.3.2] - 2026-11-29

Reach release: relationships can be reached by pointer, touch and keyboard and have a card of their own, read-only cards take focus, captions keep inside the stage, and every relationship draws at 3:1 or more. `GraphView`'s `onSelect` and `ResultsTable`'s `onSelect` can now be called with an edge's id, so an app that looks a selection up as a node handles an id it does not find, and Shift+click hands the single selected node to `onSelectMany` with `onSelect(null)`. The legend's toggles keep the name `Hide <name>` in both states, `EdgeTone` gains `"edge-strong"`, and the faint `"border-strong"` tone draws as `"input"`.

### Added

- **Relationship cells select their relationship**: with `onSelect`, an edge cell in `ResultsTable` and `ResultsPanel` is a 24px button in the table's one tab stop, named by its type and ends ("WORKS_AT, Richard Hendricks to Pied Piper"), that calls `onSelect` with the edge's id.
- **A relationship is picked in the graph**: with `onSelect`, a click or a tap on a relationship selects it as a node is selected, and `selectedId` takes an edge id, drawn 2px and lit with its two ends. A line picks 13px on each side for every pointer, a target of about 27px; a node drawn over a relationship takes the click, and the pointer shows a hand over a line it picks.
- **The keyboard cursor reaches relationships**: on the graph canvas, R and Shift+R step from the cursor node through its relationships and back (R first starts the cursor where an arrow would), Enter selects one, Shift+F10 opens its menu, and Escape returns to the node. The `Graph cursor` status reads "KNOWS, Richard to Big Head, relationship 1 of 5", or "Richard has no relationships shown.".
- **Nodes join a selection one by one**: with `onSelectMany`, Shift+click, or Shift+Enter on the cursor node, adds a node to the selected nodes or takes it out; the single selected node joins them, through `onSelect(null)`. Shift+click on a relationship does nothing.
- **A relationship has a card**: `RelationshipCard` (`type`, `from`, `to`, `properties`) shows a relationship's type and its properties, described on arrival as "from A to B", and `NodeDetailsCard` a node's full properties under its label chips, both on `AnchoredCard` and as a sheet on a phone. They take `hideUnderscored` and `formatCell` for what the Playground's own cards did by default.
- **Properties share one look**: `PropertyList` lists properties as hairline rows of a mono key and a mono value, in `NodePopover` and both details cards. The keys share one column, at least 72px wide and growing with them up to 40% of the card, and each key is titled with its full name.
- **Cards can leave out `_` properties and format values**: `NodePopover`, `RelationshipCard`, `NodeDetailsCard` and `PropertyList` take `hideUnderscored`, which hides keys such as `_schema` (off by default), and `formatCell`.
- **A card can focus itself and describe itself**: `AnchoredCard`'s `initialFocus="card"` focuses the card, announced by its title, for a read-only card, and `description` is a line under the title that is read with it.
- **The legend can start folded**: `GraphView`'s `defaultLegendFolded` and `Legend`'s `defaultFolded` add the "Legend" header with the legend keeping the fold, folded at the start when true.
- **The top bar links home**: `TopBar`'s `href` makes the Grafeo mark and the app name one link, named by the app.
- **A phone tab shows a count**: `PhoneTab`'s `count` shows after its name, and `countLabel` gives its unit to screen readers ("Table, 13 rows").
- **A relationship is named in words**: `relationshipName(edge, nodeOf)` gives "WORKS_AT, Richard Hendricks to Pied Piper", and "Relationship, A to B" without a type.
- **A stronger edge tone**: the token `--gu-edge-strong` (dark `#75819b`, light `#6b707c`) is 4.5:1 on both stages in both themes, and `edgeTone` takes `"edge-strong"` for it.

### Changed

- **Every relationship is drawn at 3:1 or more**: `sampleEdgeTone` draws KNOWS in `"edge-strong"` and every other type in `"input"`, where the other types were `"border-strong"` at 1.6:1; `palette.strongEdge` is the `edge-strong` colour. The default look, with every edge in `"input"`, is unchanged.
- **A view with `onSelect` picks relationships, up to 3,000**: Sigma then draws every relationship into its picking buffer each frame, which costs nothing measurable on a GPU; under software rendering a pan's slow frames take 100 ms at 3,000 relationships and about twice as long at 5,000 (167 ms, against 83 ms without picking). A view with `onSelect` alone picks up to `EDGE_PICKING_MAX` (3,000) relationships, and one with `onContextMenu` or `onDoubleClick` at any size, as in 0.3.1.
- **Captions keep clear of a drawer**: the fitted camera and the caption placement leave out what a drawer covers at the stage's bottom (the simple shell's results, folded too), and keep Sigma's padding above it. A graph whose captions fitted before keeps Sigma's own fit, and `layout="given"` with a `viewBox` frames its box as before.
- **The fit makes room for names at the stage's edge**: it places captions as the placement does and makes room for one that would only fit past the edge, so the Playground's first view shows every name. The graph keeps at least 85% of its size without captions, and the widest give way first.
- **The legend's toggle name stays fixed**: a hide toggle is named `Hide <name>` whether or not the entry is hidden, and `aria-pressed` says which; 0.3.1 named a hidden entry's toggle `Show <name>`.
- **The legend's fold is a 24px target**: the "Legend" header is at least 24px tall.
- **Focus comes back where it came from**: `AnchoredCard` and `NodePopover` without `returnFocus` give focus back to the element that opened them, to the graph for one opened by a press on a graph (which moves no focus), and when that is gone (a card's button that opened the next card) to the graph nearest the card. `NodePopover` returned focus to the graph always.
- **The table's key hint names relationships**: with relationship buttons, `ResultsTable`'s description reads "Arrow keys, Home and End move between the nodes and relationships." (or "the relationships").
- **The graph canvas describes the relationship keys**: its description adds "R and Shift+R step through the node's relationships." (and with `onSelectMany` "Shift+Enter adds the node to the selection or takes it out.") and reads "Enter selects the node or relationship." and "Escape goes back to the node, then clears the cursor."
- **A selected relationship pans clear of a drawer**: as a selected node does, by its middle.

### Deprecated

- **The `"border-strong"` edge tone**: it draws as `"input"`; use `"edge-strong"` for the second tone.

## [0.3.1] - 2026-11-29

Patch release: fixes on top of 0.3.0, the Grafeo home page's look on request, and parts, slots and two entries (`/testing`, `/headless`) for an app's own screens. Three types widen: `LayoutName` gains `"given"` and `LabelStyle.size` takes a number of pixels, so an exhaustive switch over either needs that case, and `CategoriesValue` gains the optional `shapes`. Two results differ from 0.3.0's (`pca3` on more than 2,000 vectors can project on slightly different axes, and new nodes start further apart), and six icon buttons lose their `title` to a `Tooltip`, so a selector or test that read their `title` reads their accessible name instead.

### Added

- **Nodes take a shape per label**: a label style's `shape` draws its nodes as circles (the default), squares or diamonds in the 2D view, with Sigma's own shape programs; the legend and schema swatches take the shape. `CategoryProvider`'s `shapes` adds a Shape choice to the style popover.
- **A size can be pixels**: a label style's `size` is one of the fixed sizes or a radius from 3 to 24 pixels.
- **`GraphView` draws the home look on request**: it takes `stage` (`"surface"` puts the graph on a card), `labelFont` (`"sans"`), `edgeTone(type)` (`"input"` or `"border-strong"` per relationship type) and `arrows={false}`. Every default draws as 0.3.0.
- **A match lights nodes and edges**: `GraphView`'s `match` keeps a set of node and edge ids lit, their edges at 2px in `litTone` (`"highlight"`, or `"spark"` as on the home page), and fades the rest to 18%, never the keyboard cursor or the selection. A match of no nodes and no edges draws the plain graph, and the `highlight` text search still dims what it does not match.
- **Nodes can keep given positions**: `layout="given"` places each node at its `position` and runs no layout. With `viewBox`, the graph draws as an SVG with that `viewBox` does: the box fills the stage, and sizes, rings, edges and captions (every one on the right, never under 11 px) scale with it and the zoom.
- **The sample graph ships as data**: `@grafeo-db/ui/sample` exports the home page's sample (`sampleGraph`, `samplePositions`, `sampleStyles`, `sampleEdgeTone`, `sampleQueries`, `sampleMatch()`, `toInserts()`, `sampleResult()`) with no React, Sigma or CSS.
- **Results can hide `_` columns**: `ResultsTable` and `ResultsPanel` take `hideUnderscored`, which leaves out of the table the columns whose name starts with `_`. Off by default; the copies and the JSON tab keep them.
- **`GraphViewApi` places nodes and waits for the layout**: the api from `onReady` adds `screenOf(id)`, a node's place in window pixels, `layoutState()` (`"running"`, `"held"` or `"done"`) and `settled()`, which resolves once the layout is done, the camera fitted and nothing moves it. `settled()` rejects at once with an Error named `"GraphViewGone"` when that result's view goes (a new result or unmount).
- **Controls can show a hint**: `Tooltip` shows a short hint on a control on hover and keyboard focus, Escape hides it, and screen readers read it as the control's description (or with `type="label"` its name). `disabled` switches it off and `openOnPress` opens it on a press or tap.
- **Disabled controls can say why**: `Button` and `Choice` take `disabledReason`; with `disabled` the control stays focusable (`aria-disabled`), ignores presses and shows the reason as a tooltip, on a tap too, and as its description. Passed whether or not the control is disabled, it keeps the control's focus when `disabled` changes.
- **A `Choice` takes a note of the app's own**: its `aria-describedby` describes the group.
- **`PropertiesForm` takes a `ref`**: it gives the form element.
- **An app can open its own card at a point**: `AnchoredCard` is the card `NodePopover` is built on, for a form opened from the graph; it focuses its first field, and on a phone it is a sheet.
- **A control can have a label, a hint and an error**: `Field` wires them to the control by ids, the error first in its description.
- **A sidebar section can hold groups**: `SidebarGroup` puts items under an eyebrow of their own.
- **`QueryEditor` holds an app's own controls**: `actions` go at the toolbar's end and wrap under it on a narrow editor.
- **`ResultsPanel` shows an app's own view**: `view` (a title, actions and content) takes the place of its tabs.
- **The Inspector's built-in tab takes an app's content**: `content` replaces the selection's details there.
- **`ModelCard` can be closed**: `onClose` adds a Close button.
- **A menu item can have a description**: `MenuItem`'s `description` is a muted line under the label, read as its description.
- **`Menu` is exported**: an app's menus need no import of UI SDK.
- **The narrow breakpoint is shared**: `NARROW_QUERY` and `useNarrow()` match where the sidebar and inspector become drawers.
- **A key can be checked against where it was pressed**: `isEditableTarget(target)` says whether a key belongs to a text field, editable text, a dialog, a menu or a listbox, before an app's own shortcut.
- **A long vector shows as its length**: `vectorCell(value, max)` gives `vector (n)` for a numeric vector longer than `max` (20 by default), for `formatCell`.
- **A delete confirmation can be worded as the package does**: `deleteQuestion(target, result)` gives the title and body for deleting a node (with how many relationships go with it) or an edge.
- **The graph views take the app's tools**: `GraphView` and `GraphView3D` take `tools`, a float at the top right, under the view switch on a stage up to 600px wide; captions, the keyboard cursor and the fit keep clear of it in 2D. `--gu-view-switch-clear` on `.gu-root` is the space under the switch.
- **The graph views take a note of the app's own**: `note` is a polite status centred under the view switch.
- **The 3D view has Edges and Labels switches**: with `onShowEdgesChange` and `onShowLabelsChange` they sit in its tools.
- **Two more entries**: `@grafeo-db/ui/testing` (`GraphViewStub`, `GraphView3DStub` and `installDomShims()` for an app's unit tests) and `@grafeo-db/ui/headless` (`selectAllInput`, `pca3` and the layout-quality helpers, without React).
- **A phone tab says where focus goes**: `PhoneTab`, now exported, takes `initialFocus()`. When the shown `PhoneTabs` tab changes while focus is in the one that hides (a menu opened from it included), focus goes there, else to the new tab's first control or its panel, where it was lost to the page before.
- **Tests can read a swatch's colour**: each label colour dot carries its drawn colour in `data-colour`, under a `ThemeProvider`.
- **More accessible names are listed**: the README names the "Graph canvas" group and the "Views" tab list.
- **Public classes are listed**: `gu-input`, the new `gu-input-sm`, `gu-eyebrow`, `gu-sr-only` and `gu-float` keep their names for an app's own markup.
- **A pin the view keeps itself can be released**: `GraphViewApi.unpin(id)` lets the node take part in the next layout again. Pins given through `pinnedIds` stay the app's.

### Changed

- **Icon buttons show their names as tooltips**: the zoom buttons, Box select, the theme switch, New query tab, Keyboard shortcuts and the label swatch show a `Tooltip` on hover and keyboard focus instead of a `title`, and a disabled `SidebarItem` shows its label and reason the same way. The hint sits hidden right after its control, so it counts in `textContent` and a selector between two of them takes `~`, not `+`; cut text keeps its `title`.
- **Invalid fields are marked**: a `gu-input` with `aria-invalid` has a border in the destructive colour, in the panels too.
- **An empty string is no content in the shell either**: `AppShell` leaves out an area given `""`, as every other slot does, so `status=""` now drops the status bar (26px), and the toast and a node sheet sit that much lower.
- **A disabled `Choice` looks disabled**: its options are dimmed to 60%, show the not-allowed cursor and take no hover colour.
- **New nodes start further apart**: an expansion's new nodes, and new nodes placed without a layout, start on rings 2.5 times the anchor's size apart, as far apart on each ring. Two rings, within 8 times its size, hold 23 nodes (42 before), so a larger expansion starts further out.

### Fixed

- **A hover moving from node to node repaints only the two neighbourhoods**: on 20,000 nodes such a move causes no main-thread task of 50 ms or more, where it took about 150 ms. Entering a node from the empty stage still repaints every node.
- **`pca3` handles large vector sets**: it fits its axes on an evenly spaced sample of at most 2,000 vectors and projects every vector, so 20,000 vectors of 384 dimensions take under a second (1.6 s before), and 200,000 no longer throw a `RangeError`. Sets over 2,000 vectors project on axes that can differ slightly from 0.3.0's, an axis possibly flipped.
- **A refused layout worker no longer leaves the graph unlaid**: on a page whose CSP blocks `blob:` workers, the 2D and 3D layouts run on the main thread instead. In 2D the layout runs in slices of about 50 ms (never less than one iteration, which is longer on a very large graph), within the layout's cap (`layoutCapMs`, 3 s by default).
- **An edit takes over the view of the result it edits**: with `relayout: "none"`, the camera is the one of the result the positions come from, also when that result was replaced before it drew, and where a fit, pan or zoom-button zoom the view started was going rather than a frame from mid-way. A view of another result is not taken over; the edit is fitted.
- **A click right after a box drag selects**: only the click Sigma makes from the box's own lift is ignored, where 0.3.0 ignored every click for 400 ms. A click inside Sigma's double-click time after a box drag or a node drop is a click, not a double click.
- **A node card returns focus to its own graph**: without `returnFocus`, `NodePopover` gives focus to the graph canvas nearest its anchor, or on a page without a `GraphView` back to where it was. It no longer sets a `tabindex` on the first `.gu-graph`.
- **A node's card and the graph menu stay inside the window**: opened at a point near an edge or a corner, they keep 8px from every edge of the window.
- **What ran is announced**: the Inspector's, `ModelCard`'s and `VectorPanel`'s "Ran:" status is in the page from the start, empty until a write ran, so screen readers announce the statement.
- **An invalid `VectorPanel` field is announced with its message**: the field takes focus once its `aria-invalid` and `aria-describedby` are set.
- **The Inspector's tab strip takes the wheel**: a vertical wheel scrolls it sideways (the page at either end, and Ctrl or Cmd with the wheel still zooms the page), the chosen tab comes back into view after a resize or a new tab, and the fade at a cut edge replaces the scrollbar, which took height on Windows.
- **The view switch fits a narrow stage**: past the room left of the zoom column it scrolls, faded at a cut edge, so the two never overlap (a 240px stage included).
- **The legend keeps a row on a short stage**: under a drawer on a stage too short for more, it keeps one row and scrolls, where it shrank to its padding.
- **Statements of the same millisecond are newest first**: `TransactionPanel` lists them in the order it lists the rest.
- **A node hovered across a new result stays lit**: when the next result has the node under the pointer, its relationships light as before.
- **The selected node stays centred above a resized drawer**: on a phone, when the inspector drawer changes height (a shorter screen, a rotation), `GraphView` pans the selected node back to the middle of the graph above it. A camera the user moved since stays where it is, while the selected node stays in view.

## [0.3.0] - 2026-11-28

IDE parts release: graph editing and interaction, a 3D view, a model card, transaction, stats, import and vector panels, a compare table, phone tabs and a toast, with every write going through the app's own `GraphEditing` and `ModelEditing` implementations. Apps upgrading from 0.2.1 need a `"3d"` case wherever they switch exhaustively over `MainView` or key a `Record<MainView, ...>` by it, and `style.css` now hides every element with the `hidden` attribute (`display: none !important`), also outside the parts, except `hidden="until-found"`; a text or number `StatusItem` in the status bar's `start` now carries its text as its `title`. three.js is a new dependency, loaded only when the 3D view first mounts; the 0.2.2 changes ship in this release.

### Added

- **Graph and model writes go through the app**: `GraphEditing` (create, update and delete nodes and edges) and `ModelEditing` (rename a label or type, rename, add, fill or remove a property, delete all, create and drop an index or a constraint) are interfaces the app implements. Each write returns an `EditOutcome`: the statement that ran, or the message to show.
- **Property values are read and written by type**: `parseInput`, `valueType`, `valueText` and `isFormDate` cover the seven `PropertyType`s (string, number, boolean, null, list, vector, date), and a date must exist (`2024-02-31` is refused); an integer past 2^53 comes back as a bigint, also in a list. A `Float32Array` or `Float64Array` is a vector and a plain array a list, so `[2019, 2020]` stays a list when edited.
- **Vectors show as number lists**: every part, the JSON view and `toJson` show a `Float32Array` or `Float64Array` as a list such as `[0.5,0.1]`. Each float32 shows in its shortest form, `0.1` rather than `0.10000000149011612`.
- **The inspector edits the selection**: with `editing`, Edit opens a form for the node's labels and typed properties, checked per row before Save, and `onEdited` reports every outcome. Save sends only what changed (`NodePatch`, `EdgePatch`) and shows the statement that ran under the properties.
- **The inspector shows a selected edge**: its type and properties, editable through `updateEdge`.
- **Nodes can be box selected**: the Box select toggle, or Shift and a drag on the stage, selects the nodes in a rectangle; `onSelectMany` reports them, `selectedIds` holds them and `selectionMode` sets the mode.
- **Right-click and double click report their target**: `onContextMenu` (right-click, or a touch held for 500 ms) and `onDoubleClick` get the node, edge or stage point. With `onDoubleClick`, a double click no longer zooms the camera.
- **Two nodes can be connected**: with `connectFrom`, a line follows the pointer from that node and a click on another calls `onConnect`; Escape (taken on the window in the capture phase and marked handled with `preventDefault()`) or a click on the stage calls `onConnectCancel`.
- **A highlight dims what it does not match**: `highlight` keeps lit the nodes whose name, a label or a property value contains the text, in any case; with a selection too, the highlight decides what dims and the selected node keeps its ring. `matchesHighlight`, `neighbourhood` and `nodesInBox` are exported.
- **Categories can be hidden**: `hiddenCategories` hides the nodes of those categories (`null` for Other) and their edges, which keep their positions.
- **The legend hides and folds categories**: with `onToggleCategory`, each entry has a Hide toggle; with `onLegendFoldChange`, a "Legend" header folds the list, and `legendFolded` holds its state.
- **Graphs lay out in a circle or at random**: `layout` takes `"force"` (the default, ForceAtlas2), `"circular"` or `"random"`; a change lays the graph out again and the pinned nodes stay.
- **An expanded graph keeps its place**: with `anchorId`, the nodes already shown stay where they are and only the new ones are laid out, starting around the anchor.
- **An edit shows without a new layout**: `relayout: "none"` keeps every position and the camera; a new node goes to its `position` or next to its first neighbour, and new nodes with neither spread around the middle of the graph.
- **Results take a cell formatter**: `formatCell` on `ResultsPanel` and `ResultsTable` renders a value such as a vector or a decimal; `undefined` falls back to the built-in cell.
- **A node opens a popover**: `NodePopover` shows the node's labels, up to 6 properties, and Expand neighbours, Properties and Unpin. Focus returns to the graph when it closes.
- **A node card can be a sheet**: `sheet` on `NodePopover` (on a phone, `sheet={usePhone()}`) shows the card full width along the bottom of its shell, above the status bar and phone tabs, scrolling past half the window's height, with a Close button; a sheet needs no `anchor`. It is the same dialog, with the same focus and Escape, as the card.
- **The graph has a context menu**: `GraphMenu` offers New node, Edit, Connect from here, Expand neighbours and Delete for its target; with `canEdit` false, a node keeps only Expand neighbours.
- **Labels and edge types have a model card**: `ModelCard` lists the properties with their types and fill counts, the indexes and the constraints (each `{ name, property, kind }`, badged on its property). With `editing`, it renames, adds, fills and removes properties, creates and drops indexes and unique or required constraints, and deletes all behind a confirm that names the count; each optional `ModelEditing` method adds its controls only when present; each row's controls are named by their property: `Fill property <key>`, `Rename property <key>`, `Index property <key>`, `Drop index on property <key>`, `Unique property <key>`, `Required property <key>`, `Drop unique constraint on property <key>`, `Drop required constraint on property <key>` and `Remove property <key>`.
- **Transactions have a panel**: `TransactionPanel` holds Begin, Commit and Roll back, a clock while a transaction is open, and a newest-first log with Clear log.
- **Database statistics have a panel**: `StatsPanel` shows grouped figures with meters ("25 MB of 100 MB") and Refresh, and its empty, loading and failed states (`STATS_EMPTY_NOTE`, `STATS_LOADING_NOTE`).
- **Data imports have a panel**: `ImportPanel` takes text or a file in each format the app lists, detects the format from the file extension until one is picked, shows progress and keeps the typed text after a failed import.
- **Vector search has a panel**: `VectorPanel` searches by vector, text or both, per label and vector property, with View in graph, and creates vector and text indexes with dimensions, metric and quantization; the index form's label field is named "Index label".
- **Query languages can be compared**: `CompareView` lists the query, row count and time per language and marks a differing count with "Differs" (`COMPARE_EMPTY_NOTE` for none).
- **Graphs show in 3D**: `GraphView3D` (three.js) draws the result in the 2D view's colours, laid out in a worker or at given positions, with orbit, zoom and Fit by pointer and keyboard; a tap picks the nearest node. It loads three.js and starts WebGL and its layout worker once its box has a size, so a hidden tab costs nothing, and a chunk that fails to load shows `GRAPH3D_LOAD_NOTE`. `pca3` turns vectors into 3D positions, and `pickNearest`, `isTap` and `PICK_RADIUS` pick on screen.
- **Phones show one view at a time**: `PhoneTabs` shows one view with 44px tabs at the bottom, and `AppShell`'s `phoneTabs` switches to it at most 640px wide or 500px high (`PHONE_QUERY`, read with `usePhone()`). Every tab stays mounted, so a graph keeps its camera and an editor its text, and a query editor fills its tab.
- **The results tab can be held by the app**: `tab` and `onTabChange` on `ResultsPanel` choose the Table, JSON or Plan tab, such as Plan after Explain; left out, the panel keeps its own.
- **The inspector's tab can be held by the app**: `tab` and `onTabChange` on `Inspector` choose the built-in tab (`"inspector"`) or an extra one, such as Import on an empty database; `propertiesName` renames the built-in tab, which stays "Inspector" by default.
- **Schema names open their label or type**: with `onOpen(entry, kind)` (`kind` is `"label"` or `"type"`, as `ModelCard` takes), each name in `SchemaList` is a button named by the label or type; the swatch still opens the style popover.
- **Sidebar items can be disabled**: `disabled` on `SidebarItem` sets `aria-disabled` and ignores clicks while the item stays focusable; `disabledReason` is read as part of its description.
- **The sidebar's item list is exported**: `SidebarList` is the list a `SidebarSection` draws for its items, for more lists inside a `plain` section.
- **Inspector edits open from outside**: each new value of the `editRequest` counter opens the form for the selected node or edge on its first field, and brings the Inspector tab forward.
- **The properties form is exported**: `PropertiesForm` with `mode: "edit"` saves a patch through `onSave`; `mode: "create"` hands the labels and every property row to `onSubmit(labels, properties)`, for a New node form, and its given keys have no Remove.
- **Apps can build menus in the package's look**: `MenuPopup`, `MenuItem`, `MenuGroup`, `MenuGroupLabel` and `MenuSeparator` wrap UI SDK's menu parts with `GraphMenu`'s placement and style, and scroll a menu taller than the room. `MenuButton` is UI SDK's menu trigger in the `Button` look.
- **Menus can leave focus to the app**: `finalFocus` on `MenuPopup` takes an element or a function that finds one, or `false` to move focus nowhere when the menu closes, for an app that moves it itself. The default is the trigger.
- **The segmented choice is exported**: `Choice` picks one of a few options, as the panels' format and mode groups do.
- **The graph has a focus target**: `GraphViewApi.focusTarget()` returns the graph canvas (a group named "Graph canvas", in the Tab order) for `returnFocus`; a click on the graph does not focus it. `NodePopover` returns focus there by default.
- **The 2D graph works from the keyboard**: Tab reaches the graph canvas, the arrow keys move a cursor to the nearest node on that side (Home and End: the first and last in the result order), Enter selects it through `onSelect`, and Shift+F10 or the menu key opens `onContextMenu` at the node; Escape clears the cursor. The cursor node is drawn at 1.5 times its size with its ring in the highlight colour, lights its relationships as a hover does, pans into view at the same zoom when it is off screen or under a floating control, and a status named "Graph cursor" reads it out as "name, label, n of m".
- **The shell's bar heights are CSS variables**: the shell root sets `--gu-shell-top-height` (44px), `--gu-shell-status-height` (26px, 0px without a status bar) and, on a phone, `--gu-shell-tabs-height` (45px), so a part can sit just above the bars. At phone width (`PHONE_QUERY`) a shell also sets `--gu-shell-bottom` (its phone tabs, if any, and status bar) on the page root, for a part outside the shell such as the toast.
- **The results panel can stay open**: `collapsible={false}` on `ResultsPanel` drops the collapse toggle and ignores `collapsed`, for a panel that fills a phone tab.
- **Apps can build a results header**: `ResultsHeader` is the results panel's header row (an eyebrow, `meta` and the app's actions on the right), for a view of the app's own in the results area, such as a comparison.
- **Groups fold under their eyebrow**: `Fold` is UI SDK's collapsible in the sidebar's look, folded by default (`defaultOpen`, or `open` with `onOpenChange`), for a long list such as procedures.
- **Short messages show as a toast**: `ToastProvider` and `useToast()` show one polite message for 4 s, held while it is hovered or focused.
- **Dialogs can hand focus elsewhere when they close**: `finalFocus` on `ConfirmDialog` and `Dialog` takes an element, a function that finds one, or `false`, as on `MenuPopup`; a function that finds none leaves focus to the opener. A confirm whose action removes or disables its opener can name a target that stays.
- **The properties form takes the app's own fields**: children of `PropertiesForm` sit inside the form before the labels, so Enter in a new relationship's type submits it. In `mode: "create"` a given key left empty is not sent, so a name row can be offered as a shortcut.
- **Import fields can have a default**: `default` on an `ImportField` is sent for a text field left empty and shows as its placeholder.
- **A number typed as a float says so**: `parseInput` adds `float: true` to a number written with a point or an exponent (`2.0`, `1e3`), and `floatPaths` to a list with such numbers (`[[0]]` for `[2.0, 3]`), so an app that writes typed literals can keep a whole-number float a float.
- **More types are exported**: `LayoutName` (`GraphViewProps.layout`), `ParsedInput` (what `parseInput` returns) and `FinalFocus`.

### Changed

- **`MainView` includes `"3d"`**: an exhaustive `switch` over it, or a `Record<MainView, ...>`, needs the new case. `ViewSwitch` names it 3D and offers it only when `views` lists it, so its default is still Graph, Table, JSON and Plan.
- **A dragged node stays where it is dropped**: a drag that starts on a node moves the node instead of panning, and a node moved more than 10px is pinned through later layouts. `onPin` reports a pin and `pinnedIds` sets the pins.
- **Hovering a node lights its relationships**: with nothing selected, the hovered node's neighbourhood lights and the rest dims, as for a selection.
- **`paintGraph` writes the state colours**: nodes also get `dimBorderColor`, `dimFillColor`, `selectionColor`, `cursorColor`, `labelColor` and `dimLabelColor`, and edges `dimColor` and `litColor`, next to the `color`, `borderColor` and `fillColor` it wrote before. `cursorColor` is `Palette.highlight`.
- **`QueryEditor` lists `languages` in the given order**: `["sparql", "graphql"]` shows SPARQL first, where the package's own order was used before.
- **`Button` takes a `ref`**: its props are those of a `<button>` (`ComponentProps<"button">`), so focus can be returned to it.
- **Status items that can be cut carry their text as a title**: a `StatusItem` in the bar's `start` whose content is a string or a number gets it as its `title`, so a cut item can still be read; `end` items, never cut, get none, and a given `title` wins.
- **`ModelEditing.renameLabel` is `rename`**: `renameLabel(kind, from, to)` → `rename(kind, from, to)`, as it renames a label or an edge type.
- **`onPin` gets the node only**: `onPin(id, pinned)` → `onPin(id)` on `GraphView`, which only ever reported a pin.
- **`onReady` hands out one `sigma` per view**: every result of a mounted `GraphView` gets the same `sigma`, with `onReady(null)` between results, so results are told apart by `graph`. A listener added to that `sigma` stays bound for the next results; remove it on `onReady(null)`.
- **A results table is one tab stop**: with `onSelect`, its node buttons share one Tab stop, and the arrow keys (Up and Down within the column), Home and End move between them, as the table's description says; a result of 1,000 rows had up to 1,000 stops.
- **Buttons show a pressed state**: a pressed button, tab, menu item or graph control takes a 6% shade of the text colour over its own fill, with no motion; text keeps 4.5:1 or more on it, 4.53:1 at the lowest (muted text on a hovered muted fill in light).
- **A phone's query tabs show no scrollbar**: the strip still scrolls by touch and keyboard and keeps the selected tab in view. Between a phone and 900px the thin scrollbar stays.

### Fixed

- **A label reset after a reload keeps a colour**: `resetStyle` on a label whose slot came from `initialStyles` gives it a free slot once all eight were handed out, instead of Other.
- **A second large layout no longer blocks the page**: showing a new result of 1,000 nodes and 25,000 edges after another, from a click, took one main-thread task of up to 316 ms (584 ms in the Grafeo IDE); its longest task is now 86 to 124 ms on a GPU. A new result reuses the view's renderer and WebGL context, so software WebGL no longer compiles its shaders for each result: re-running 1,000 nodes and 1,000 edges on SwiftShader took a 272 to 294 ms task before its first frame, now none over 50 ms.
- **A new result or an edit never shows an empty stage**: the last graph stays drawn until the new one is, where it went blank for one or two frames.
- **Zooming a large graph keeps its frame rate**: a wheel zoom on 5,000 nodes and 20,000 edges holds a 95th percentile frame time of 8.1 to 8.5 ms, down from 31 to 39 ms.
- **Many inspector tabs stay inside the column**: the tab strip scrolls sideways within the inspector, with a thin scrollbar, and brings the chosen tab into view with part of the next one, so six tabs in a 288px column no longer shift the page.
- **The status bar never cuts its counts**: the `end` items keep their full width and the `start` items give way, each cut with an ellipsis; on a phone the items sit 12px apart instead of 16px, and counts wider than the whole bar scroll within it.
- **Light error text reads at 4.5:1**: light `--gu-destructive` and `--gu-status-error` reach 5.45:1 on the page, 5.88:1 on a card and 4.75:1 on the muted band, up from 4.21, 4.55 and 3.67.
- **Relationships reach 3:1 against the graph's stage**: `Palette.edge` is the `input` grey, at 3.04:1 in light and 3.38:1 in dark, up from 1.49 and 1.71.
- **Every light data colour reaches 3:1 as a node ring**: colours 6 and 8 are a step darker and colour 2 moves from orange to coral, at 3.01, 3.21 and 3.00:1 for colours 2, 6 and 8 on the stage, up from 2.85, 2.97 and 2.89. Light nodes in colour 2 change hue visibly.
- **The inspector names its tab list and shows that it scrolls**: the list is "Inspector panels", and a strip wider than its column fades out at the cut edge, where its first and last tabs were cut with no sign.
- **The graph's floating controls stay above a drawer**: the legend, zoom controls and Box select sit above the `simple` shell's open results drawer and a narrow screen's inspector drawer, where Tab reached them under it (WCAG 2.4.11). Where the stage left above a drawer is too short for both, such as on a landscape phone, Box select sits beside the zoom column.
- **The results scroller shows the focus ring**: where the browser makes it a tab stop, it has the package's ring instead of the browser's.
- **Reduced motion stops the graph camera's glide and double-click zoom**: under `prefers-reduced-motion` a released drag no longer glides on for 200 ms and a double click zooms at once.
- **Every part honours the `hidden` attribute**: a part whose class sets a display, such as a flex row, no longer shows while it carries `hidden`; `hidden="until-found"`, in any letter case, is left to the browser, so find in page still reveals it.

### Dependencies

- **three 0.187.0** (requires `^0.187.0`): renders `GraphView3D`, in a chunk of its own that loads when the 3D view first mounts.
- **graphology-layout 0.6.1** (requires `^0.6.1`): the circular and random layouts.
- **@codemirror/view 6.44.2** (requires `^6.44.2`): the query editor drops the stray line break this version adds when text is typed over a select-all.
- **@codemirror/commands 6.11.2** (requires `^6.11.2`): fixes `canUndoSelection` and `canRedoSelection`, which usually returned the wrong value.

## [0.2.2] - Unreleased (ships in 0.3.0)

Notices and polish release: the package ships the Grafeo mark for app icons and its third-party licences, a held layout is no longer drawn step by step, and a development warning is quieter. Nothing exported from the code changes.

### Added

- **The Grafeo mark ships for app icons**: `@grafeo-db/ui/brand/favicon.svg` (1.1 KB, follows `prefers-color-scheme`) and `@grafeo-db/ui/brand/favicon-32.png` (the light G on a dark square, for light and dark tabs).
- **Third-party notices ship with the package**: `dist/THIRD-PARTY.txt` holds the licence of every package npm installs with this one, written by each build from the production dependency tree.

### Changed

- **A held layout is not drawn until it stops**: under reduced motion, a large graph's layout runs on a copy behind the layout note, and the graph is drawn once with the result. Before, the hidden graph was drawn about 140 times a second while it waited.
- **Tabs, the warnings list and the label style popover run on UI SDK**: the inspector, results and query tabs, the warnings disclosure and `LabelStylePopover` keep their names, props and look, with UI SDK's keyboard and focus handling. App tests may notice that the query tabs keep the tab stop on the selected tab, a tab panel without controls is a tab stop, and the style popover renders next to its swatch in the top layer instead of at the end of `<body>`.

### Fixed

- **The row action warning waits for rows**: `DataTable` no longer warns about a row action without a keyboard path while it shows its empty text or a refusal.

### Dependencies

- **@ui-sdk/react 0.1.0-beta.17 and @ui-sdk/core 0.1.0-beta.17** (pinned exactly, as a beta): the behaviour library under the interactive parts, installed with the package.

## [0.2.1] - 2026-11-15

Fixes release: the package works in plain Node ESM, row actions are buttons, and the review points left from 0.2.0. Apps that style the query tab rename field or test `DataTable` rows by `tabindex` or `aria-keyshortcuts` need a look; nothing exported is removed or renamed.

### Changed

- **Row actions are buttons**: in a `DataTable` with `onRowClick` whose first column has no `render`, the first cell's text is a button, which Enter and Space press; a click on the rest of the row still opens it. Rows are no longer tab stops and have no `aria-keyshortcuts`; a table whose first column has a `render` opens rows from a click only, and warns so in development.
- **The rename field sits over its tab**: it is outside the query tablist, covers the tab's box and is clipped to the strip, so the tabs no longer shift while a name is edited.
- **The rename field is named after its tab**: "Rename" and the tab's name (was "Rename tab" and the name).
- **The rename field uses the tab name's type**: mono, 12px, as the name it edits, so starting an edit adds only its border.
- **Copy buttons keep their width**: Copy CSV and Copy JSON are as wide as their longest label, so "Copied" or "Copy failed" moves nothing next to them.
- **A long warning list is 8 rows tall in any font**: the row height comes from the list's line height and the row padding instead of a fixed 22px.

### Fixed

- **The package works in plain Node ESM**: server rendering, Node test runners and webpack's strict module resolution load it.
- **Coming back from a page leaves the graph where it was**: on a phone, the selected node no longer pans to the middle again as if the inspector drawer had just opened.
- **A second copy is announced**: a copy within 2 s of the last one is read out again.
- **Labels follow a legend that changes size**: a legend that grows after its font loads or a row restyles moves the labels clear of it again.

## [0.2.0] - 2026-11-15

Studio release: switching databases without a remount, copying results as JSON, renaming query tabs, and the fixes from the review of 0.1.0. Nothing exported is removed or renamed, but app tests and stylesheets may notice that the work areas stay mounted (hidden) while a `page` shows, the results collapse toggle is named "Results", sidebar sections are groups instead of regions, `.gu-results-copy` is now the group around Copy CSV and Copy JSON, and the zoom buttons, view switch segments and inspector tabs are 28px.

### Added

- **Label styles follow the open database**: `CategoryProvider` takes `scope`; a new scope loads `initialStyles` into a fresh colour registry without remounting anything below it. A result or schema list first used under another scope is ignored, so what the old database still shows takes none of the new one's colours.
- **Results copy as JSON**: Copy JSON sits next to Copy CSV and copies every row. `ResultsPanel`'s `json` prop sets what the JSON tab shows and Copy JSON copies, such as the rows as the server sent them.
- **Results can be copied where the panel is hidden**: `CopyResults` holds the same two copies, for the place the app shows the table instead.
- **Query tabs can be renamed**: with `onRename`, F2 or a double-click edits a tab's name in place; Enter or leaving the field keeps it, Escape drops it.
- **Inspector headings fit the page outline**: `headingLevel` sets the level of the node's name (default 2); its sections are one level below.
- **An action column has a name**: a `DataColumn` takes `label`, read by assistive technology when the column's header is empty.
- **More of the API is exported**: `toJson`, `CopyResultsProps`, `JsonViewProps` and `PlanViewProps`.

### Changed

- **A page visit keeps the workbench**: while `page` shows, the editor, main area, inspector and results stay mounted and hidden, so the graph keeps its positions, zoom and selection, and the editor its text and undo history.
- **Fit to view leaves the legend clear**: the first fit and the fit button keep every node out from under the floating legend, above it or beside it, whichever keeps the graph larger.
- **Labels keep clear of the legend**: a label that would lie under the legend goes to its node's other side, or is left out. This holds up to 1,000 nodes, where labels are placed; a larger graph keeps Sigma's own labels.
- **On a phone the selection stays in view**: when the inspector drawer opens, the graph pans (no zoom) so the selected node sits in the middle of the part above the drawer; under reduced motion it jumps.
- **Active marks reach 3:1 in dark**: the active query tab, the active sidebar item and marked table rows are marked in `--gu-ring` instead of `--gu-primary`. The dark ring is `#4167c2` (was `#3c61bc`), from the design tokens.
- **The zoom buttons are the 28px compact control**: they were 30px.
- **The view switch segments are the 28px compact control**: they were 24px.
- **The inspector tabs are the 28px compact control**: they were 32px.
- **The style popover keeps the label in view**: it opens past the end of the swatch's row, on the other side only when there is no room.
- **Other's swatch takes the palette's Other colour**: as Other's nodes are drawn; without a `ThemeProvider` it stays `--gu-input`.
- **A failed copy says so**: Copy CSV and Copy JSON read "Copy failed" for 2 s when the clipboard refuses or the page is not a secure origin.
- **A copy is announced**: a polite live region says "Copied as CSV", "Copied as JSON" or "Copy failed".
- **The results collapse toggle keeps one name**: "Results", with its state in `aria-expanded` (was "Collapse results" and "Expand results").
- **The results tabs are named**: their tablist is named "Result views".
- **Sidebar sections are groups**: each section is a named group instead of a region landmark.
- **Clickable table rows announce Enter**: rows of a `DataTable` with `onRowClick` carry `aria-keyshortcuts="Enter"`.
- **The results header fits a phone**: below 480px it drops the "Results" eyebrow, so both copies stay in view.

### Deprecated

- **`.gu-legend-swatch`**: swatch dots also carry `.gu-swatch`, which the package's styles now target; app styles should target `.gu-swatch`. The old class goes in the next major release.

### Fixed

- **A graph that was hidden draws in place again**: a `GraphView` whose container was hidden (such as behind a page) drew its nodes off the stage when shown again.
- **A graph laid out while hidden is fitted when it shows**: a result that arrived behind a page now gets the legend-aware fit once the graph is in view.
- **The graph view's own selection belongs to one result**: a new result starts with nothing selected.
- **A synchronous layout runs once under StrictMode**: positions no longer move twice in development.
- **A new `layoutIterations` lays the graph out again**: changing it for the same result runs the synchronous layout with the new count; before, it was ignored.
- **A renderer that fails to start leaves no canvas behind**: the WebGL note shows on an empty stage.
- **A hidden results panel takes only its warnings line**: in the shell, the results row is as tall as the warnings summary.
- **A long warnings list scrolls**: it shows about 8 warnings, then scrolls, and the strip takes at most half the panel.
- **The results table keeps its rows on Copied or a collapse**: `ResultsTable` is memoised, so 1,000 rows are not drawn again.
- **A self-loop is no longer a link**: the inspector lists it, and its other end is the node itself.
- **A repeated edge is listed once**: an edge that a backend repeats across rows shows once in the inspector.
- **A repeated label renders once per occurrence**: the inspector's label chips no longer clash on their keys.
- **An empty string shows as `""`**: in the inspector, so the row does not look like a missing value.
- **Focus returns to the opener from an inspector that focused its own control**: closing the drawer goes back to what had focus before it opened.
- **The narrow sidebar drawer stays inside the shell**: it is placed in the shell instead of the window.
- **The narrow tab strip shows its overflow**: a thin scrollbar below 900px says there are more tabs.
- **A drag across a dialog's edge no longer closes it**: only a press and release both on the backdrop closes it, so selecting text in a field and letting go outside keeps it open.
- **A cut value keeps to its column's end edge**: in an end-aligned `DataTable` column.
- **A node may carry a top-level `source` key**: it is no longer taken for something other than a node.
- **A node's labels must be strings**: an object with other labels is not drawn as a node.
- **A caption holding an object with a bigint shows**: the bigint is written as its digits.
- **Stored styles are checked**: an unknown size or a caption that is not text is dropped when `initialStyles` loads.
- **The style popover's tab stop follows a change made elsewhere**: the keyboard starts from the colour and size that are checked.
- **A new `storageKey` brings its stored theme**: `ThemeProvider` reads the stored theme of the new key.
- **The shortcut hint finds Apple platforms reliably**: it reads `navigator.userAgentData` first.

### Dependencies

- **`@codemirror/autocomplete` removed**: it was listed but never used.

## [0.1.0] - 2026-11-15

First release: the parts of the Grafeo workbench as one React package, in the Grafeo design for dark and light. Apps compose the shell, query editor, graph view, results, inspector and full-page screens, and map their backend's answer to one `QueryResult` shape.

### Added

- **The workbench shell lays out every area**: `AppShell` places the top bar, sidebar, editor, graph, inspector, results and status bar in three shapes (`workbench`, `simple`, `lesson`), plus full pages in the main area. Areas resize by drag or arrow keys; below 900px the sidebar and inspector become drawers.
- **The shell's fixed places have their own parts**: `TopBar`, `QueryTabs`, `Sidebar` with `SidebarSection` and `SidebarItem`, and `StatusBar` with `StatusItem`.
- **Queries are written in six languages**: `QueryEditor` is CodeMirror 6 in the Grafeo theme with GQL, Cypher, Gremlin, GraphQL, SPARQL and SQL/PGQ; Ctrl+Enter or Cmd+Enter runs the query. Label and relationship types after a colon are highlighted in GQL and Cypher.
- **Results draw as a graph**: `GraphView` uses Sigma (WebGL) and a ForceAtlas2 layout, with `Legend`, `ZoomControls` and `ViewSwitch` floating over it. A theme switch repaints in place and keeps positions, zoom and selection.
- **A label keeps its colour across queries**: nodes take one of 8 data colours by their first label, assigned by whichever part shows the result (graph, results or inspector); labels past the eighth share "Other".
- **A selected node stands out**: it gets a ring, its relationships turn the link colour and everything else dims.
- **Labels are styled from their colour dot**: the dot, in the schema list (`SchemaList`), the legend and the inspector, opens a popover for the label's colour, caption and size. A change applies at once; picking a colour another label holds swaps the two.
- **Results show as a table, JSON or plan**: `ResultsPanel` holds `ResultsTable`, `JsonView` and `PlanView`, and the table draws the first 1,000 rows with a count line. Copy CSV copies every row; a text cell that a spreadsheet would run as a formula (`=`, `+`, `-`, `@`) starts with `'`.
- **Query warnings show in the results panel**: they stay as a summary line while the panel is collapsed.
- **Nodes can be selected from the table**: with `onSelect`, each node cell of `ResultsTable` and `ResultsPanel` is a button named by the node, so the keyboard reaches the inspector without the graph.
- **The inspector shows the selected node**: `Inspector` lists its labels, properties and relationships. Long values wrap inside the panel.
- **Full-page screens are built from page parts**: `Page`, `PageSection`, `DataTable`, `Button`, `Dialog` and `ConfirmDialog` make screens such as database lists and settings. A confirmation can wait for a name to be typed exactly.
- **Shortcuts are listed on request**: `ShortcutHelp` lists them from a help button, or from `?` when no field or editor has focus.
- **A part with nothing to draw says why**: `StateNote` gives an empty, running, failed or refused part written copy instead of a blank area. Without WebGL the graph area says so and the table still shows the result.
- **A refused request is never shown as empty**: `GraphView`, `ResultsPanel`, `Inspector`, `SchemaList`, `Sidebar` and `DataTable` take `refused` (`"unauthenticated"` for HTTP 401, `"forbidden"` for 403) and show the refusal instead of an empty list.
- **The theme opens dark and is remembered**: `ThemeProvider` and `ThemeSwitch` set `data-theme` on the document root and store the choice under `grafeo-theme`. In both themes text passes WCAG AA contrast (4.5:1), code on the editor's active line included.
- **Colours and fonts come with the package**: colours come from the Grafeo design tokens as `--gu-*` variables and a `Palette` per theme. Instrument Sans and JetBrains Mono ship as `woff2` files with their licence texts, and mono data in the editor and tables shows `<-` and `!=` as typed, without ligatures.
- **Accessible names are a contract**: the query editor, Run, the results table, sidebar lists and state notes have fixed roles and names that app tests select by.

---

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
