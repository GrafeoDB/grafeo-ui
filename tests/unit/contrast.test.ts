import path from "node:path";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "../../src/theme/contrast.js";
import { DARK, LIGHT } from "../../src/views/palette.js";

const tokens = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../tokens/grafeo.json"), "utf8"));

const TEXT: [string, string][] = [
  ...["background", "surface", "popover", "selected"].map((on): [string, string] => ["foreground", on]),
  ...["background", "surface", "popover"].map((on): [string, string] => ["muted-foreground", on]),
  ...["background", "surface"].map((on): [string, string] => ["link", on]),
  ["primary-foreground", "primary"],
  ...["syntax-string", "syntax-number", "data-3", "link"].map((fg): [string, string] => [fg, "surface"]),
  // The editor's active line is selected, so code colours are read there too
  ...["syntax-string", "syntax-number", "data-3", "link"].map((fg): [string, string] => [fg, "selected"]),
  // Comments and punctuation on the active line; the danger button and eyebrow on the page surface
  ["muted-foreground", "selected"],
  ["destructive", "surface"],
  // Error lines sit on the page, cards and muted bands
  ...["background", "surface", "muted"].flatMap((on): [string, string][] => [
    ["destructive", on],
    ["status-error", on],
  ]),
];
const NON_TEXT: [string, string][] = [
  ...["background", "surface"].flatMap((on): [string, string][] => [
    ["ring", on],
    ["input", on],
  ]),
  // The ring is also the 2px active mark (the sidebar item's bar, the query tab's underline), and a focused item can
  // be the selected one, so it is read on the selected band too
  ["ring", "selected"],
  // A data colour is a node's ring on the stage and a legend swatch on the card
  ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((n): [string, string][] => [
    [`data-${n}`, "background"],
    [`data-${n}`, "surface"],
  ]),
];

describe("contrast", () => {
  it("black on white is 21", () => {
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });

  for (const mode of ["light", "dark"] as const) {
    describe(mode, () => {
      for (const [fg, bg] of TEXT) {
        it(`${fg} on ${bg} is at least 4.5`, () => {
          expect(contrast(tokens[mode][fg], tokens[mode][bg])).toBeGreaterThanOrEqual(4.5);
        });
      }
      it("the graph's edges are at least 3 on the stage", () => {
        const palette = mode === "light" ? LIGHT : DARK;
        expect(contrast(palette.edge, palette.background)).toBeGreaterThanOrEqual(3);
      });
      // The two edge tones: input at 3 and edge-strong at 4.5 on both stages, and far enough apart to tell them apart
      for (const stage of ["background", "surface"] as const) {
        it(`edge tones on the ${stage} stage: input at least 3, edge-strong at least 4.5`, () => {
          const palette = mode === "light" ? LIGHT : DARK;
          expect(contrast(tokens[mode].input, tokens[mode][stage])).toBeGreaterThanOrEqual(3);
          expect(contrast(tokens[mode]["edge-strong"], tokens[mode][stage])).toBeGreaterThanOrEqual(4.5);
          expect(palette.strongEdge).toBe(tokens[mode]["edge-strong"]);
          expect(contrast(palette.strongEdge!, palette[stage])).toBeGreaterThanOrEqual(4.5);
        });
      }
      it("edge-strong stands apart from input, at least 1.4", () => {
        expect(contrast(tokens[mode]["edge-strong"], tokens[mode].input)).toBeGreaterThanOrEqual(1.4);
      });
      for (const [fg, bg] of NON_TEXT) {
        it(`${fg} on ${bg} is at least 3`, () => {
          expect(contrast(tokens[mode][fg], tokens[mode][bg])).toBeGreaterThanOrEqual(3);
        });
      }
    });
  }
});

describe("pressed controls", () => {
  // The pressed shade in base.css: a share of the text colour over the control's own fill (color-mix in sRGB)
  const base = readFileSync(path.resolve(import.meta.dirname, "../../src/styles/base.css"), "utf8");
  const share = Number(/color-mix\(in srgb, var\(--gu-foreground\) (\d+)%, transparent\)/.exec(base)?.[1]) / 100;
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const pressed = (fill: string, foreground: string) =>
    `#${channels(fill).map((v, i) => Math.round(v + (channels(foreground)[i] - v) * share).toString(16).padStart(2, "0")).join("")}`;

  it("the shade is read from the stylesheet", () => {
    expect(share).toBeGreaterThan(0);
  });

  for (const mode of ["light", "dark"] as const) {
    const t = tokens[mode];
    // Text on a pressed control: its own fill (hovered controls take muted, selected or accent) under the shade
    const pairs: [string, string][] = [
      ...["background", "surface", "muted", "selected", "accent"].flatMap((on): [string, string][] => [
        ["muted-foreground", on],
        ["foreground", on],
      ]),
      ["primary-foreground", "primary"],
      ["destructive", "surface"],
    ];
    for (const [fg, on] of pairs) {
      it(`${mode}: ${fg} on a pressed ${on} fill is at least 4.5`, () => {
        expect(contrast(t[fg], pressed(t[on], t.foreground))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
