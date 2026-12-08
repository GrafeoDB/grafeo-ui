import {
  readStoredTheme as readStored,
  storeTheme as store,
  ThemeProvider as ViewThemeProvider,
  type ThemeProviderProps as ViewThemeProviderProps,
} from "kosmeo-view";
import type { Palette, Theme } from "kosmeo-view";
import { useEffect, useMemo } from "react";
import { isDev } from "../dev.js";
import { GRAFEO_PRESET } from "./palette.js";

/** Where a Grafeo app keeps its theme, so a choice stored before the views moved still holds. */
export const GRAFEO_THEME_KEY = "grafeo-theme";

export interface ThemeProviderProps extends ViewThemeProviderProps {
  /** The localStorage key. Default "grafeo-theme". */
  storageKey?: string;
  /**
   * The colours of the views and their tokens, both themes: a kit preset's name or a preset object. Default Grafeo's
   * preset (`GRAFEO_PRESET`: `LIGHT` and `DARK` with Grafeo's design tokens), so a change to the kit's default
   * moves nothing in a Grafeo app.
   */
  preset?: ViewThemeProviderProps["preset"];
  /**
   * @deprecated Use `preset`; removed in 0.6.0. The canvas colours of each theme, laid over Grafeo's preset, whose
   * tokens the page keeps.
   */
  palettes?: { light: Palette; dark: Palette };
}

let warned = false;

export function ThemeProvider({
  storageKey = GRAFEO_THEME_KEY,
  preset,
  palettes,
  ...rest
}: ThemeProviderProps) {
  useEffect(() => {
    if (palettes && !warned && isDev()) {
      warned = true;
      console.warn(
        preset
          ? "@grafeo-db/ui: ThemeProvider's `palettes` is ignored when `preset` is passed; drop `palettes`, which goes in 0.6.0"
          : "@grafeo-db/ui: ThemeProvider's `palettes` is deprecated and goes in 0.6.0; pass `preset` instead",
      );
    }
  }, [palettes, preset]);
  // The same object while the palettes are, so the kit resolves the preset once
  const fromPalettes = useMemo(
    () =>
      palettes && {
        light: { ...GRAFEO_PRESET.light, ...palettes.light },
        dark: { ...GRAFEO_PRESET.dark, ...palettes.dark },
      },
    [palettes],
  );
  const chosen = preset ?? fromPalettes ?? GRAFEO_PRESET;
  return (
    <ViewThemeProvider {...rest} storageKey={storageKey} preset={chosen} />
  );
}

/** The stored theme, or `fallback` (dark) when nothing valid is stored or storage is blocked. */
export function readStoredTheme(
  key: string = GRAFEO_THEME_KEY,
  fallback: Theme = "dark",
): Theme {
  return readStored(key, fallback);
}

/** Stores the theme. A blocked or full storage is ignored: the theme still holds for the session. */
export function storeTheme(theme: Theme, key: string = GRAFEO_THEME_KEY): void {
  store(theme, key);
}
