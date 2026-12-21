import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { LANGUAGES, type LanguageId } from "../editor/language-modes.js";
import { Tooltip } from "kosmeo-view/parts";
import { ShellRootContext } from "./context.js";

export interface QueryTab {
  id: string;
  name: string;
  language: LanguageId;
}

export interface QueryTabsProps {
  tabs: QueryTab[];
  /** The tab in the editor; null while a page shows instead. */
  activeId: string | null;
  onSelect(id: string): void;
  onClose(id: string): void;
  onAdd(): void;
  /**
   * Renames a tab. With it, double-click or F2 edits the tab's name in a field over the tab: Enter or leaving the
   * field keeps a new, non-empty name (trimmed), Escape keeps the old one. Without it, tabs are not renamed.
   */
  onRename?(id: string, name: string): void;
}

const languageName = (id: LanguageId) => LANGUAGES.find((l) => l.id === id)?.name ?? id;

/** The room a close button takes at its tab's end: its 18px and the 8px after it (`.gu-query-tab-close`). */
const CLOSE_ROOM = 26;

/**
 * The query tabs in the top bar. A tablist with manual activation (UI SDK's tabs pattern): arrow keys, Home and End
 * move focus, Enter, Space or a click selects; Delete closes and F2 renames (with onRename). Each tab shows its language in the link colour, then its
 * name, and a close button. The close buttons sit over their tabs but outside the tablist, which holds tabs only. In an
 * AppShell, a new tab from the + button sends focus to the shell's query editor.
 */
