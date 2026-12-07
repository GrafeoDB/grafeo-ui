import { createContext, useContext } from "react";

/**
 * How many pixels at the bottom of the view's area a drawer covers, as the page around the view says (an app shell's
 * open drawer); 0 without one. The graph view reads it to keep the selected node and its floating controls in view.
 */
export const ViewCoverContext = createContext(0);

export function useViewCover(): number {
  return useContext(ViewCoverContext);
}

/**
 * The element a card's sheet mounts into, as the page around the view gives it: undefined without one (the sheet goes
 * to the document's body), null until that element has mounted (the sheet waits for it).
 */
export const ViewRootContext = createContext<HTMLElement | null | undefined>(undefined);
