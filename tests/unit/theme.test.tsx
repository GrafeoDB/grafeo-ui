import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, ThemeSwitch, useTheme } from "../../src/index.js";
import { ThemeProvider as ViewThemeProvider } from "kosmeo-view";
import { DARK, GRAFEO_PRESET, LIGHT } from "../../src/views/palette.js";

// A side's palette as the views draw with it: everything but its DOM tokens
const paletteOf = (p: typeof DARK) => Object.fromEntries(Object.entries(p).filter(([key]) => key !== "tokens"));
// The custom properties the kit set on its root, by token name
const rootTokens = () => {
  const root = document.querySelector<HTMLElement>(".gu-theme")!;
  return Object.fromEntries([...root.style].filter((name) => name.startsWith("--gu-")).map((name) => [name.slice(5), root.style.getPropertyValue(name)]));
};

function Probe({ onPalette }: { onPalette: (p: unknown) => void }) {
  onPalette(useTheme().palette);
  return null;
}

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("theme", () => {
  it("opens dark by default", () => {
    render(<ThemeProvider><ThemeSwitch /></ThemeProvider>);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("a new storageKey brings that key's stored theme", () => {
    localStorage.setItem("studio-theme", "light");
    const { rerender } = render(<ThemeProvider><ThemeSwitch /></ThemeProvider>);
    expect(document.documentElement.dataset.theme).toBe("dark");
    rerender(<ThemeProvider storageKey="studio-theme"><ThemeSwitch /></ThemeProvider>);
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("restores a stored light theme", () => {
    localStorage.setItem("grafeo-theme", "light");
    render(<ThemeProvider><ThemeSwitch /></ThemeProvider>);
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("switch toggles, stores, and relabels", async () => {
    render(<ThemeProvider><ThemeSwitch /></ThemeProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("grafeo-theme")).toBe("light");
    expect(screen.getByRole("button", { name: "Switch to dark theme" })).toBeInTheDocument();
  });

  it("palette follows the theme", async () => {
    let palette: unknown;
    render(
      <ThemeProvider>
        <Probe onPalette={(p) => (palette = p)} />
        <ThemeSwitch />
      </ThemeProvider>,
    );
    expect(palette).toEqual(paletteOf(DARK));
    await userEvent.click(screen.getByRole("button"));
    expect(palette).toEqual(paletteOf(LIGHT));
  });

  it("storage blocked: opens dark and the switch still works", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<ThemeProvider><ThemeSwitch /></ThemeProvider>);
    expect(document.documentElement.dataset.theme).toBe("dark");
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    });
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});

describe("the kit's ThemeProvider and Grafeo's", () => {
  it("the kit's own stores under kosmeo-view-theme; the package's under grafeo-theme", async () => {
    const user = userEvent.setup();
    const view = render(<ViewThemeProvider><ThemeSwitch /></ViewThemeProvider>);
    await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(localStorage.getItem("kosmeo-view-theme")).toBe("light");
    expect(localStorage.getItem("grafeo-theme")).toBeNull();
    view.unmount();
    localStorage.clear();
    render(<ThemeProvider><ThemeSwitch /></ThemeProvider>);
    await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(localStorage.getItem("grafeo-theme")).toBe("light");
    expect(localStorage.getItem("kosmeo-view-theme")).toBeNull();
  });

  it("LIGHT and DARK are Grafeo's preset, never the kit's default", () => {
    expect({ light: LIGHT, dark: DARK }).toEqual(GRAFEO_PRESET);
    let palette: unknown;
    render(<ViewThemeProvider><Probe onPalette={(p) => (palette = p)} /></ViewThemeProvider>);
    expect(palette).not.toEqual(paletteOf(DARK));
  });

  it("no kosmeo token value reaches the kit's root in a Grafeo app, on either side", async () => {
    render(<ThemeProvider><ThemeSwitch /></ThemeProvider>);
    expect(rootTokens()).toEqual(GRAFEO_PRESET.dark.tokens);
    await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(rootTokens()).toEqual(GRAFEO_PRESET.light.tokens);
  });

  it("preset picks one of the kit's presets", () => {
    render(<ThemeProvider preset="print"><ThemeSwitch /></ThemeProvider>);
    expect(document.querySelector(".gu-theme")).toHaveAttribute("data-preset", "print");
  });

  it("palettes, deprecated, lays its colours over Grafeo's preset, keeps Grafeo's tokens, and warns once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const palettes = { light: { ...LIGHT, background: "#fefefe" }, dark: { ...DARK, background: "#010101" } };
    let palette: { background?: string } | undefined;
    const view = render(<ThemeProvider palettes={palettes}><Probe onPalette={(p) => (palette = p as typeof palette)} /></ThemeProvider>);
    expect(palette?.background).toBe("#010101");
    // The palette's own background reaches its token; every other token is Grafeo's
    expect(rootTokens()).toEqual({ ...GRAFEO_PRESET.dark.tokens, background: "#010101" });
    view.rerender(<ThemeProvider palettes={palettes}><Probe onPalette={(p) => (palette = p as typeof palette)} /></ThemeProvider>);
    expect(warn.mock.calls.filter(([text]) => String(text).includes("palettes"))).toHaveLength(1);
  });
});
