import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FORBIDDEN_NOTE } from "../../src/states.js";

// The kit's stage, stubbed to show the placeholder of the view it would draw: what Grafeo's wrapper hands each view
vi.mock("kosmeo-view", async (original) => ({
  ...(await original<typeof import("kosmeo-view")>()),
  GraphStage: ({ dimension, view, view3d }: { dimension: string; view: { placeholder?: ReactNode }; view3d: { placeholder?: ReactNode } }) =>
    dimension === "3d" ? <div data-testid="view3d">{view3d.placeholder}</div> : <div data-testid="view">{view.placeholder}</div>,
}));

const { GraphStage } = await import("../../src/views/GraphStage.js");

afterEach(cleanup);

describe("GraphStage", () => {
  it("shows a refused query in 3D as in 2D", () => {
    const view = render(<GraphStage result={null} dimension="2d" view={{ refused: "forbidden" }} />);
    expect(screen.getByTestId("view")).toHaveTextContent(FORBIDDEN_NOTE);
    view.rerender(<GraphStage result={null} dimension="3d" view={{ refused: "forbidden" }} />);
    expect(screen.getByTestId("view3d")).toHaveTextContent(FORBIDDEN_NOTE);
  });
});
