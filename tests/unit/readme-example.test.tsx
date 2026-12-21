import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { execFileSync, execSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import type { ComponentType } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as sources from "../../src/index.js";
import { EMPTY_NOTE, FORBIDDEN_NOTE } from "../../src/index.js";

// The README's example is copied into a temp folder, against the sources instead of the published name,
// then type-checked and run: an adapter that compiles but loses data would pass a type check alone.
const root = path.resolve(import.meta.dirname, "../..");
// In the OS temp dir, so nothing is created in the tree; its tsconfig points back at the repo's
const dir = mkdtempSync(path.join(os.tmpdir(), "gu-readme-"));
const toPosix = (p: string) => p.split(path.sep).join("/");
const sourcesUrl = toPosix(path.join(root, "src/index.js"));
const readme = readFileSync(path.join(root, "README.md"), "utf8");
const block = /```tsx\n([\s\S]*?)```/.exec(readme)?.[1] ?? "";
const code = block
  .replace('import "@grafeo-db/ui/style.css";\n', "")
  .replace('from "@grafeo-db/ui"', `from "${toPosix(path.join(root, "src/index.js"))}"`);
// The testing entry's example: type-checked with the main one, and run as a test file of its own under vitest, with
// the package's names pointed at the sources
const testingBlock = [...readme.matchAll(/```tsx\n([\s\S]*?)```/g)].map((m) => m[1]).find((b) => b.includes('"@grafeo-db/ui/testing"')) ?? "";
const testingCode = testingBlock
  .replaceAll('"@grafeo-db/ui/testing"', `"${toPosix(path.join(root, "src/testing/index.js"))}"`)
  .replaceAll('"@grafeo-db/ui"', `"${sourcesUrl}"`);

/** One backend answer: two people who know each other, the nodes and the edge repeated in the row. */
const ANSWER = {
  columns: ["p", "r", "f"],
  rows: [
    [
      { id: 1, labels: ["Person"], properties: { name: "Richard" } },
      { id: 1, type: "KNOWS", from: 1, to: 2, properties: {} },
      { id: 2, labels: ["Person"], properties: { name: "Gilfoyle" } },
    ],
  ],
  nodes: [
    { id: 1, labels: ["Person"], properties: { name: "Richard" } },
    { id: 2, labels: ["Person"], properties: { name: "Gilfoyle" } },
  ],
  edges: [{ id: 1, type: "KNOWS", from: 1, to: 2, properties: {} }],
  elapsed_ms: 3,
};

const ok = () => ({ ok: true, status: 200, json: async () => ANSWER, text: async () => "" }) as unknown as Response;
const status = (code: number) => ({ ok: false, status: code, json: async () => ({}), text: async () => "no" }) as unknown as Response;

let Workbench: ComponentType;

beforeAll(async () => {
  // The example resolves react and the rest through the repo's packages
  symlinkSync(path.join(root, "node_modules"), path.join(dir, "node_modules"), "junction");
  writeFileSync(path.join(dir, ".gitignore"), "*\n");
  writeFileSync(path.join(dir, "Workbench.tsx"), code);
  writeFileSync(path.join(dir, "Testing.tsx"), testingCode);
  writeFileSync(
    path.join(dir, "testing.test.tsx"),
    `${testingBlock}
import { render } from "@testing-library/react";
import { GraphView as ExampleGraphView } from "@grafeo-db/ui";
import { GraphViewStub as ExampleStub } from "@grafeo-db/ui/testing";
import { expect as expectInExample, it as itInExample } from "vitest";

itInExample("the README's testing example puts the stub in the graph view's place", () => {
  render(<ExampleGraphView result={null} highlight="x" />);
  expectInExample(ExampleStub.props?.highlight).toBe("x");
  expectInExample(document.querySelector(".gu-graph-focus")).not.toBeNull();
  expectInExample(window.matchMedia(PHONE_QUERY).matches).toBe(true);
});
`,
  );
  writeFileSync(
    path.join(dir, "vitest.config.mts"),
    `import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: {
    alias: [
      { find: "@grafeo-db/ui/testing", replacement: ${JSON.stringify(toPosix(path.join(root, "src/testing/index.tsx")))} },
      { find: "@grafeo-db/ui", replacement: ${JSON.stringify(toPosix(path.join(root, "src/index.ts")))} },
    ],
  },
  test: { environment: "jsdom", include: ["testing.test.tsx"] },
});
`,
  );
  writeFileSync(
    path.join(dir, "tsconfig.json"),
    JSON.stringify({ extends: toPosix(path.join(root, "tsconfig.json")), include: ["Workbench.tsx", "Testing.tsx"] }),
  );
  // Run it here: the example is compiled, and its imports are served from this module graph (the sources and
  // React), since a file in the temp folder is outside what the test runner can load
  const js = execFileSync(
    process.execPath,
    ["--input-type=module", "-e", 'import { transformWithOxc } from "vite"; let s = ""; for await (const c of process.stdin) s += c; process.stdout.write((await transformWithOxc(s, "Workbench.tsx", { jsx: { runtime: "automatic" } })).code);'],
    { cwd: root, input: code, encoding: "utf8" },
  );
  const modules: Record<string, unknown> = { react: React, "react/jsx-runtime": jsxRuntime, [sourcesUrl]: sources };
  const body = js
    .replace(/import\s*\{([^}]*)\}\s*from\s*"([^"]+)";/g, (_all, names: string, from: string) =>
      `const {${names.replace(/\s+as\s+/g, ": ")}} = require(${JSON.stringify(from)});`)
    .replace("export function Workbench", "function Workbench");
  const require = (name: string) => {
    if (!(name in modules)) throw new Error(`Unexpected import in the README example: ${name}`);
    return modules[name];
  };
  const exported = new Function("require", `${body}
return Workbench;`)(require);
  Workbench = exported;
});
afterAll(() => {
  unlinkSync(path.join(dir, "node_modules"));
  rmSync(dir, { recursive: true, force: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function runWith(response: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(response));
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Run" })).not.toHaveAttribute("aria-disabled"));
}

describe("README example", () => {
  it("has a tsx block that imports the package", () => {
    expect(block).toMatch(/from "@grafeo-db\/ui"/);
  });

  it("has a testing example that imports the testing entry", () => {
    expect(testingBlock).toMatch(/from "@grafeo-db\/ui\/testing"/);
  });

  it("type-checks, the testing example too", () => {
    expect(() => execSync(`npx tsc --noEmit -p "${path.join(dir, "tsconfig.json")}"`, { cwd: root, stdio: "pipe" })).not.toThrow();
  }, 60_000);

  it("runs the testing example as an app's test file would", () => {
    // A clean environment: none of this run's VITEST settings, and no colour in the output it reads
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("VITEST")));
    const run = () => execSync("npx vitest run", { cwd: dir, stdio: "pipe", encoding: "utf8", env: { ...env, FORCE_COLOR: "0", NO_COLOR: "1" }, timeout: 170_000 });
    try {
      expect(run()).toMatch(/1 passed/);
    } catch (error) {
      throw new Error(`The README's testing example failed under vitest:\n${String((error as { stdout?: string }).stdout ?? "")}${String((error as { stderr?: string }).stderr ?? error)}`, { cause: error });
    }
  }, 180_000);

  it("Run shows Running… and stays aria-disabled while the request is pending", async () => {
    render(<Workbench />);
    let respond: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (respond = resolve))));
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    const pending = await screen.findByRole("button", { name: "Running…" });
    expect(pending).toHaveAttribute("aria-disabled", "true");
    respond(ok());
    await waitFor(() => expect(screen.getByRole("button", { name: "Run" })).not.toHaveAttribute("aria-disabled"));
  });

  it("maps the row cells to nodes and relationships, so the table draws them as such", async () => {
    render(<Workbench />);
    await runWith(async () => ok());
    const table = await screen.findByRole("table", { name: "Results" });
    // A node cell is a label chip and the name, not the backend object as JSON
    expect(within(table).getByText("Richard").closest(".gu-cell-node")).not.toBeNull();
    expect(within(table).getByText("KNOWS").closest(".gu-cell-edge")).not.toBeNull();
    expect(table).not.toHaveTextContent('"labels"');
  });

  it("a failed request shows the error and drops the old result", async () => {
    render(<Workbench />);
    await runWith(async () => ok());
    await screen.findByRole("table", { name: "Results" });
    await runWith(async () => {
      throw new Error("Network down");
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Network down");
    expect(screen.queryByRole("table", { name: "Results" })).toBeNull();
    expect(screen.getAllByRole("status").some((s) => s.textContent?.includes(EMPTY_NOTE))).toBe(true);
  });

  it("a refusal drops the old result", async () => {
    render(<Workbench />);
    await runWith(async () => ok());
    // Select a node from the table, so the inspector shows it
    fireEvent.click(await screen.findByRole("button", { name: "Person Richard" }));
    expect(screen.getByRole("heading", { name: "Richard" })).toBeInTheDocument();
    await runWith(async () => status(403));
    expect(screen.getAllByRole("status").some((s) => s.textContent?.includes(FORBIDDEN_NOTE))).toBe(true);
    expect(screen.queryByRole("table", { name: "Results" })).toBeNull();
    // The inspector has no stale node to show either
    expect(screen.queryByRole("heading", { name: "Richard" })).toBeNull();
  });
});
