import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { ShellContext, ShellCoverContext, ShellResultsContext, ShellRootContext, type ShellContextValue } from "./context.js";
import {
  INSPECTOR_WIDTH, LESSON_PANEL_WIDTH, narrowGrid, PHONE_TABS_HEIGHT, RESULTS_HEIGHT, SIDEBAR_WIDTH, STATUS_HEIGHT, TOP_HEIGHT,
  wideGrid, type ShellVariant,
} from "./grid.js";
import { PhoneTabs, type PhoneTabsProps } from "./PhoneTabs.js";
import { Separator } from "./Separator.js";
import { NARROW_QUERY, usePhone } from "./useMediaQuery.js";
import { isSlotContent as present } from "../page/slot.js";

export type { ShellVariant } from "./grid.js";

export interface AppShellProps {
  /** workbench: the studio and IDE layout; simple: no inspector, results in a drawer; lesson: Learn's layout. */
  variant: ShellVariant;
  /** The top bar, usually a TopBar. */
  top: ReactNode;
  /** The sidebar, usually a Sidebar. Below 900px it becomes a drawer behind a top-bar button. */
  sidebar?: ReactNode;
  editor?: ReactNode;
  /** The main area: the graph view and its floating parts. */
  main?: ReactNode;
  /** The inspector column (workbench only). Below 900px it is a drawer over the graph, open while `inspectorOpen`. */
  inspector?: ReactNode;
  results?: ReactNode;
  /** The status bar, usually a StatusBar. */
  status?: ReactNode;
  /** A full page in place of the editor, main, inspector and results areas (the studio's other screens). */
  page?: ReactNode;
  /** Lesson only: a header above, and a panel beside, the editor and main. */
  lessonHeader?: ReactNode;
  lessonPanel?: ReactNode;
  /** Simple only: the results drawer shows while this is true. */
  resultsOpen?: boolean;
  /** Below 900px: whether the inspector drawer is open (usually: a node is selected). */
  inspectorOpen?: boolean;
  /** Below 900px: shows a close button on the inspector drawer, and Escape in the drawer calls it. */
  onInspectorClose?(): void;
  /** On a phone (`PHONE_QUERY`) the shell shows the top bar, these tabs and the status bar instead of its grid. */
  phoneTabs?: PhoneTabsProps;
}

const RESULTS_MIN = 80;

const isNarrow = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(NARROW_QUERY).matches;

const INSPECTOR_MIN = 220;
/** The canvas keeps at least this much room when the results or the inspector grow. */
const CANVAS_MIN_HEIGHT = 200;
const CANVAS_MIN_WIDTH = 320;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));


type Box = { width: number; height: number };

/**
 * An element's size, for the separators' largest values; null until measured (and always in jsdom). It takes the
 * element through a callback ref, so an area that mounts later (the main area after a page) is measured too.
 */