export function QueryTabs({ tabs, activeId, onSelect, onClose, onAdd, onRename }: QueryTabsProps) {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const add = useRef<HTMLButtonElement>(null);
  // The tab whose name is being edited; focus goes back to its tab when the edit ends
  const [editing, setEditing] = useState<string | null>(null);
  const refocus = useRef<string | null>(null);
  const editingTab = tabs.find((t) => t.id === editing);
  // A tab closed mid-edit ends the edit: a later tab with the same id does not open in it
  if (editing !== null && !editingTab) setEditing(null);
  // The field lies over its tab, outside the tablist (which holds tabs only), inside a clip over the scrolling strip, so
  // a tab scrolled partly out of the strip shows only that part of the field
  const strip = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const tablist = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<{ clip: CSSProperties; field: CSSProperties } | null>(null);
  // Each tab's right edge in the strip, where its close button sits: in the strip's scrolling box, beside the tablist,
  // so the buttons scroll with the tabs
  const [ends, setEnds] = useState<ReadonlyMap<string, number>>(new Map());
  useLayoutEffect(() => {
    const list = tablist.current;
    if (!list) return;
    const place = () => {
      const next = new Map([...buttons.current].map(([id, el]) => [id, el.offsetLeft + el.offsetWidth]));
      setEnds((before) => (before.size === next.size && [...next].every(([id, x]) => before.get(id) === x) ? before : next));
    };
    place();
    // A name, a font that loads or a tab that comes or goes changes the tablist's width
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    sizes?.observe(list);
    return () => sizes?.disconnect();
  }, [tabs]);
  // The tab under the pointer and the tab with focus: their close buttons show
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const leave = (id: string) => setHovered((h) => (h === id ? null : h));
  useLayoutEffect(() => {
    if (editing === null) return;
    const place = () => {
      const tab = buttons.current.get(editing)?.getBoundingClientRect();
      const host = strip.current;
      const list = scroller.current;
      if (!tab || !host || !list) return;
      // An absolute box is placed from its parent's padding edge, inside any border
      const around = host.getBoundingClientRect();
      const inner = list.getBoundingClientRect();
      setOver({
        clip: {
          left: inner.left - around.left - host.clientLeft,
          top: inner.top - around.top - host.clientTop,
          width: inner.width,
          height: inner.height,
        },
        field: { left: tab.left - inner.left, top: tab.top - inner.top, width: tab.width, height: tab.height },
      });
    };
    place();
    // The field moves with its tab: when the strip scrolls, and when the strip or the tablist changes size
    const list = scroller.current;
    list?.addEventListener("scroll", place);
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    for (const el of [strip.current, list, tablist.current]) if (el) sizes?.observe(el);
    return () => {
      list?.removeEventListener("scroll", place);
      sizes?.disconnect();
      setOver(null);
    };
    // A tab added or closed before this one moves it
  }, [editing, tabs]);
  useEffect(() => {
    if (editing !== null || refocus.current === null) return;
    buttons.current.get(refocus.current)?.focus();
    refocus.current = null;
  }, [editing]);

  // Enter and Escape put focus back on the tab; leaving the field (Tab, a click elsewhere) lets it go where it went
  const finish = (tab: QueryTab, value: string | null, refocusTab: boolean) => {
    // Escape, then the blur of the removed field, must not keep the name
    if (editing !== tab.id) return;
    const name = value?.trim() ?? "";
    if (value !== null && name !== "" && name !== tab.name) onRename?.(tab.id, name);
    if (refocusTab) refocus.current = tab.id;
    setEditing(null);
  };
  // The active tab scrolls into view when the strip is narrower than the tabs
  useEffect(() => {
    if (activeId !== null) buttons.current.get(activeId)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  const move = (index: number) => buttons.current.get(tabs[index].id)?.focus();

  // The keys of this strip; the tabs pattern handles the rest
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "Delete") close(index);
    else if (event.key === "F2" && onRename) setEditing(tabs[index].id);
    else return;
    event.preventDefault();
  };

  // Focus moves to the next tab (the previous one for the last), or to New query tab when none is left, before this
  // one goes, so it never drops to the page
  const close = (index: number) => {
    if (tabs.length > 1) move(index === tabs.length - 1 ? index - 1 : index + 1);
    else add.current?.focus();
    onClose(tabs[index].id);
  };

  // A tab the + button added takes focus to the shell's query editor, which now holds its query: left on +, typing
  // there would add a tab per space
  const root = useContext(ShellRootContext);
  const added = useRef<number | null>(null);
  useEffect(() => {
    const before = added.current;
    added.current = null;
    if (before === null || tabs.length <= before || root === undefined) return;
    root?.querySelector<HTMLElement>(".gu-shell-editor .cm-content")?.focus();
  }, [tabs, root]);

  return (
    <Tabs
      ref={strip}
      className="gu-query-tabs"
      activation="manual"
      value={activeId}
      onValueChange={(id, details) => {
        // A closed tab is the app's to replace (through onClose), not the tablist's
        if (details.reason === "item-removed") details.cancel();
        else if (id !== null) onSelect(id);
      }}
    >
      <div ref={scroller} className="gu-query-strip">
        <TabsList ref={tablist} className="gu-query-tablist" aria-label="Query tabs">
          {tabs.map((tab, index) => (
            <TabsTab
              key={tab.id}
              ref={(el: HTMLButtonElement | null) => {
                if (el) buttons.current.set(tab.id, el);
                else buttons.current.delete(tab.id);
              }}
              value={tab.id}
              className="gu-query-tab-button"
              data-active={tab.id === activeId ? "true" : undefined}
              data-hover={hovered === tab.id ? "true" : undefined}
              aria-keyshortcuts={onRename ? "Delete F2" : "Delete"}
              title={`${languageName(tab.language)} ${tab.name}`}
              onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => onKeyDown(event, index)}
              onDoubleClick={onRename ? () => setEditing(tab.id) : undefined}
              onPointerEnter={() => setHovered(tab.id)}
              onPointerLeave={() => leave(tab.id)}
              onFocus={() => setFocused(tab.id)}
              onBlur={() => setFocused((f) => (f === tab.id ? null : f))}
            >
              <span className="gu-query-tab-lang">{languageName(tab.language)}</span>
              <span className="gu-query-tab-name">{tab.name}</span>
            </TabsTab>
          ))}
        </TabsList>
        {/* Outside the tablist, over the end of its tab, and out of the tab order: Delete closes the focused tab */}
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            className="gu-query-tab-close"
            aria-label={`Close tab ${tab.name}`}
            tabIndex={-1}
            style={{ left: (ends.get(tab.id) ?? 0) - CLOSE_ROOM }}
            data-shown={tab.id === activeId || tab.id === hovered || tab.id === focused ? "true" : undefined}
            onPointerEnter={() => setHovered(tab.id)}
            onPointerLeave={() => leave(tab.id)}
            onClick={() => close(index)}
          >
            <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        ))}
      </div>
      {editingTab ? (
        <div className="gu-query-tab-rename" style={over?.clip}>
          <input
            className="gu-query-tab-input"
            aria-label={`Rename ${editingTab.name}`}
            style={over?.field}
            defaultValue={editingTab.name}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => {
              if (event.key === "Enter") finish(editingTab, event.currentTarget.value, true);
              else if (event.key === "Escape") finish(editingTab, null, true);
              else return;
              event.preventDefault();
              event.stopPropagation();
            }}
            onBlur={(event) => finish(editingTab, event.currentTarget.value, false)}
          />
        </div>
      ) : null}
      <Tooltip content="New query tab" side="bottom" type="label">
        <button
          ref={add}
          type="button"
          className="gu-query-tab-add"
          aria-label="New query tab"
          onClick={() => {
            added.current = tabs.length;
            onAdd();
          }}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" focusable="false">
            <path d="M8 3v10M3 8h10" />
          </svg>
        </button>
      </Tooltip>
    </Tabs>
  );
}
