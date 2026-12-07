import { ThemeProvider as ViewThemeProvider, type ThemeProviderProps as ViewThemeProviderProps } from "../theme/ThemeProvider.js";
import { readStoredTheme as readStored, storeTheme as store } from "../theme/theme-store.js";
import { GRAFEO_PRESET } from "./palette.js";
import type { Palette, Theme } from "../theme/types.js";

/** Where a Grafeo app keeps its theme, so a choice stored before the views moved still holds. */
export const GRAFEO_THEME_KEY = "grafeo-theme";

export interface ThemeProviderProps extends ViewThemeProviderProps {
  /** The localStorage key. Default "grafeo-theme". */
  storageKey?: string;
  /** The colours of each theme. Default Grafeo's preset (`LIGHT` and `DARK`, from its design tokens), so a change to the views' default moves nothing in a Grafeo app. */
  palettes?: { light: Palette; dark: Palette };
}

export function ThemeProvider({ storageKey = GRAFEO_THEME_KEY, palettes = GRAFEO_PRESET, ...rest }: ThemeProviderProps) {
  return <ViewThemeProvider {...rest} storageKey={storageKey} palettes={palettes} />;
}

/** The stored theme, or `fallback` (dark) when nothing valid is stored or storage is blocked. */
export function readStoredTheme(key: string = GRAFEO_THEME_KEY, fallback: Theme = "dark"): Theme {
  return readStored(key, fallback);
}

/** Stores the theme. A blocked or full storage is ignored: the theme still holds for the session. */
export function storeTheme(theme: Theme, key: string = GRAFEO_THEME_KEY): void {
  store(theme, key);
}
