import { useCallback, useSyncExternalStore } from "react";

/** Whether a media query matches; false on the server and where `matchMedia` is missing. */
export function useMediaQuery(query: string): boolean {
  // One subscription per query, not one per render
  const subscribe = useCallback(
    (notify: () => void) => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches,
    () => false,
  );
}

/** The window width below which `AppShell`'s sidebar and inspector become drawers. */
export const NARROW_QUERY = "(max-width: 899.98px)";

/** Whether the window is narrow (`NARROW_QUERY`), as `AppShell` decides it; false on the server. */
export function useNarrow(): boolean {
  return useMediaQuery(NARROW_QUERY);
}

/** The window size at which `AppShell` shows its `phoneTabs` instead of its grid. */
export const PHONE_QUERY = "(max-width: 640px), (max-height: 500px)";

/** Whether the window is a phone's (`PHONE_QUERY`), as `AppShell` decides it; false on the server. */
export function usePhone(): boolean {
  return useMediaQuery(PHONE_QUERY);
}
