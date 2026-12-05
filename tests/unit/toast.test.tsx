import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "../../src/index.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Buttons() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.show("Link copied.")}>copy</button>
      <button onClick={() => toast.show("Query saved.")}>save</button>
    </>
  );
}

const setup = () =>
  render(
    <ToastProvider>
      <Buttons />
    </ToastProvider>,
  );

const click = (name: string) => act(() => void fireEvent.click(screen.getByRole("button", { name })));
const shown = () => document.querySelector('[data-slot="toast-title"]')?.textContent ?? null;
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("Toast", () => {
  it("announces the message in a status region", () => {
    setup();
    click("copy");
    wait(500);
    expect(screen.getByRole("status")).toHaveTextContent("Link copied.");
    expect(shown()).toBe("Link copied.");
  });

  it("hides after 4000 ms", () => {
    setup();
    click("copy");
    wait(3900);
    expect(shown()).toBe("Link copied.");
    wait(1500);
    expect(shown()).toBeNull();
  });

  it("stays while hovered and goes after the pointer leaves", () => {
    setup();
    click("copy");
    const toast = document.querySelector(".gu-toast-region")!;
    act(() => void fireEvent.pointerEnter(toast));
    act(() => void fireEvent.mouseEnter(toast));
    wait(10000);
    expect(shown()).toBe("Link copied.");
    act(() => void fireEvent.pointerLeave(toast));
    act(() => void fireEvent.mouseLeave(toast));
    wait(5000);
    expect(shown()).toBeNull();
  });

  it("a new message replaces the current one and restarts the delay", () => {
    setup();
    click("copy");
    wait(3000);
    click("save");
    expect(shown()).toBe("Query saved.");
    wait(3000);
    expect(shown()).toBe("Query saved.");
    wait(2000);
    expect(shown()).toBeNull();
  });

  it("shows at 3,999 ms and is gone at 4,001 ms", () => {
    setup();
    click("copy");
    wait(3999);
    expect(shown()).toBe("Link copied.");
    wait(2);
    expect(shown()).toBeNull();
  });

  it("stays while focus is inside it, and F6 moves focus there and back", () => {
    setup();
    click("copy");
    const copy = screen.getByRole("button", { name: "copy" });
    act(() => copy.focus());
    act(() => void fireEvent.keyDown(document.activeElement!, { key: "F6" }));
    const toast = document.querySelector(".gu-toast")!;
    expect(toast.contains(document.activeElement)).toBe(true);
    wait(10000);
    expect(shown()).toBe("Link copied.");
    act(() => void fireEvent.keyDown(document.activeElement!, { key: "F6" }));
    expect(document.activeElement).toBe(copy);
  });

  it("stays out of the tab order after a hover, a focus and a new message", () => {
    setup();
    click("copy");
    const region = document.querySelector(".gu-toast-region")!;
    const tabStops = () => region.querySelectorAll("button, a, [tabindex]:not([tabindex='-1'])");
    act(() => void fireEvent.pointerEnter(region));
    act(() => void fireEvent.mouseEnter(region));
    expect(tabStops()).toHaveLength(0);
    act(() => void fireEvent.pointerLeave(region));
    act(() => void fireEvent.mouseLeave(region));
    act(() => (document.querySelector(".gu-toast") as HTMLElement).focus());
    expect(tabStops()).toHaveLength(0);
    act(() => (document.activeElement as HTMLElement).blur());
    click("save");
    expect(shown()).toBe("Query saved.");
    expect(tabStops()).toHaveLength(0);
  });

  it("is not a tab stop", () => {
    setup();
    click("copy");
    expect(document.querySelector(".gu-toast-region")!.querySelectorAll("button, a, [tabindex]:not([tabindex='-1'])")).toHaveLength(0);
  });

  it("useToast outside the provider throws an error naming ToastProvider", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Buttons />)).toThrow(/ToastProvider/);
    error.mockRestore();
  });
});
