import { expect, test, type Page } from "@playwright/test";

// Local performance check (npm run e2e:perf): 5,000 nodes and 20,000 edges with the worker layout, once plain and
// once with a highlight, hidden categories and hover (each of which repaints every node and edge).
// Budgets: the longest main-thread task while the layout runs is under 50 ms; the longest of the whole run (building
// the graph and starting the renderer before the layout) is bounded; the 95th percentile frame time of a 2 s pan, of
// a 2 s zoom and (with hover) of a 2 s pointer sweep is at most 20 ms; a theme switch, and a single hover enter or
// leave, repaints in one bounded task. Two consecutive layouts of 1,000 nodes and 25,000 edges (an app running the same
// query twice) keep every main-thread task under 200 ms, from the click that starts the second run to its first frame
// and from the first frame of each run on. On software GL (the "software-gl" project), two re-runs from a click: of
// 1,000 nodes and 4,000 edges keep every task to their first frame under 200 ms, and of 1,000 nodes and 25,000 edges
// add no task to their first frame longer than one of their later frames. A hover moving across 9,001 nodes writes
// only the two neighbourhoods. The sizes are on the ladder kosmeo tests on (its docs/test-graphs.md);
// ladder.spec.ts reports how each layout does across all of it.

// Measured on the reference desktop, 2026-11-15, over a dozen runs: building the graph and starting the renderer took
// one task of 1,055 to 1,595 ms, and a theme repaint one of 156 to 299 ms. The budgets leave room for a slower run
// and catch a regression of that order.
const LOAD_BUDGET_MS = 2000;
const REPAINT_BUDGET_MS = 400;
const FRAME_BUDGET_MS = 20;
const RELAYOUT_TASK_BUDGET_MS = 200;
/** Pointer sweeps of 2 s, at most, until one hovers a node. */
const SWEEPS = 3;

declare global {
  interface Window {
    __perf: {
      longTasks: { start: number; duration: number }[];
      running?: number;
      done?: number;
      frames: number[];
      hovers: number;
      /** Each layout run: its first frame after the layout started, and when it was done. */
      runs?: { firstFrame?: number; done?: number }[];
      /** The last Run click, and the first frame drawn of its new graph. */
      clickAt?: number;
      drawnAt?: number;
    };
  }
}

const p95 = (frames: number[]) => {
  const sorted = [...frames].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] * 10) / 10;
};

/** Runs `act` while requestAnimationFrame records the frame times; returns them, the first one left out. */
async function framesDuring(page: Page, act: () => Promise<void>): Promise<number[]> {
  await page.evaluate(() => {
    let last = performance.now();
    const tick = (now: number) => {
      window.__perf.frames.push(now - last);
      last = now;
      if (window.__perf.frames.length < 1000) requestAnimationFrame(tick);
    };
    window.__perf.frames = [];
    requestAnimationFrame(tick);
  });
  await act();
  return page.evaluate(() => window.__perf.frames.slice(1));
}

/** Calls `step` every 16 ms for 2 s with a running count. */
async function forTwoSeconds(page: Page, step: (i: number) => Promise<void>) {
  const start = Date.now();
  let i = 0;
  while (Date.now() - start < 2000) {
    await step(i++);
    await page.waitForTimeout(16);
  }
}

const twoFrames = (page: Page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

const longestSince = (page: Page, since: number) =>
  page.evaluate(
    (t) => Math.round(Math.max(0, ...window.__perf.longTasks.filter((l) => l.start >= t).map((l) => l.duration))),
    since,
  );

/**
 * Points on the stage in page coordinates: the one farthest from any node (where a drag pans instead of moving a
 * node) and the centre of a drawn node near the middle (a hidden node is never hovered).
 */
const stagePoints = (page: Page) =>
  page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu;
    const rect = document.querySelector(".gu-graph")!.getBoundingClientRect();
    const place = (n: string) => sigma.graphToViewport({ x: graph.getNodeAttribute(n, "x"), y: graph.getNodeAttribute(n, "y") });
    const at: { x: number; y: number }[] = graph.nodes().map(place);
    const drawn: { x: number; y: number }[] = graph.filterNodes((n: string) => !sigma.getNodeState(n).isHidden).map(place);
    let empty = { x: 0, y: 0, d: -1 };
    for (let gx = 0.3; gx <= 0.7; gx += 0.02) {
      for (let gy = 0.3; gy <= 0.7; gy += 0.02) {
        const x = rect.width * gx;
        const y = rect.height * gy;
        const d = Math.min(...at.map((p) => Math.hypot(p.x - x, p.y - y)));
        if (d > empty.d) empty = { x, y, d };
      }
    }
    const mid = { x: rect.width / 2, y: rect.height / 2 };
    const node = drawn.reduce((a, b) => (Math.hypot(a.x - mid.x, a.y - mid.y) <= Math.hypot(b.x - mid.x, b.y - mid.y) ? a : b));
    return {
      empty: { x: rect.left + empty.x, y: rect.top + empty.y },
      node: { x: rect.left + node.x, y: rect.top + node.y },
    };
  });

