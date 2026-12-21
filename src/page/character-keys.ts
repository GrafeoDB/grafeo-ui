import { useCallback, useSyncExternalStore } from "react";

// The switch for single-character shortcuts (WCAG 2.1.4), kept in localStorage under the app's key, so ShortcutHelp's
// switch and the stage's keys read one setting, in every tab
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}

/** Whether the single-character shortcuts are on (default), and the switch; without a key they stay on. */
export function useCharacterKeys(key: string | undefined): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, () => (key === undefined ? true : read(key)), () => true);
  const set = useCallback(
    (next: boolean) => {
      if (key === undefined) return;
      try {
        localStorage.setItem(key, next ? "on" : "off");
      } catch {
        // A storage the page may not use keeps the keys as they were
      }
      for (const listener of listeners) listener();
    },
    [key],
  );
  return [on, set];
}
