// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CategoryProvider, LabelStylePopover, ThemeProvider, usePhone } from "../../src/index.js";

describe("server rendering", () => {
  it("an open style popover renders nothing on the server instead of throwing", () => {
    expect(typeof document).toBe("undefined");
    const html = renderToString(
      <ThemeProvider>
        <CategoryProvider>
          <LabelStylePopover category="Person" onClose={() => {}} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(html).not.toContain("Style of Person");
  });

  it("usePhone is false on the server instead of throwing", () => {
    function Probe() {
      return <p>{usePhone() ? "phone" : "not a phone"}</p>;
    }
    expect(renderToString(<Probe />)).toBe("<p>not a phone</p>");
  });
});
