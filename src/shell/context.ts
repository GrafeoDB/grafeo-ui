import { createContext, useContext } from "react";

/** What the shell shares with the top bar and the sidebar items: the narrow-screen sidebar drawer. */
export interface ShellContextValue {
  /** The id of the sidebar element, for the top-bar button's aria-controls. */
  sidebarId: string;
  sidebarOpen: boolean;
  /** Opens the drawer; focus returns to `opener` when it closes. */
  openSidebar(opener: HTMLElement | null): void;
  closeSidebar(): void;
}

export const ShellContext = createContext<ShellContextValue | null>(null);

/** Inside the shell's results area: the results panel reports here whether it is collapsed. */
export const ShellResultsContext = createContext<((collapsed: boolean) => void) | null>(null);

/** The shell around this part, or null outside a shell (or in a shell without a sidebar). */
export function useShell(): ShellContextValue | null {
  return useContext(ShellContext);
}

/** The shell's results area around this part, or null outside one. */
export function useShellResults(): ((collapsed: boolean) => void) | null {
  return useContext(ShellResultsContext);
}

/**
 * How many pixels at the bottom of the main area a drawer covers: the open inspector drawer (below 900px) or the simple
 * variant's results drawer; 0 otherwise. The graph view reads it to keep the selected node and its floating controls
 * in view above the drawer.
 */
export const ShellCoverContext = createContext(0);

export function useShellCover(): number {
  return useContext(ShellCoverContext);
}

/** The shell's root element around this part: undefined outside a shell, null until the shell has mounted. */
export const ShellRootContext = createContext<HTMLElement | null | undefined>(undefined);