function useBox<T extends HTMLElement>(): [(el: T | null) => void, Box | null] {
  const [el, setEl] = useState<T | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    if (!el || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setBox({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, el ? box : null];
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

/**
 * The app frame shared by the Grafeo apps: top bar, sidebar, the work areas and the status bar on one grid. It fills
 * its container's height. Between the main area and the results, and between the main area and the inspector, are
 * separators that resize by keyboard (16px per arrow key) and pointer.
 */
export function AppShell({
  variant, top, sidebar, editor, main, inspector, results, status, page, lessonHeader, lessonPanel, resultsOpen = false,
  inspectorOpen = false, onInspectorClose, phoneTabs,
}: AppShellProps) {
  const phone = usePhone();
  const [root, box] = useBox<HTMLDivElement>();
  // The root element, for parts that place themselves in the shell (a node card as a sheet)
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const rootRef = useCallback(
    (el: HTMLDivElement | null) => {
      root(el);
      setRootEl(el);
    },
    [root],
  );
  const [mainBox, mainSize] = useBox<HTMLElement>();
  const [resultsBox, resultsArea] = useBox<HTMLDivElement>();
  const [inspectorBox, inspectorArea] = useBox<HTMLElement>();
  const [isNarrowScreen, setNarrow] = useState(isNarrow);
  const sidebarId = useId();
  const [resultsHeight, setResultsHeight] = useState(RESULTS_HEIGHT);
  // Reported by a ResultsPanel in the results area
  const [resultsCollapsed, setResultsCollapsed] = useState(false);
  const [inspectorWidth, setInspectorWidth] = useState(INSPECTOR_WIDTH);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const hasSidebar = present(sidebar);

  const isPage = present(page);
  // The work areas stay mounted while a page shows, hidden and inert, so a page visit keeps the graph's positions,
  // zoom and selection, the editor's text and undo history, and the panel sizes. These say which areas exist; the
  // grid only gives them room when no page shows
  const hasInspector = variant === "workbench" && present(inspector);
  const showInspector = !isPage && hasInspector;
  const hasResultsArea = present(results);
  const hasResults = !isPage && hasResultsArea;
  const mountResults = hasResultsArea && (variant !== "simple" || resultsOpen);
  const showResults = !isPage && mountResults;
  const hasLesson = variant === "lesson";

  // The largest sizes leave the canvas some room, measured on the main area itself so the editor's height (and the
  // lesson header's) counts whatever it is: a results row can take what the canvas has above its minimum, a drawer
  // can cover the canvas down to its minimum. Before anything is measured, fixed caps apply
  const resultsRoom =
    variant === "simple"
      ? mainSize && mainSize.height - CANVAS_MIN_HEIGHT
      : mainSize && resultsArea && mainSize.height + resultsArea.height - CANVAS_MIN_HEIGHT;
  const resultsMax = resultsRoom !== null ? Math.max(RESULTS_MIN, Math.round(resultsRoom)) : 640;
  const inspectorMax = box
    ? Math.max(INSPECTOR_MIN, Math.round(box.width - (hasSidebar ? SIDEBAR_WIDTH : 0) - CANVAS_MIN_WIDTH))
    : 560;
  const resultsSize = clamp(resultsHeight, RESULTS_MIN, resultsMax);
  const inspectorSize = clamp(inspectorWidth, INSPECTOR_MIN, inspectorMax);

  const input = {
    variant,
    sidebar: hasSidebar,
    page: isPage,
    editor: !isPage && present(editor),
    inspector: showInspector,
    results: hasResults,
    lessonHeader: !isPage && hasLesson && present(lessonHeader),
    lessonPanel: !isPage && hasLesson && present(lessonPanel),
    resultsHeight: resultsSize,
    resultsCollapsed: showResults && resultsCollapsed,
    inspectorWidth: inspectorSize,
  };
  const wide = wideGrid(input);
  const narrow = narrowGrid(input);
  // The bars' heights, so a part can sit above them (a sheet over the main area)
  const bars = {
    "--gu-shell-top-height": `${TOP_HEIGHT}px`,
    "--gu-shell-status-height": `${present(status) ? STATUS_HEIGHT : 0}px`,
  };
  const style = {
    ...bars,
    "--gu-shell-columns": wide.columns,
    "--gu-shell-rows": wide.rows,
    "--gu-shell-areas": wide.areas,
    "--gu-shell-narrow-columns": narrow.columns,
    "--gu-shell-narrow-rows": narrow.rows,
    "--gu-shell-narrow-areas": narrow.areas,
    "--gu-shell-results-size": `${resultsSize}px`,
    "--gu-shell-lesson-width": `${LESSON_PANEL_WIDTH}px`,
  } as CSSProperties;

  // The drawer belongs to narrow screens: widening the window closes it
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(NARROW_QUERY);
    const onChange = () => {
      setNarrow(query.matches);
      if (!query.matches) setSidebarOpen(false);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // Focus moves into the drawer when it opens and back to its opener when it closes
  const wasOpen = useRef(false);
  useEffect(() => {
    if (sidebarOpen) closeButton.current?.focus();
    else if (wasOpen.current) opener.current?.focus();
    wasOpen.current = sidebarOpen;
  }, [sidebarOpen]);

  const openSidebar = useCallback((from: HTMLElement | null) => {
    opener.current = from;
    setSidebarOpen(true);
  }, []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const context = useMemo<ShellContextValue | null>(
    () => (hasSidebar ? { sidebarId, sidebarOpen, openSidebar, closeSidebar } : null),
    [hasSidebar, sidebarId, sidebarOpen, openSidebar, closeSidebar],
  );

  // The inspector drawer hands focus back, when it is closed, to the last thing focused outside it: read as focus
  // moves, so an inspector that focuses a control of its own on open does not hide where focus came from
  const mainArea = useRef<HTMLElement>(null);
  const inspectorEl = useRef<HTMLElement | null>(null);
  const outsideInspector = useRef<HTMLElement | null>(null);
  // Stable, so React does not detach it on each render: an inspector child that focuses itself on open must already
  // count as inside
  const inspectorRef = useCallback(
    (el: HTMLElement | null) => {
      inspectorEl.current = el;
      inspectorBox(el);
    },
    [inspectorBox],
  );
  const onFocusIn = (event: FocusEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof HTMLElement && !inspectorEl.current?.contains(target)) outsideInspector.current = target;
  };

  const closeInspector = () => {
    if (!onInspectorClose) return;
    const back = outsideInspector.current;
    onInspectorClose();
    (back?.isConnected && back !== mainArea.current ? back : mainArea.current)?.focus();
  };

  const onInspectorKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Only the narrow-screen drawer closes on Escape; the desktop column stays. A popup inside (a label's style
    // popover) that took the Escape marks it handled, and the drawer stays open
    if (event.key !== "Escape" || event.defaultPrevented || !inspectorOpen || !onInspectorClose || !isNarrow()) return;
    event.preventDefault();
    event.stopPropagation();
    closeInspector();
  };

  const onSidebarKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape" && !event.defaultPrevented && sidebarOpen) {
      event.stopPropagation();
      closeSidebar();
    }
  };

  // A part next to the shell rather than in it (the toast region) sits above the bottom bars at phone width too: their
  // height (the phone tabs, if any, and the status bar) goes on the page's root while this shell shows
  const bottomBars = (phoneTabs ? PHONE_TABS_HEIGHT : 0) + (present(status) ? STATUS_HEIGHT : 0);
  useLayoutEffect(() => {
    if (!phone) return;
    const root = document.documentElement.style;
    root.setProperty("--gu-shell-bottom", `${bottomBars}px`);
    return () => void root.removeProperty("--gu-shell-bottom");
  }, [phone, bottomBars]);

  // The open inspector drawer covers the bottom of the main area on a narrow screen, and the simple variant's results
  // drawer covers it at any width
  const cover =
    showInspector && inspectorOpen && isNarrowScreen && inspectorArea
      ? Math.round(inspectorArea.height)
      : variant === "simple" && showResults && resultsArea
        ? Math.round(resultsArea.height)
        : 0;

  // While the drawer is open, the rest of the shell is out of reach; the hidden work areas are, while a page shows
  const away = sidebarOpen || undefined;
  const workAway = sidebarOpen || isPage || undefined;

  if (phoneTabs && phone) {
    return (
      <ShellRootContext.Provider value={rootEl}>
        <div
          ref={setRootEl}
          className="gu-root gu-shell gu-shell-phone"
          data-view-root=""
          style={{ ...bars, "--gu-shell-tabs-height": `${PHONE_TABS_HEIGHT}px` } as CSSProperties}
          data-variant={variant}
        >
          <div className="gu-shell-top">{top}</div>
          <div className="gu-shell-phone-body">
            <PhoneTabs {...phoneTabs} />
          </div>
          {present(status) && <div className="gu-shell-status">{status}</div>}
        </div>
      </ShellRootContext.Provider>
    );
  }

  return (
    <ShellContext.Provider value={context}>
      <ShellRootContext.Provider value={rootEl}>
        <div
          ref={rootRef}
          className="gu-root gu-shell"
          data-view-root=""
          style={style}
          data-variant={variant}
          data-sidebar={hasSidebar ? "true" : undefined}
          data-inspector-open={showInspector ? String(inspectorOpen) : undefined}
          onFocus={onFocusIn}
        >
          <div className="gu-shell-top" inert={away}>
            {top}
          </div>
          {hasSidebar && (
            <aside
              id={sidebarId}
              className="gu-shell-sidebar"
              aria-label="Sidebar"
              data-open={String(sidebarOpen)}
              onKeyDown={onSidebarKeyDown}
            >
              <button ref={closeButton} type="button" className="gu-shell-close gu-shell-sidebar-close" aria-label="Close sidebar" onClick={closeSidebar}>
                <CloseIcon />
              </button>
              {sidebar}
            </aside>
          )}
          {hasSidebar && sidebarOpen && <div className="gu-shell-scrim" aria-hidden="true" onClick={closeSidebar} />}
          {isPage && (
            <main className="gu-shell-page" inert={away}>
              {page}
            </main>
          )}
          {hasLesson && present(lessonHeader) && (
            <div className="gu-shell-lesson-header" hidden={isPage} inert={workAway}>
              {lessonHeader}
            </div>
          )}
          {hasLesson && present(lessonPanel) && (
            <div className="gu-shell-lesson-panel" hidden={isPage} inert={workAway}>
              {lessonPanel}
            </div>
          )}
          {present(editor) && (
            <div className="gu-shell-editor" hidden={isPage} inert={workAway}>
              {editor}
            </div>
          )}
          <main
            ref={(el) => {
              mainArea.current = el;
              mainBox(el);
            }}
            className="gu-shell-main" tabIndex={-1} hidden={isPage} inert={workAway}>
            <ShellCoverContext.Provider value={cover}>{main}</ShellCoverContext.Provider>
          </main>
          {hasInspector && (
            <aside
              ref={inspectorRef}
              className="gu-shell-inspector" aria-label="Inspector" hidden={isPage} inert={workAway} onKeyDown={onInspectorKeyDown}>
              <Separator
                className="gu-shell-separator-inspector"
                orientation="vertical"
                label="Resize inspector"
                value={inspectorSize}
                min={INSPECTOR_MIN}
                max={inspectorMax}
                onChange={setInspectorWidth}
              />
              {onInspectorClose && (
                <button type="button" className="gu-shell-close gu-shell-inspector-close" aria-label="Close inspector" onClick={closeInspector}>
                  <CloseIcon />
                </button>
              )}
              {inspector}
            </aside>
          )}
          {mountResults && (
            <div ref={resultsBox} className="gu-shell-results" data-collapsed={resultsCollapsed ? "true" : undefined} hidden={isPage} inert={workAway}>
              {resultsCollapsed ? null : (
                <Separator
                  className="gu-shell-separator-results"
                  orientation="horizontal"
                  label="Resize results"
                  value={resultsSize}
                  min={RESULTS_MIN}
                  max={resultsMax}
                  onChange={setResultsHeight}
                />
              )}
              <ShellResultsContext.Provider value={setResultsCollapsed}>{results}</ShellResultsContext.Provider>
            </div>
          )}
          {present(status) && (
            <div className="gu-shell-status" inert={away}>
              {status}
            </div>
          )}
        </div>
      </ShellRootContext.Provider>
    </ShellContext.Provider>
  );
}
