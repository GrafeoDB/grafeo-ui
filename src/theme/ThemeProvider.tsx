import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { DARK, LIGHT } from "./palette.js";
import { DEFAULT_STORAGE_KEY, readStoredTheme, storeTheme } from "./theme-store.js";
import type { Palette, Theme } from "./types.js";

export interface ThemeContextValue {
  theme: Theme;
  setTheme(theme: Theme): void;
  toggle(): void;
  palette: Palette;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  /** The theme when none is stored. Default "dark". */
  defaultTheme?: Theme;
  /** The localStorage key. Default "grafeo-theme". */
  storageKey?: string;
  children?: ReactNode;
}

export function ThemeProvider({ defaultTheme = "dark", storageKey = DEFAULT_STORAGE_KEY, children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme(storageKey, defaultTheme));
  // Another key is another stored choice: read it when the key changes
  const [key, setKey] = useState(storageKey);
  if (key !== storageKey) {
    setKey(storageKey);
    setThemeState(readStoredTheme(storageKey, defaultTheme));
  }

  // A layout effect, so the first paint already has the theme
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setTheme = useCallback(
    (next: Theme) => {
      setThemeState(next);
      storeTheme(next, storageKey);
    },
    [storageKey],
  );
  const toggle = useCallback(() => setTheme(theme === "dark" ? "light" : "dark"), [theme, setTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggle, palette: theme === "dark" ? DARK : LIGHT }),
    [theme, setTheme, toggle],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme needs a ThemeProvider above it");
  return value;
}

/** The theme, or null without a ThemeProvider above (for parts that work without one). Not exported from the package. */
export function useOptionalTheme(): ThemeContextValue | null {
  return useContext(ThemeContext);
}
