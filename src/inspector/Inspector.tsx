import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { HideChoice } from "kosmeo-view";
import { isEditableTarget, useAssignFrom, useOptionalCategories } from "kosmeo-view/parts";
import { markCut } from "../page/cut.js";
import type { EditOutcome, GraphEditing, NodePatch, PropertyType } from "../editing/types.js";
import { Button } from "kosmeo-view/parts";
import { displayName } from "../result/display.js";
import { tagTitle } from "../result/cells.js";
import { propertyText as text } from "../result/value-text.js";
import type { QueryResult, ResultEdge, ResultNode } from "../result/types.js";
import { StateNote } from "../StateNote.js";
import {
  EXPAND_NEIGHBOURS_LABEL, NO_SELECTION_NOTE, REMOVE_FROM_VIEW_LABEL, selectedText, SHOW_NEIGHBOURS_LABEL, type Refusal,
} from "../states.js";
import { LabelChip } from "./LabelChip.js";
import { focusFirstField, PropertiesForm } from "./PropertiesForm.js";
import { isSlotContent } from "../page/slot.js";
import { Summary } from "./Summary.js";
import type { SelectionIds } from "./selection-summary.js";

export interface InspectorTab {
  id: string;
  name: string;
  content: ReactNode;
}

export interface InspectorProps {
  result: QueryResult | null;
  selectedId: string | null;
  onSelect(id: string): void;
  /** Extra panels after the Inspector tab. */
  tabs?: InspectorTab[];
  /** The name of the built-in tab (the selection's details). Default "Inspector". */
  propertiesName?: string;
  /** Shown in the built-in tab in place of the selection, such as a label's ModelCard. */
  content?: ReactNode;
  /**
   * The shown tab: `"inspector"` (the built-in tab) or an `InspectorTab.id`. Without it the Inspector keeps its own;
   * with it a choice only calls `onTabChange`. An id it does not know shows the built-in tab.
   */
  tab?: string;
  /** Every tab choice (click, arrow keys, or an `editRequest` bringing the built-in tab forward), controlled or not. */
  onTabChange?(id: string): void;
  /** The server refused the request (401 or 403): the Inspector tab says so instead of asking for a selection. */
  refused?: Refusal;
  /** The heading level of the node's name, to fit the page's outline; its sections are one level below. Default 2. */
  headingLevel?: HeadingLevel;
  /** Edits the selected node or edge: the Inspector shows Edit and a form. Without it the Inspector is read-only. */
  editing?: GraphEditing;
  /** Every outcome of a Save from the form, also a failed one. */
  onEdited?(outcome: EditOutcome): void;
  /** The types the edit form offers (`PropertiesForm`'s `types`): add `"point"` to edit points. */
  types?: PropertyType[];
  /**
   * A counter: each new value opens the edit form of the selected node or edge, on its first field, and brings the
   * Inspector tab forward (such as a graph menu's Edit). The value it mounts with opens nothing; without `editing` it
   * does nothing.
   */
  editRequest?: number;
  /**
   * The selection (a working set's): with two or more items and none inspected (`selectedId` null), the built-in tab
   * sums them up: nodes by label, relationships by type within, out of and into it, and the numeric properties.
   */
  selection?: SelectionIds;
  /** As the view's, for the summary: a relationship to a node the view hides counts in none of within, out and into. */
  hiddenCategories?: (string | null)[];
  /** As the view's, for the summary: relationships of a type it lowers, or to a node of a label it lowers, count in none. */
  hide?: HideChoice | null;
  /** With an item of a multi-selection inspected: "Back to 12 selected" returns to the summary. */
  onBack?(): void;
  /** Escape in the summary clears the selection; focus goes to the empty note. */
  onClearSelection?(): void;
  /** "Show neighbours only" on a node: show only it and its neighbours. Each node action shows only when given. */
  onFocusNode?(id: string): void;
  /** "Expand neighbours" on a node. */
  onExpand?(id: string): void;
  /** "Pin" on a node that is not pinned. */
  onPin?(id: string): void;
  /** "Unpin" on a pinned node. */
  onUnpin?(id: string): void;
  /** "Remove from view" on a node: out of what the views show, not the database. */
  onRemove?(id: string): void;
  /** The pinned nodes, for Pin or Unpin. */
  pinnedIds?: readonly string[];
}