async function measure(page: Page, url: string, withHover: boolean) {
  await page.addInitScript(() => {
    window.__perf = { longTasks: [], frames: [], hovers: 0 };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__perf.longTasks.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: "longtask", buffered: true });
    new MutationObserver(() => {
      const state = document.querySelector(".gu-graph")?.getAttribute("data-layout");
      if (state === "running" && window.__perf.running === undefined) window.__perf.running = performance.now();
      if (state === "done" && window.__perf.done === undefined) window.__perf.done = performance.now();
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-layout"] });
  });

  await page.goto(url);
  await page.waitForFunction(() => window.__perf.done !== undefined, null, { timeout: 60_000 });
  const layout = await page.evaluate(() => {
    const { running = 0, done = 0, longTasks } = window.__perf;
    const during = longTasks.filter((t) => t.start + t.duration >= running && t.start <= done);
    return {
      ms: done - running,
      allLongTasks: longTasks.length,
      longestOverall: Math.max(0, ...longTasks.map((t) => t.duration)),
      longTasks: during.length,
      longest: Math.max(0, ...during.map((t) => t.duration)),
    };
  });
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { sigma } = (window as any).__gu;
    sigma.on("enterNode", () => window.__perf.hovers++);
    sigma.on("leaveNode", () => window.__perf.hovers++);
  });
  const points = await stagePoints(page);
  // What the highlight and the hidden categories really did to the drawn graph
  const states = await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu;
    const count = (key: string) => graph.filterNodes((n: string) => sigma.getNodeState(n)[key]).length;
    return { dimmed: count("isDimmed"), hidden: count("isHidden") };
  });

  // A single hover enter and leave, each the longest task it causes
  let hoverEnterMs = 0;
  let hoverLeaveMs = 0;
  if (withHover) {
    await page.mouse.move(points.empty.x, points.empty.y);
    await twoFrames(page);
    let since = await page.evaluate(() => performance.now());
    await page.mouse.move(points.node.x, points.node.y);
    await page.waitForFunction(() => window.__perf.hovers === 1);
    await twoFrames(page);
    hoverEnterMs = await longestSince(page, since);
    since = await page.evaluate(() => performance.now());
    await page.mouse.move(points.empty.x, points.empty.y);
    await page.waitForFunction(() => window.__perf.hovers === 2);
    await twoFrames(page);
    hoverLeaveMs = await longestSince(page, since);
  }

  // A scripted pan: 2 s of drag across the stage from its emptiest point, so the drag pans instead of moving a node
  const { x: cx, y: cy } = points.empty;
  await page.mouse.move(cx, cy);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const camera = () => page.evaluate(() => (window as any).__gu.sigma.getCamera().getState());
  const before = await camera();
  const pan = await framesDuring(page, async () => {
    await page.mouse.down();
    await forTwoSeconds(page, async (i) => page.mouse.move(cx + Math.cos(i / 30) * 200, cy + Math.sin(i / 30) * 120));
    await page.mouse.up();
  });
  const after = await camera();

  // A scripted zoom: 2 s of wheel steps in and out, the pointer resting on a node (hovered, with hover on)
  const zoomAt = withHover ? await stagePoints(page).then((p) => p.node) : { x: cx, y: cy };
  await page.mouse.move(zoomAt.x, zoomAt.y);
  const zoomed = await camera();
  const hoversBeforeZoom = await page.evaluate(() => window.__perf.hovers);
  let midZoom = zoomed;
  const zoom = await framesDuring(page, () =>
    forTwoSeconds(page, async (i) => {
      await page.mouse.wheel(0, i % 40 < 20 ? -60 : 60);
      if (i === 15) midZoom = await camera();
    }),
  );
  // Nodes sliding under the resting pointer are entered and left as the camera zooms
  const zoomHovers = (await page.evaluate(() => window.__perf.hovers)) - hoversBeforeZoom;

  // A pointer sweep without a button: every node the pointer crosses is entered and left, each a full repaint
  const sweep: number[] = [];
  let hoversInSweep = 0;
  let sweeps = 0;
  if (withHover) {
    const start = await stagePoints(page);
    const hoversBefore = await page.evaluate(() => window.__perf.hovers);
    while (sweeps < SWEEPS && hoversInSweep === 0) {
      sweeps++;
      sweep.push(
        ...(await framesDuring(page, () =>
          forTwoSeconds(page, (i) => page.mouse.move(start.node.x + Math.cos(i / 15) * 150, start.node.y + Math.sin(i / 15) * 90)),
        )),
      );
      hoversInSweep = (await page.evaluate(() => window.__perf.hovers)) - hoversBefore;
    }
  }

  // A theme switch repaints the same 5,000 nodes and 20,000 edges in place: the longest task it causes
  await page.mouse.move(cx, cy);
  const switched = await page.evaluate(() => performance.now());
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light");
  await twoFrames(page);
  const repaintMs = await longestSince(page, switched);

  const numbers = {
    layoutMs: Math.round(layout.ms),
    longTasksDuringLayout: layout.longTasks,
    longestTaskMs: Math.round(layout.longest),
    longTasksWholeRun: layout.allLongTasks,
    longestTaskWholeRunMs: Math.round(layout.longestOverall),
    panFrames: pan.length,
    panP95FrameMs: p95(pan),
    zoomFrames: zoom.length,
    zoomHovers,
    zoomP95FrameMs: p95(zoom),
    themeRepaintLongestMs: repaintMs,
    dimmedNodes: states.dimmed,
    hiddenNodes: states.hidden,
    ...(withHover
      ? { hoverEnterLongestMs: hoverEnterMs, hoverLeaveLongestMs: hoverLeaveMs, sweeps, sweepFrames: sweep.length, sweepHovers: hoversInSweep, sweepP95FrameMs: p95(sweep) }
      : {}),
  };
  return { numbers, panned: after.x !== before.x || after.y !== before.y, zoomedRatio: midZoom.ratio !== zoomed.ratio };
}

