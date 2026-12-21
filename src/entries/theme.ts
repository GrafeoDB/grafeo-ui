// The theme, shared by the entries that draw with it (`/shell`, `/graph`, `/page`): not an entry of its own.

export type { Palette, Theme } from "kosmeo-view/parts";
export { DARK, LIGHT } from "../views/palette.js";
export { contrast } from "kosmeo-view/parts";
export { readStoredTheme, storeTheme } from "../views/theme.js";
export { ThemeProvider } from "../views/theme.js";
export type { ThemeProviderProps } from "../views/theme.js";
export { useTheme } from "kosmeo-view/parts";
export type { ThemeContextValue } from "kosmeo-view/parts";
export { ThemeSwitch } from "kosmeo-view/parts";
