import { tags as t, type Tag } from "@lezer/highlight";
import { describe, expect, it } from "vitest";
import { grafeoHighlightStyle } from "../../src/editor/grafeo-theme.js";

function specFor(tag: Tag) {
  return grafeoHighlightStyle.specs.find((s) => (Array.isArray(s.tag) ? s.tag.includes(tag) : s.tag === tag));
}

describe("grafeo editor highlight style", () => {
  it("colours each token from the brief", () => {
    expect(specFor(t.keyword)).toMatchObject({ color: "var(--gu-link)", fontWeight: "500" });
    expect(specFor(t.typeName)).toMatchObject({ color: "var(--gu-data-3)" });
    expect(specFor(t.string)).toMatchObject({ color: "var(--gu-syntax-string)" });
    expect(specFor(t.number)).toMatchObject({ color: "var(--gu-syntax-number)" });
    expect(specFor(t.comment)).toMatchObject({ color: "var(--gu-muted-foreground)", fontStyle: "italic" });
    expect(specFor(t.variableName)).toMatchObject({ color: "var(--gu-foreground)" });
    expect(specFor(t.punctuation)).toMatchObject({ color: "var(--gu-muted-foreground)" });
  });

  it("uses only --gu-* variables for colour, so a theme switch is pure CSS", () => {
    for (const spec of grafeoHighlightStyle.specs) {
      if (spec.color !== undefined) expect(spec.color).toMatch(/^var\(--gu-[a-z0-9-]+\)$/);
    }
  });
});