function report(info: { annotations: { type: string; description?: string }[] }, numbers: object) {
  console.log("perf", JSON.stringify(numbers));
  info.annotations.push({ type: "perf", description: JSON.stringify(numbers) });
}

function expectBudgets(numbers: Awaited<ReturnType<typeof measure>>["numbers"]) {
  expect(numbers.longestTaskMs).toBeLessThan(50);
  expect(numbers.panP95FrameMs).toBeLessThanOrEqual(FRAME_BUDGET_MS);
  expect(numbers.zoomP95FrameMs).toBeLessThanOrEqual(FRAME_BUDGET_MS);
  expect(numbers.longestTaskWholeRunMs).toBeLessThan(LOAD_BUDGET_MS);
  expect(numbers.themeRepaintLongestMs).toBeLessThan(REPAINT_BUDGET_MS);
}

test("a 5,000 node graph lays out, pans and zooms smoothly", async ({ page }, info) => {
  const { numbers, panned, zoomedRatio } = await measure(page, "/?part=graph&theme=dark&nodes=5000&edges=20000", false);
  report(info, numbers);
  // The drag really panned the camera, and the wheel really zoomed it
  expect(panned).toBe(true);
  expect(zoomedRatio).toBe(true);
  expectBudgets(numbers);
});

test("a 5,000 node graph with a highlight, hidden categories and hover pans and zooms smoothly", async ({ page }, info) => {
  // Company is highlighted (the rest dims) and Tag hidden; interact also wires the context menu, so edge events are on
  const { numbers, panned, zoomedRatio } = await measure(
    page,
    "/?part=graph&theme=dark&nodes=5000&edges=20000&interact=1&highlight=Company&hide=Tag",
    true,
  );
  report(info, numbers);
  // The run measured a graph with the highlight and the filter on, not a plain one
  expect(numbers.dimmedNodes).toBeGreaterThan(0);
  expect(numbers.hiddenNodes).toBeGreaterThan(0);
  expect(panned).toBe(true);
  expect(zoomedRatio).toBe(true);
  // The sweep hovered: at least one node entered or left over up to SWEEPS sweeps (a busy machine draws few frames, and
  // Sigma picks a hovered node once a frame, so one sweep alone can miss every node)
  expect(numbers.sweepHovers).toBeGreaterThan(0);
  expectBudgets(numbers);
  expect(numbers.hoverEnterLongestMs).toBeLessThan(REPAINT_BUDGET_MS);
  expect(numbers.hoverLeaveLongestMs).toBeLessThan(REPAINT_BUDGET_MS);
  expect(numbers.sweepP95FrameMs).toBeLessThanOrEqual(FRAME_BUDGET_MS);
});