/** A node's working-set actions, as the kit's NodePopover names them. */
interface NodeActions {
  onFocusNode?(id: string): void;
  onExpand?(id: string): void;
  onPin?(id: string): void;
  onUnpin?(id: string): void;
  onRemove?(id: string): void;
  pinned?: boolean;
}

/** An open-the-form request for the item with this id; `used` once its form has opened. */
type EditRequest = { id: string; n: number; used: boolean };

interface Editable {
  editing?: GraphEditing;
  onEdited?(outcome: EditOutcome): void;
  types?: PropertyType[];
  /** An edit request for this item (its number): open the form, or focus it when open, then call `onOpened`. */
  openRequest?: number;
  onOpened?(): void;
}

type HeadingLevel = 2 | 3 | 4 | 5;

const INSPECTOR_TAB = "inspector";
/** How much of the neighbouring tab stays in sight when the strip scrolls a tab into view. */
const TAB_PEEK = 24;

/** Labels (nodes only), name and properties, with Edit and the form when `save` is given; children follow. */
function Item({
  labels, name, properties, save, onEdited, openRequest, onOpened, level, types, children, actions, focusName,
}: {
  labels?: string[];
  name: string;
  properties: Record<string, unknown>;
  save?(patch: NodePatch): Promise<EditOutcome>;
  level: HeadingLevel;
  children?: ReactNode;
  /** Shown under the name while the form is closed. */
  actions?: ReactNode;
  /** Focus the name when the item shows (opened from a selection table). */
  focusName?: boolean;
} & Omit<Editable, "editing">) {
  const editable = !!save;
  const requested = openRequest !== undefined && editable;
  const [open, setOpen] = useState(requested);
  // The form focuses its first field when it opens from a request, not from Edit
  const [focusOnOpen, setFocusOnOpen] = useState(requested);
  const [ran, setRan] = useState<string | null>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // A new request: open the form, or when it is open keep the unsaved edits and only focus its first field again
  const [handled, setHandled] = useState(requested ? openRequest : undefined);
  const [refocus, setRefocus] = useState(0);
  if (openRequest !== undefined && openRequest !== handled && editable) {
    setHandled(openRequest);
    if (open) setRefocus(refocus + 1);
    else {
      setRan(null);
      setFocusOnOpen(true);
      setOpen(true);
    }
  }
  useEffect(() => {
    if (openRequest !== undefined && editable) onOpened?.();
  }, [openRequest, editable, onOpened]);
  useEffect(() => {
    if (refocus > 0 && formRef.current) focusFirstField(formRef.current);
  }, [refocus]);
  useEffect(() => {
    if (focusName) nameRef.current?.focus();
  }, [focusName]);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    // Cancel and Save hand focus back to Edit
    if (wasOpen.current && !open) editButton.current?.focus();
    wasOpen.current = open;
  }, [open]);
  const Name = `h${level}` as const;
  const Section = `h${Math.min(level + 1, 6)}` as "h3";
  const heading = <Section className="gu-eyebrow">Properties</Section>;
  return (
    <>
      {labels && !open ? (
        <div className="gu-inspector-labels">
          {/* Only the first label is the node's category, so only its swatch is a style control */}
          {labels.map((label, index) => (
            <LabelChip key={`${index}:${label}`} label={label} interactive={index === 0} />
          ))}
        </div>
      ) : null}
      <Name ref={nameRef} className="gu-inspector-name" title={name} tabIndex={focusName ? -1 : undefined}>
        {name}
      </Name>
      {open ? null : actions}
      {/* The open form has its own Labels and Properties headings */}
      {open ? null : save ? (
        <div className="gu-inspector-section">
          {heading}
          <Button
            ref={editButton}
            size="sm"
            variant="ghost"
            onClick={() => {
              setRan(null);
              setFocusOnOpen(false);
              setOpen(true);
            }}
          >
            Edit
          </Button>
        </div>
      ) : (
        heading
      )}
      {open && save ? (
        <PropertiesForm
          ref={formRef}
          heading={Section}
          labels={labels}
          properties={properties}
          types={types}
          autoFocus={focusOnOpen}
          onCancel={() => setOpen(false)}
          onSave={async (patch) => {
            let outcome: EditOutcome;
            try {
              outcome = await save(patch);
            } catch (error) {
              // A thrown write is a failed outcome too, so the app hears of it
              outcome = { ok: false, message: error instanceof Error ? error.message : String(error) };
            }
            onEdited?.(outcome);
            if (outcome.ok) {
              setRan(outcome.statement);
              setOpen(false);
            }
            return outcome;
          }}
        />
      ) : (
        <dl className="gu-inspector-rows">
          {Object.entries(properties).map(([key, value]) => (
            <div className="gu-inspector-row" key={key}>
              <dt className="gu-inspector-key">{key}</dt>
              <dd className="gu-inspector-value" title={tagTitle(value, text(value))}>
                {text(value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {/* Mounted from the start: a live region born with its text can go unannounced */}
      <p className="gu-inspector-ran" role="status">
        {ran !== null ? `Ran: ${ran}` : null}
      </p>
      {children}
    </>
  );
}

function EdgeDetails({ edge, level, editing, ...rest }: { edge: ResultEdge; level: HeadingLevel; focusName?: boolean } & Editable) {
  return (
    <Item
      {...rest}
      name={edge.type}
      properties={edge.properties}
      save={editing ? ({ set, remove }) => editing.updateEdge(edge.id, { set, remove }) : undefined}
      level={level}
    />
  );
}

function NodeDetails({
  node, result, onSelect, level, editing, onFocusNode, onExpand, onPin, onUnpin, onRemove, pinned, ...rest
}: { node: ResultNode; result: QueryResult; onSelect(id: string): void; level: HeadingLevel; focusName?: boolean } & Editable & NodeActions) {
  const byId = useMemo(() => new Map(result.nodes.map((n) => [n.id, n])), [result]);
  // The provider's caption, so a node has the name the views give it
  const caption = useOptionalCategories()?.caption ?? displayName;
  const relations = useMemo(
    () =>
      // Once per edge: a backend repeats an edge in every row it appears in
      [...new Map(result.edges.map((e) => [e.id, e])).values()].flatMap((e) => {
        // An edge whose other end is not in the result is skipped, as the graph skips it
        if (e.source === node.id && byId.has(e.target)) return [{ key: e.id, out: true, type: e.type, other: e.target }];
        if (e.target === node.id && byId.has(e.source)) return [{ key: e.id, out: false, type: e.type, other: e.source }];
        return [];
      }),
    [result, node.id, byId],
  );
  const Section = `h${Math.min(level + 1, 6)}` as "h3";
  const act = (label: string, run?: (id: string) => void) =>
    run ? (
      <Button size="sm" variant="ghost" onClick={() => run(node.id)}>
        {label}
      </Button>
    ) : null;
  const pin = pinned ? act("Unpin", onUnpin) : act("Pin", onPin);
  const any = onFocusNode || onExpand || pin || onRemove;
  return (
    <Item
      {...rest}
      actions={
        any ? (
          <div className="gu-inspector-actions" role="group" aria-label="Node actions">
            {act(SHOW_NEIGHBOURS_LABEL, onFocusNode)}
            {act(EXPAND_NEIGHBOURS_LABEL, onExpand)}
            {pin}
            {act(REMOVE_FROM_VIEW_LABEL, onRemove)}
          </div>
        ) : null
      }
      labels={node.labels}
      name={caption(node)}
      properties={node.properties}
      save={editing ? (patch) => editing.updateNode(node.id, patch) : undefined}
      level={level}
    >
      <Section className="gu-eyebrow">Relationships</Section>
      <ul className="gu-inspector-rels" aria-label="Relationships">
        {relations.map((r) => {
          const other = byId.get(r.other);
          const name = other ? caption(other) : r.other;
          return (
            <li className="gu-inspector-rel" key={r.key}>
              <span className="gu-inspector-arrow" role="img" aria-label={r.out ? "to" : "from"}>
                {r.out ? "→" : "←"}
              </span>
              <span className="gu-inspector-type" title={r.type}>
                {r.type}
              </span>
              {r.other === node.id ? (
                // A self-loop leads back to this node: nothing to select
                <span className="gu-inspector-other gu-inspector-self" title={name}>
                  {name}
                </span>
              ) : (
                <button type="button" className="gu-inspector-other" title={name} onClick={() => onSelect(r.other)}>
                  {name}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Item>
  );
}

/**
 * The side panel for the selected node (labels, name, properties and relationships) or edge (type and properties).
 * Extra tabs follow the first. With `editing`, Edit opens a form for the labels and properties.
 */
export function Inspector({
  result, selectedId, onSelect, tabs = [], propertiesName = "Inspector", tab, onTabChange, refused, headingLevel = 2,
  editing, onEdited, editRequest, content, types, selection, hiddenCategories, hide, onBack, onClearSelection,
  onFocusNode, onExpand, onPin, onUnpin, onRemove, pinnedIds,
}: InspectorProps) {
  const [own, setOwn] = useState(INSPECTOR_TAB);
  const active = tab ?? own;
  const choose = (id: string) => {
    setOwn(id);
    onTabChange?.(id);
  };
  const [bringForward, setBringForward] = useState(0);
  const tabChange = useRef(onTabChange);
  useLayoutEffect(() => {
    tabChange.current = onTabChange;
  });
  useEffect(() => {
    if (bringForward > 0) tabChange.current?.(INSPECTOR_TAB);
  }, [bringForward]);
  const [seenRequest, setSeenRequest] = useState(editRequest);
  const [request, setRequest] = useState<EditRequest | null>(null);
  if (editRequest !== seenRequest) {
    setSeenRequest(editRequest);
    if (editRequest !== undefined && editing && selectedId !== null) {
      setRequest({ id: selectedId, n: (request?.n ?? 0) + 1, used: false });
      setOwn(INSPECTOR_TAB);
      // Reported from an effect: a parent's state cannot change while this renders
      if (active !== INSPECTOR_TAB) setBringForward((n) => n + 1);
    }
  } else if (request && request.id !== selectedId) {
    // A later selection starts with its form closed
    setRequest(null);
  }
  // Used once: the form does not open again when the Inspector tab comes back
  const onOpened = useCallback(() => setRequest((r) => (r && !r.used ? { ...r, used: true } : r)), []);
  useAssignFrom(result);
  const all = [{ id: INSPECTOR_TAB, name: propertiesName }, ...tabs];
  const current = all.some((t) => t.id === active) ? active : INSPECTOR_TAB;
  const node = result && selectedId !== null ? result.nodes.find((n) => n.id === selectedId) : undefined;
  // shortcut: a node wins when a node and an edge share an id; give the selection its kind once a host has both
  const edge = !node && result && selectedId !== null ? result.edges.find((e) => e.id === selectedId) : undefined;
  const openRequest = request !== null && request.id === selectedId && !request.used ? request.n : undefined;
  const edits = { editing, onEdited, openRequest, onOpened, types };
  const strip = useRef<HTMLDivElement>(null);
  const tabIds = all.map((t) => `${t.id}:${t.name}`).join(" ");
  // The strip scrolls on its own: the chosen tab comes into view there with a peek of its neighbour, so a pointer can
  // reach the next tab; no outer box scrolls with it. The first tab shows the strip from its start (its padding too),
  // the last to its end
  const reveal = useCallback(() => {
    const list = strip.current;
    const chosen = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!list || !chosen) return;
    if (!chosen.previousElementSibling) list.scrollLeft = 0;
    else if (!chosen.nextElementSibling) list.scrollLeft = list.scrollWidth;
    else {
      const outer = list.getBoundingClientRect();
      const box = chosen.getBoundingClientRect();
      const left = box.left - TAB_PEEK;
      const right = box.right + TAB_PEEK;
      if (left < outer.left) list.scrollLeft -= outer.left - left;
      else if (right > outer.right) list.scrollLeft += right - outer.right;
    }
    markCut(list);
  }, []);
  // A new choice, a tab added or renamed, and a resized column each bring the chosen tab back
  useEffect(() => reveal(), [current, tabIds, reveal]);
  useEffect(() => {
    const list = strip.current;
    if (!list) return;
    markCut(list);
    if (typeof ResizeObserver !== "function") return;
    const watch = new ResizeObserver(() => reveal());
    watch.observe(list);
    return () => watch.disconnect();
  }, [tabIds, reveal]);
  // A vertical wheel scrolls the strip sideways; at either end it leaves the wheel to the page
  useEffect(() => {
    const list = strip.current;
    if (!list) return;
    const onWheel = (event: WheelEvent) => {
      // Ctrl or Cmd with the wheel, and a trackpad pinch, zoom the page: the browser's
      if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      // Firefox can report lines (or pages) rather than pixels
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? event.deltaY * list.clientWidth : event.deltaY;
      const max = list.scrollWidth - list.clientWidth;
      const next = Math.max(0, Math.min(max, list.scrollLeft + delta));
      if (max <= 0 || next === list.scrollLeft) return;
      event.preventDefault();
      list.scrollLeft = next;
      markCut(list);
    };
    list.addEventListener("wheel", onWheel, { passive: false });
    return () => list.removeEventListener("wheel", onWheel);
  }, []);
  // A multi-selection: summed up, or one of its items with the way back
  const multi = selection !== undefined && selection.nodes.length + selection.edges.length >= 2;
  const backTo = multi && onBack && (node || edge) ? (
    <Button className="gu-inspector-back" size="sm" variant="ghost" onClick={onBack}>
      Back to {selectedText(selection.nodes.length)}
    </Button>
  ) : null;
  const actions: NodeActions = { onFocusNode, onExpand, onPin, onUnpin, onRemove, pinned: node ? pinnedIds?.includes(node.id) : false };
  // Escape in the summary empties it: focus goes to the note that takes its place
  const empty = useRef<HTMLDivElement>(null);
  const toEmpty = useRef(false);
  useEffect(() => {
    if (!toEmpty.current) return;
    toEmpty.current = false;
    empty.current?.focus();
  });
  const main = isSlotContent(content) ? (
    content
  ) : refused ? (
    <StateNote kind={refused} />
  ) : node && result ? (
    // Keyed, so a new selection starts with the form closed
    <>
      {backTo}
      <NodeDetails key={node.id} node={node} result={result} onSelect={onSelect} level={headingLevel} focusName={backTo !== null} {...edits} {...actions} />
    </>
  ) : edge ? (
    <>
      {backTo}
      <EdgeDetails key={edge.id} edge={edge} level={headingLevel} focusName={backTo !== null} {...edits} />
    </>
  ) : multi && result ? (
    <Summary result={result} selection={selection} hiddenCategories={hiddenCategories} hide={hide} level={headingLevel} />
  ) : onClearSelection ? (
    <div ref={empty} className="gu-inspector-empty" tabIndex={-1}>
      <StateNote kind="note" message={NO_SELECTION_NOTE} />
    </div>
  ) : (
    <StateNote kind="note" message={NO_SELECTION_NOTE} />
  );
  // Escape on a selection's details or summary clears it (not in a field or the form): focus goes to the empty note
  const clearOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || !onClearSelection || isSlotContent(content) || (!node && !edge && !multi)) return;
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
    toEmpty.current = true;
    onClearSelection();
  };
  // Arrow keys, Home and End move between the tabs and select them (UI SDK's tabs pattern)
  return (
    <Tabs render={<section />} className="gu-inspector" value={current} onValueChange={(id) => id !== null && choose(id)}>
      <TabsList ref={strip} className="gu-inspector-tabs" aria-label="Inspector panels" onScroll={(e) => markCut(e.currentTarget)}>
        {all.map((t) => (
          <TabsTab key={t.id} value={t.id}>
            {t.name}
          </TabsTab>
        ))}
      </TabsList>
      {all.map((t) => (
        <TabsPanel key={t.id} value={t.id} className="gu-inspector-body" onKeyDown={t.id === INSPECTOR_TAB ? clearOnEscape : undefined}>
          {t.id === INSPECTOR_TAB ? main : tabs.find((extra) => extra.id === t.id)?.content}
        </TabsPanel>
      ))}
    </Tabs>
  );
}
