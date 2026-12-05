import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AnchoredCard, CategoryProvider, Choice, Field, Inspector, Menu, MenuButton, MenuItem, MenuPopup, ModelCard, QueryEditor, ResultsPanel,
  SidebarGroup, SidebarItem, SidebarList, SidebarSection, ThemeProvider, type QueryResult,
} from "../../src/index.js";

afterEach(cleanup);

const result: QueryResult = {
  columns: ["n"],
  rows: [[1]],
  nodes: [{ id: "a", labels: ["Person"], properties: { name: "Richard" } }],
  edges: [],
};

const wrap = (ui: React.ReactNode) =>
  render(
    <ThemeProvider>
      <CategoryProvider>{ui}</CategoryProvider>
    </ThemeProvider>,
  );

describe("AnchoredCard", () => {
  it("is a dialog named by its title, with a header above it, focusing its first field", async () => {
    render(
      <AnchoredCard title="New node" anchor={{ x: 100, y: 100 }} onClose={() => {}} header={<span>Person</span>}>
        <input aria-label="Name" />
      </AnchoredCard>,
    );
    const dialog = await screen.findByRole("dialog", { name: "New node" });
    expect(dialog).toHaveClass("gu-card");
    expect(within(dialog).getByText("Person").compareDocumentPosition(within(dialog).getByText("New node"))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus());
  });

  it("gives its content close, and calls onClose once it has closed; returnFocus takes focus", async () => {
    const onClose = vi.fn();
    const back = document.createElement("button");
    document.body.append(back);
    render(
      <AnchoredCard title="New node" anchor={{ x: 100, y: 100 }} onClose={onClose} returnFocus={() => back}>
        {(close) => (
          <button type="button" onClick={close}>
            Save
          </button>
        )}
      </AnchoredCard>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(back).toHaveFocus();
    back.remove();
  });

  it('initialFocus "none" leaves focus to the content', async () => {
    render(
      <>
        <button type="button">outside</button>
        <AnchoredCard title="New node" anchor={{ x: 100, y: 100 }} onClose={() => {}} initialFocus="none">
          <input aria-label="Name" />
        </AnchoredCard>
      </>,
    );
    const outside = screen.getByRole("button", { name: "outside" });
    outside.focus();
    const dialog = await screen.findByRole("dialog", { name: "New node" });
    expect(within(dialog).getByRole("textbox", { name: "Name" })).not.toHaveFocus();
    expect(outside).toHaveFocus();
  });

  it("first-field prefers a field to a button before it, in the header or the content", async () => {
    render(
      <AnchoredCard title="New node" anchor={{ x: 100, y: 100 }} onClose={() => {}} header={<button type="button">Labels</button>}>
        <button type="button">Pick a label</button>
        <input aria-label="Name" />
      </AnchoredCard>,
    );
    await screen.findByRole("dialog", { name: "New node" });
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus());
  });

  it("Escape closes it, calls onClose, and focus goes back to where it was", async () => {
    const onClose = vi.fn();
    function Opener() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            New node
          </button>
          {open ? (
            <AnchoredCard title="Create" anchor={{ x: 100, y: 100 }} onClose={() => (onClose(), setOpen(false))}>
              <input aria-label="Name" />
            </AnchoredCard>
          ) : null}
        </>
      );
    }
    render(<Opener />);
    const opener = screen.getByRole("button", { name: "New node" });
    await userEvent.click(opener);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  it("a click outside closes it", async () => {
    const onClose = vi.fn();
    render(
      <>
        <button type="button">elsewhere</button>
        <AnchoredCard title="New node" anchor={{ x: 100, y: 100 }} onClose={onClose}>
          <input aria-label="Name" />
        </AnchoredCard>
      </>,
    );
    await screen.findByRole("dialog", { name: "New node" });
    await userEvent.click(screen.getByRole("button", { name: "elsewhere" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("as a sheet has a Close button", async () => {
    const onClose = vi.fn();
    render(
      <AnchoredCard title="New node" sheet onClose={onClose}>
        <input aria-label="Name" />
      </AnchoredCard>,
    );
    const dialog = await screen.findByRole("dialog", { name: "New node" });
    expect(dialog).toHaveClass("gu-card-sheet");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});

describe("Field around a group control", () => {
  it("a click on the label text does not pick an option, and the hint still describes the group", async () => {
    const onChange = vi.fn();
    render(
      <Field label="Mode" hint="Locked while a database is open.">
        <Choice label="Mode" value="lpg" options={[{ id: "lpg", name: "LPG" }, { id: "rdf", name: "RDF" }]} onChange={onChange} />
      </Field>,
    );
    await userEvent.click(screen.getByText("Mode", { selector: "span" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(document.querySelector("label")).toBeNull();
    expect(screen.getByRole("group", { name: "Mode" })).toHaveAccessibleDescription("Locked while a database is open.");
  });

  it("a component that passes its props on to an input is named by the label, as one in a label was", () => {
    function TextInput(props: React.ComponentProps<"input">) {
      return <input className="gu-input" {...props} />;
    }
    render(
      <Field label="Batch size" hint="Rows per transaction.">
        <TextInput />
      </Field>,
    );
    expect(screen.getByRole("textbox", { name: "Batch size" })).toHaveAccessibleDescription("Rows per transaction.");
  });

  it("a Choice keeps the name it gives itself", () => {
    render(
      <Field label="Query mode">
        <Choice label="Mode" value="lpg" options={[{ id: "lpg", name: "LPG" }]} onChange={() => {}} />
      </Field>,
    );
    expect(screen.getByRole("group", { name: "Mode" })).toBeInTheDocument();
  });
});

describe("Field", () => {
  it("names its control, and links the error then the hint as its description", () => {
    render(
      <Field label="Dimensions" hint="Leave empty to take it from the data." error="A whole number is needed.">
        <input aria-describedby="own" />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Dimensions" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    const ids = input.getAttribute("aria-describedby")!.split(" ");
    expect(ids.map((id) => document.getElementById(id)?.textContent ?? id)).toEqual([
      "A whole number is needed.",
      "own",
      "Leave empty to take it from the data.",
    ]);
  });

  it("without a hint or an error is the label alone, as the panels' fields", () => {
    const { container } = render(
      <Field label="Key">
        <input />
      </Field>,
    );
    expect(container.firstElementChild).toHaveClass("gu-panel-field");
    expect(container.firstElementChild!.tagName).toBe("LABEL");
    expect(screen.getByRole("textbox", { name: "Key" })).not.toHaveAttribute("aria-describedby");
    expect(container.querySelectorAll(".gu-panel-field .gu-panel-field")).toHaveLength(0);
  });
});

describe("SidebarGroup", () => {
  it("is a group named by its eyebrow heading", () => {
    render(
      <SidebarSection title="Data" plain>
        <SidebarGroup title="Downloads">
          <SidebarList aria-label="Downloads">
            <SidebarItem label="LDBC SF1" />
          </SidebarList>
        </SidebarGroup>
      </SidebarSection>,
    );
    const group = screen.getByRole("group", { name: "Downloads" });
    expect(within(group).getByRole("heading", { name: "Downloads", level: 3 })).toHaveClass("gu-eyebrow");
    expect(group).toHaveClass("gu-sidebar-group");
  });
});

describe("MenuItem description", () => {
  it("is a muted line under the label, read as the item's description, not its name", async () => {
    render(
      <Menu>
        <MenuButton>Compare</MenuButton>
        <MenuPopup>
          <MenuItem value="current" description="Run the editor query in every language of this mode.">
            Compare this query
          </MenuItem>
        </MenuPopup>
      </Menu>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Compare" }));
    const item = await screen.findByRole("menuitem", { name: "Compare this query" });
    expect(item).toHaveAccessibleDescription("Run the editor query in every language of this mode.");
    expect(item.querySelector(".gu-menu-item-description")).toHaveTextContent("Run the editor query");
  });
});

describe("a slot given false or an empty string is left out", () => {
  // As an app writes them: `content={showModel && <ModelCard />}`
  for (const empty of [false, ""] as const) {
    it(`Inspector content={${JSON.stringify(empty)}} keeps the built-in tab`, () => {
      wrap(<Inspector result={result} selectedId="a" onSelect={() => {}} content={empty} />);
      expect(screen.getByRole("heading", { name: "Richard" })).toBeInTheDocument();
    });

    it(`QueryEditor actions={${JSON.stringify(empty)}} draws no actions box`, () => {
      render(<QueryEditor value="" onChange={() => {}} language="gql" onRun={() => {}} actions={empty} />);
      expect(document.querySelector(".gu-editor-actions")).toBeNull();
    });

    it(`MenuItem description={${JSON.stringify(empty)}} adds no description`, async () => {
      render(
        <Menu>
          <MenuButton>Compare</MenuButton>
          <MenuPopup>
            <MenuItem value="current" description={empty}>
              Compare this query
            </MenuItem>
          </MenuPopup>
        </Menu>,
      );
      await userEvent.click(screen.getByRole("button", { name: "Compare" }));
      const item = await screen.findByRole("menuitem", { name: "Compare this query" });
      expect(item).not.toHaveAttribute("aria-describedby");
      expect(item.querySelector(".gu-menu-item-description")).toBeNull();
    });
  }
});

describe("MenuItem description with the app's own ids", () => {
  it("keeps the app's aria-describedby after the description, and the app's aria-labelledby as the name", async () => {
    render(
      <>
        <span id="why">Needs a database.</span>
        <span id="name">Compare now</span>
        <Menu>
          <MenuButton>Compare</MenuButton>
          <MenuPopup>
            <MenuItem value="current" description="In every language." aria-describedby="why" aria-labelledby="name">
              Compare this query
            </MenuItem>
          </MenuPopup>
        </Menu>
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Compare" }));
    const item = await screen.findByRole("menuitem", { name: "Compare now" });
    expect(item).toHaveAccessibleDescription("In every language. Needs a database.");
  });
});

describe("QueryEditor actions", () => {
  it("renders the app's controls at the toolbar's end", () => {
    render(
      <QueryEditor value="" onChange={() => {}} language="gql" onRun={() => {}} actions={<button type="button">Compare</button>} />,
    );
    const toolbar = document.querySelector(".gu-editor-toolbar")!;
    const actions = toolbar.querySelector(".gu-editor-actions")!;
    expect(within(actions as HTMLElement).getByRole("button", { name: "Compare" })).toBeInTheDocument();
    expect(toolbar.lastElementChild).toBe(actions);
  });
});

describe("Inspector content", () => {
  it("shows in the built-in tab in place of the selection", () => {
    wrap(<Inspector result={result} selectedId="a" onSelect={() => {}} content={<p>The Person model</p>} />);
    expect(screen.getByText("The Person model")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Richard" })).toBeNull();
  });
});

describe("ModelCard onClose", () => {
  it("adds Close to the card's header", async () => {
    const onClose = vi.fn();
    wrap(<ModelCard kind="label" name="Person" count={5} properties={[]} indexes={[]} constraints={[]} onClose={onClose} />);
    const head = document.querySelector(".gu-model-head")!;
    await userEvent.click(within(head as HTMLElement).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("ResultsPanel view", () => {
  it("shows the app's view in place of the tabs, with its title and actions in the header", async () => {
    function Panel() {
      const [comparing, setComparing] = useState(true);
      return (
        <ResultsPanel
          result={result}
          view={
            comparing
              ? {
                  title: "Compare",
                  actions: (
                    <button type="button" onClick={() => setComparing(false)}>
                      Show table
                    </button>
                  ),
                  content: <p>The comparison</p>,
                }
              : undefined
          }
        />
      );
    }
    wrap(<Panel />);
    expect(screen.getByText("The comparison")).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(document.querySelector(".gu-results-header .gu-eyebrow")).toHaveTextContent("Compare");
    await userEvent.click(screen.getByRole("button", { name: "Show table" }));
    expect(screen.getByRole("tablist", { name: "Result views" })).toBeInTheDocument();
  });
});