test("a 9,001 node graph: a hover moving from one node to the next writes only the two neighbourhoods", async ({ page }, info) => {
  await page.addInitScript(() => {
    window.__perf = { longTasks: [], frames: [], hovers: 0 };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__perf.longTasks.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: "longtask", buffered: true });
  });
  await page.goto("/?part=graph&theme=dark&nodes=9001&edges=36004");
  await page.waitForFunction(() => document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done", null, { timeout: 120_000 });
  // Which nodes the pointer entered, as Sigma reports them
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { sigma } = (window as any).__gu;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__entered = [] as string[];
    sigma.on("enterNode", ({ node }: { node: string }) => {
      window.__perf.hovers++;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__entered.push(node);
    });
  });
  // The node nearest the middle, one 40 to 80 px from it, and a corner of the stage
  const { empty, first, second } = await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu;
    const rect = document.querySelector(".gu-graph")!.getBoundingClientRect();
    const mid = { x: rect.width / 2, y: rect.height / 2 };
    const points = (graph.mapNodes((id: string) => sigma.graphToViewport({ x: graph.getNodeAttribute(id, "x"), y: graph.getNodeAttribute(id, "y") })) as { x: number; y: number }[])
      .sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y));
    const a = points[0];
    const b = points.find((p) => Math.hypot(p.x - a.x, p.y - a.y) > 40 && Math.hypot(p.x - a.x, p.y - a.y) < 80) ?? points[50];
    return { empty: { x: rect.left + 4, y: rect.top + 4 }, first: { x: rect.left + a.x, y: rect.top + a.y }, second: { x: rect.left + b.x, y: rect.top + b.y } };
  });
  await page.mouse.move(empty.x, empty.y);
  await twoFrames(page);
  // Entering the first node from the stage dims all 20,000 nodes and 40,000 edges: a full repaint
  let since = await page.evaluate(() => performance.now());
  await page.mouse.move(first.x, first.y);
  await page.waitForFunction(() => window.__perf.hovers === 1);
  await twoFrames(page);
  const enterMs = await longestSince(page, since);
  // Count the state writes of the move itself
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { sigma } = (window as any).__gu;
    const count = { nodes: 0, edges: 0 };
    const setNode = sigma.setNodeState.bind(sigma);
    const setEdge = sigma.setEdgeState.bind(sigma);
    // Sigma's own hover writes (isHovered, one per node entered or left) are not the view's
    const ours = (state: Record<string, unknown>) => Object.keys(state).some((k) => k !== "isHovered");
    sigma.setNodeState = (node: string, state: Record<string, unknown>) => (ours(state) && count.nodes++, setNode(node, state));
    sigma.setEdgeState = (edge: string, state: Record<string, unknown>) => (ours(state) && count.edges++, setEdge(edge, state));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__writes = count;
  });
  // From there straight onto the next node, in one pointer move
  since = await page.evaluate(() => performance.now());
  await page.mouse.move(second.x, second.y);
  await page.waitForFunction(() => window.__perf.hovers === 2);
  await twoFrames(page);
  const moveMs = await longestSince(page, since);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [entered1, entered2] = await page.evaluate(() => (window as any).__entered as string[]);
  expect(entered2).not.toBe(entered1);
  const check = await page.evaluate(
    ([a, b]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { graph, sigma } = (window as any).__gu;
      const hood = (id: string) => new Set<string>([id, ...graph.neighbors(id)]);
      const [ha, hb] = [hood(a), hood(b)];
      const edges = new Set<string>([...graph.edges(a), ...graph.edges(b)]);
      // The full rule after the move: lit inside b's neighbourhood, dimmed outside it, nodes and edges alike
      const wrong = graph.filterNodes((n: string) => sigma.getNodeState(n).isDimmed === hb.has(n)).length;
      const own = new Set<string>(graph.edges(b));
      const wrongEdges = graph.filterEdges((e: string) => {
        const state = sigma.getEdgeState(e);
        return state.isDimmed === own.has(e) || !!state.isLit !== own.has(e);
      }).length;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const writes = (window as any).__writes as { nodes: number; edges: number };
      return { writes, bound: { nodes: new Set([...ha, ...hb]).size, edges: edges.size }, order: graph.order, wrong, wrongEdges };
    },
    [entered1, entered2],
  );
  report(info, { hoverEnterLongestMs: enterMs, hoverMoveLongestMs: moveMs, ...check });
  // At most the two neighbourhoods written, far from the 9,001 nodes a full repaint writes, and every state right
  expect(check.writes.nodes).toBeGreaterThan(0);
  expect(check.writes.nodes).toBeLessThanOrEqual(check.bound.nodes);
  expect(check.writes.edges).toBeLessThanOrEqual(check.bound.edges);
  expect(check.bound.nodes).toBeLessThan(check.order / 100);
  expect(check.wrong).toBe(0);
  expect(check.writes.edges).toBeGreaterThan(0);
  expect(check.wrongEdges).toBe(0);
});

