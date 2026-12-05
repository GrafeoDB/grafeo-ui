import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";

export interface PhoneTab {
  id: string;
  name: string;
  /** A number after the name, such as the table's row count; part of the tab's name ("Table, 13"). */
  count?: number;
  /** What `count` counts, read after it but not drawn, such as "rows" ("Table, 13 rows"). */
  countLabel?: string;
  content: ReactNode;
  /**
   * Where focus goes when this tab is shown while focus was in the tab that hides (a Compare from the editor showing
   * the table); default the tab's panel, or its first control when it has one.
   */
  initialFocus?(): HTMLElement | null;
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** A popup in the page's top layer or a portal: a menu, a dialog, a listbox or a popover. */
const POPUP = '[popover], [role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"]';

/** Focus in a popup (a menu, a popover) whose open opener sits in `panel`, as a portal is not inside it. */
function inPopupOf(panel: HTMLElement, focused: Element): boolean {
  for (const opener of panel.querySelectorAll('[aria-expanded="true"][aria-controls]')) {
    for (const id of opener.getAttribute("aria-controls")!.split(/\s+/)) {
      if (document.getElementById(id)?.contains(focused)) return true;
    }
  }
  return false;
}

export interface PhoneTabsProps {
  tabs: PhoneTab[];
  /** The id of the tab that shows. */
  active: string;
  onChange(id: string): void;
}

/**
 * One view at a time with the tab list at the bottom, for phones. Every panel stays mounted, hidden while its tab is
 * not selected, so a view keeps its state (graph camera, editor text). When the shown tab changes while focus is in
 * the one that hides, focus moves to the new tab's `initialFocus`, else its panel (its first control when it has one),
 * so it is not lost to the page.
 */
export function PhoneTabs({ tabs, active, onChange }: PhoneTabsProps) {
  const panels = useRef(new Map<string, HTMLElement>());
  const shown = useRef(active);
  const latest = useRef(tabs);
  useLayoutEffect(() => {
    latest.current = tabs;
  });
  // The tab focus last came from: a popup opened from a tab (a card at a point, a submenu, a menu whose opener closed)
  // has no opener left to find, so focus that moved from a panel into a popup stays that panel's. Focus anywhere else
  // outside the panels (the tab list, the top bar) belongs to no tab
  const from = useRef<string | null>(null);
  // The panel itself when focus last went to one (a panel with no control of its own is a tab stop), else null
  const onPanel = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const track = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      onPanel.current = [...panels.current.values()].find((el) => el === target) ?? null;
      const panel = [...panels.current].find(([, el]) => el.contains(target));
      if (panel) from.current = panel[0];
      else if (!target.closest(POPUP)) from.current = null;
      else {
        // A popup reached from nowhere (focus had fallen to the page, which fires no focusin) or from outside the
        // panels and popups was not opened from a tab
        const before = event.relatedTarget instanceof Element ? event.relatedTarget : null;
        if (!before || (![...panels.current.values()].some((el) => el.contains(before)) && !before.closest(POPUP))) from.current = null;
      }
    };
    document.addEventListener("focusin", track);
    return () => document.removeEventListener("focusin", track);
  }, []);
  // A panel focused while it had no control (a table whose query still runs) stops being a tab stop once one renders,
  // and the browser drops its focus to the page: focus goes to that first control instead. Focus moved on since stays
  const watch = useRef<MutationObserver | null>(null);
  useEffect(() => {
    if (typeof MutationObserver !== "function") return;
    const observer = new MutationObserver((records) => {
      for (const { target } of records) {
        const panel = target as HTMLElement;
        const focused = document.activeElement;
        if (panel !== onPanel.current || panel.hidden || panel.hasAttribute("tabindex")) continue;
        if (focused && focused !== panel && focused !== document.body) continue;
        panel.querySelector<HTMLElement>(FOCUSABLE)?.focus();
      }
    });
    watch.current = observer;
    for (const el of panels.current.values()) observer.observe(el, { attributes: true, attributeFilter: ["tabindex"] });
    return () => {
      observer.disconnect();
      watch.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = active;
    if (before === active) return;
    const hidden = panels.current.get(before);
    const focused = document.activeElement;
    const inPopup = !!focused?.closest(POPUP) && ![...panels.current.values()].some((el) => el.contains(focused));
    const was = !!focused && !!hidden && (hidden.contains(focused) || inPopupOf(hidden, focused) || (inPopup && from.current === before));
    if (!was) return;
    const tab = latest.current.find((t) => t.id === active);
    const panel = panels.current.get(active);
    if (!panel) return;
    // A panel is a tab stop only without a control of its own (UI SDK's tabs): else its first control takes focus
    const fallback = panel.tabIndex >= 0 ? panel : (panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel);
    const target = tab?.initialFocus?.() ?? fallback;
    target.focus();
    // A target not mounted, or out of view, takes no focus: the default does
    if (!panel.contains(document.activeElement)) fallback.focus();
  }, [active]);
  return (
    <Tabs
      className="gu-phone-tabs"
      value={active}
      onValueChange={(id) => id !== null && onChange(String(id))}
    >
      {tabs.map((t) => (
        <TabsPanel
          key={t.id}
          value={t.id}
          className="gu-phone-panel"
          keepMounted
          ref={(el: HTMLDivElement | null) => {
            if (el) {
              panels.current.set(t.id, el);
              watch.current?.observe(el, { attributes: true, attributeFilter: ["tabindex"] });
            } else panels.current.delete(t.id);
          }}
        >
          {t.content}
        </TabsPanel>
      ))}
      <TabsList className="gu-phone-list" aria-label="Views">
        {tabs.map((t) => (
          // With a count, the name is given whole ("Table, 13 rows"): hidden text inside the tab would be read with a
          // space of its own around it
          <TabsTab
            key={t.id}
            value={t.id}
            aria-label={t.count === undefined ? undefined : `${t.name}, ${t.count.toLocaleString("en")}${t.countLabel ? ` ${t.countLabel}` : ""}`}
          >
            {t.name}
            {t.count !== undefined ? (
              <>
                {" "}
                <span className="gu-phone-count">{t.count.toLocaleString("en")}</span>
              </>
            ) : null}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  );
}