/** An init script: every long task, and each layout run's first frame and end, read from the view's data-layout. */
function observeRuns() {
  window.__perf = { longTasks: [], frames: [], hovers: 0, runs: [] };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.__perf.longTasks.push({ start: e.startTime, duration: e.duration });
  }).observe({ type: "longtask", buffered: true });
  let state: string | null | undefined = null;
  new MutationObserver(() => {
    const now = document.querySelector(".gu-graph")?.getAttribute("data-layout");
    if (now === state) return;
    state = now;
    const runs = window.__perf.runs!;
    if (now === "running") {
      const run: { firstFrame?: number; done?: number } = {};
      runs.push(run);
      requestAnimationFrame(() => (run.firstFrame = performance.now()));
    }
    if (now === "done" && runs.length > 0) runs[runs.length - 1].done = performance.now();
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-layout"] });
}

const doneRuns = (page: Page, n: number) =>
  page.waitForFunction((count) => (window.__perf.runs ?? []).filter((r) => r.done !== undefined).length >= count, n, { timeout: 60_000 });

/**
 * Clicks a button that calls the demo's `rerun` or `run`, as an app's Run button does (React then runs the view's
 * effects in the click's own task), and returns every long task from that click to the first frame drawn of the new
 * graph.
 */
async function clickToFirstFrame(page: Page, action: "rerun" | "run") {
  await page.evaluate((action) => {
    const button = document.createElement("button");
    // The demo replaces window.__gu as a graph is shown
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gu = () => (window as any).__gu;
    const before = gu().graph;
    window.__perf.drawnAt = undefined;
    // The new graph's first frame: its renderer reports the frame it drew
    const drawn = () => {
      const { sigma, graph } = gu();
      if (sigma && graph && graph !== before) sigma.once("afterRender", () => (window.__perf.drawnAt = performance.now()));
      else requestAnimationFrame(drawn);
    };
    button.addEventListener("click", () => {
      window.__perf.clickAt = performance.now();
      gu()[action]();
      requestAnimationFrame(drawn);
    });
    document.body.append(button);
    button.click();
    button.remove();
  }, action);
  await page.waitForFunction(() => window.__perf.drawnAt !== undefined, null, { timeout: 60_000 });
  return page.evaluate(() => {
    const { longTasks, clickAt = 0, drawnAt = 0 } = window.__perf;
    // Every task from the click (the task it runs in) to the one that draws the first frame
    const fromClick = longTasks.filter((t) => t.start + t.duration >= clickAt && t.start <= drawnAt).map((t) => Math.round(t.duration));
    return { clickToDrawnMs: Math.round(drawnAt - clickAt), longTasksClickToDrawn: fromClick, longestClickToDrawnMs: Math.max(0, ...fromClick) };
  });
}

test("two consecutive layouts of a 1,000 node, 25,000 edge graph keep every task under 200 ms", async ({ page }, info) => {
  await page.addInitScript(observeRuns);
  // After a run: the camera fit and the label placement that follow "done"
  const settle = () => page.waitForTimeout(1500);

  await page.goto("/?part=graph&theme=dark&nodes=1000&edges=25000");
  await doneRuns(page, 1);
  await settle();
  // The second run starts from a click, as an app's Run button does: React then runs the view's effects in the click's
  // own task, which is where building the graph and starting the renderer added up to one long task
  const fromClick = await clickToFirstFrame(page, "rerun");
  await doneRuns(page, 2);
  await settle();

  const numbers = await page.evaluate(() => {
    const { runs = [], longTasks } = window.__perf;
    const longestFrom = (from: number, to: number) =>
      Math.round(Math.max(0, ...longTasks.filter((t) => t.start >= from && t.start < to).map((t) => t.duration)));
    const ends = [...runs.slice(1).map((r) => r.firstFrame ?? Infinity), Infinity];
    return {
      runs: runs.length,
      layoutMs: runs.map((r) => Math.round((r.done ?? 0) - (r.firstFrame ?? 0))),
      // From each run's first frame to the next run's first frame (the rebuild for the next run counts for this one)
      longestTaskPerRunMs: runs.map((r, i) => longestFrom(r.firstFrame ?? 0, ends[i])),
      longTasksAfterFirstFrame: longTasks.filter((t) => t.start >= (runs[0]?.firstFrame ?? 0)).map((t) => Math.round(t.duration)),
    };
  });
  report(info, { ...numbers, ...fromClick });
  expect(numbers.runs).toBe(2);
  for (const longest of numbers.longestTaskPerRunMs) expect(longest).toBeLessThan(RELAYOUT_TASK_BUDGET_MS);
  expect(fromClick.longestClickToDrawnMs).toBeLessThan(RELAYOUT_TASK_BUDGET_MS);
});

// The browser the playground's IDE tests run in (playwright.perf.config.ts, project "software-gl"): WebGL on
// SwiftShader, where a new WebGL context compiles every shader program at its first draw. Each graph is re-run twice
// from a click: a fresh result in place, then one after the running note, as an app's Run shows it. The bars cover
// the tasks from each click to the first frame drawn after it; the page's first load, which starts the view's one
// WebGL context and compiles its programs, is not under them.
async function softwareRuns(page: Page, query: string) {
  await page.addInitScript(observeRuns);
  await page.goto(`/?part=graph&theme=dark&${query}`);
  await doneRuns(page, 1);
  await page.waitForTimeout(1500);
  const clicks = [];
  for (const [i, action] of (["rerun", "run"] as const).entries()) {
    const click = await clickToFirstFrame(page, action);
    await doneRuns(page, i + 2);
    // The frames of the layout after the first one: on software GL each draw of every edge is a task of its own
    const frames = await page.evaluate((run) => {
      const { longTasks, drawnAt = 0, runs = [] } = window.__perf;
      const done = runs[run].done ?? Infinity;
      return longTasks.filter((t) => t.start > drawnAt && t.start < done).map((t) => Math.round(t.duration)).sort((a, b) => a - b);
    }, i + 1);
    clicks.push({ action, ...click, laterFrameTasks: frames.length, medianLaterFrameTaskMs: frames[Math.floor(frames.length / 2)] ?? 0 });
    await page.waitForTimeout(1500);
  }
  const webgl = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2")!;
    return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")!.UNMASKED_RENDERER_WEBGL) as string;
  });
  expect(webgl).toContain("SwiftShader");
  return { webgl, clicks };
}

test("software GL: two re-runs of a 1,000 node, 4,000 edge graph from a click keep every task under 200 ms to their first frame", async ({ page }, info) => {
  const { webgl, clicks } = await softwareRuns(page, "nodes=1000&edges=4000");
  report(info, { webgl, clicks });
  for (const click of clicks) expect(click.longestClickToDrawnMs, click.action).toBeLessThan(RELAYOUT_TASK_BUDGET_MS);
});

// SwiftShader draws about 17 ms per 1,000 edges: on 25,000 edges every frame of the layout is a task of 400 ms or more,
// the first one included. The bar here: no task from the click to the first frame is longer than the later frames'
// own (the median, with 30% room), so the first frame compiles nothing
test("software GL: two re-runs of a 1,000 node, 25,000 edge graph from a click add no task longer than one of its frames", async ({ page }, info) => {
  const { webgl, clicks } = await softwareRuns(page, "nodes=1000&edges=25000");
  report(info, { webgl, clicks });
  for (const click of clicks) {
    expect(click.laterFrameTasks, click.action).toBeGreaterThan(0);
    expect(click.longestClickToDrawnMs, click.action).toBeLessThanOrEqual(click.medianLaterFrameTaskMs * 1.3);
  }
});