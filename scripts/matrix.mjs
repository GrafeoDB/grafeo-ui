// The matrix: every explore graph × every layout, in 2D, in 3D and (for typed graphs) in 2.5D, as one contact sheet
// per graph with each cell's numbers in its caption, plus a JSON of all numbers. The scoreboard for how the graph
// is drawn. Needs the demo served (npx vite demo --config vite.config.ts) and a Chrome with WebGL.
//   node scripts/matrix.mjs <base url> <out dir> [--graphs a,b] [--layouts a,b] [--light]
// --light: the sample graph in the light theme only (one sheet).
/* global process, URL, console, window, document, performance, requestAnimationFrame */
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? null : args[i + 1].split(",");
};
const [base, outArg] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--graphs") && !args[i - 1]?.startsWith("--layouts"));
if (!base || !outArg) throw new Error("usage: node scripts/matrix.mjs <base url> <out dir> [--graphs a,b] [--layouts a,b] [--light]");
const out = resolve(outArg);
const light = args.includes("--light");
const onlyGraphs = light ? ["sample"] : flag("--graphs");
const onlyLayouts = flag("--layouts");
const theme = light ? "light" : "dark";
mkdirSync(out, { recursive: true });

// Typed graphs get the 2.5D and 3D + hide rows; on the others 2.5D draws as 2D
const TYPED = (key) => key === "sample" || key.startsWith("communities-") || key.startsWith("folders-");
const SETTLE_MS = 180_000;

// No frame cap, so a frame time is the frame's own work and not the screen's refresh
const browser = await chromium.launch({ headless: false, channel: "chrome", args: ["--disable-gpu-vsync", "--disable-frame-rate-limit"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme });

// The graph and layout lists, and which presets kosmeo lays out in 3D, from the demo itself
const probe = await context.newPage();
await probe.goto(`${base}/?part=explore&theme=${theme}`);
const { graphs, layouts } = await probe.evaluate(async () => {
  const { GRAPHS } = await import("/graphs.ts");
  const { LAYOUTS } = await import("/explore.tsx");
  return {
    graphs: GRAPHS.map((g) => ({ key: g.key, name: g.name })),
    layouts: LAYOUTS.filter((l) => !l.unavailable).map((l) => ({ key: l.key, name: l.name, preset: l.preset })),
  };
});
// Why a 2D layout has no 3D cell (kosmeo refuses its preset in 3D), or null
const kosmeo = await import("kosmeo");
await kosmeo.default({ module_or_path: readFileSync(new URL("../node_modules/kosmeo/asset/kosmeo_bg.wasm", import.meta.url)) });
const threeD = {};
for (const l of layouts) {
  try {
    kosmeo.presetDials(l.preset, 3);
    threeD[l.key] = null;
  } catch (e) {
    threeD[l.key] = String(e?.message ?? e);
  }
}
// A layout's caption in 3D: its 3D name with the 2D one, "cone (tree)"
const name3d = (l) => (kosmeo.layoutName(l.preset, 3) === l.preset ? l.name : `${kosmeo.layoutName(l.preset, 3)} (${l.name})`);
// Why the 3D + hide row is a gap: kosmeo refusing hide in 3D, or else the 3D view drawing no lower layer yet
const hide3d = (() => {
  const options = new kosmeo.Options();
  try {
    options.preset = "classic";
    options.dimensions = 3;
    options.types = ["A", "A", "B", "B"];
    options.hide = "auto";
    new kosmeo.Layout(4, [0, 1, 1, 2, 2, 3], options).free();
    return "the 3D view draws no lower layer yet";
  } catch (e) {
    return String(e?.message ?? e);
  } finally {
    options.free();
  }
})();
await probe.close();

const pick = (list, only) => (only ? list.filter((x) => only.includes(x.key)) : list);

/** Each cell of a graph's sheet: its section, layout and URL, or a gap with its reason. */
function cellsOf(graph) {
  const list = pick(layouts, onlyLayouts);
  const typed = TYPED(graph.key);
  const cells = list.map((l) => ({ section: "2D", layout: l.name, view: "2D", query: `layout=${l.key}&dimension=2d` }));
  if (light) return cells;
  if (typed) for (const l of list) cells.push({ section: "2.5D", layout: l.name, view: "2.5D", query: `layout=${l.key}&dimension=2.5d&hide=auto` });
  else cells.push({ section: "2.5D", layout: "every layout", view: "2.5D", gap: "one type: 2.5D equals 2D" });
  for (const l of list) {
    const gap = threeD[l.key];
    cells.push(gap ? { section: "3D", layout: name3d(l), view: "3D", gap: `no 3D: ${gap}` } : { section: "3D", layout: name3d(l), view: "3D", query: `layout=${l.key}&dimension=3d` });
  }
  if (typed) cells.push({ section: "3D + hide", layout: "every layout", view: "3D", gap: `no 3D hide yet: ${hide3d}` });
  return cells;
}

/** The numbers panel as name → value. */
const panelOf = (page) =>
  page.evaluate(() => {
    const dl = document.querySelector(".demo-explore-numbers");
    const out = {};
    for (const dt of dl?.querySelectorAll("dt") ?? []) out[dt.textContent.trim()] = dt.nextElementSibling?.textContent.trim() ?? "";
    return out;
  });

/** Edge ink: the summed on-screen edge length (1px wide) over the stage area; and the median edge on screen. */
const coverage2d = (page) =>
  page.evaluate(() => {
    const sigma = window.__gu?.sigma;
    if (!sigma) return null;
    const graph = sigma.getGraph();
    const { width, height } = sigma.getDimensions();
    const at = new Map();
    graph.forEachNode((id, a) => at.set(id, sigma.graphToViewport({ x: a.x, y: a.y })));
    const lengths = [];
    graph.forEachEdge((_e, _a, s, t) => {
      const p = at.get(s);
      const q = at.get(t);
      if (p && q && s !== t) lengths.push(Math.hypot(p.x - q.x, p.y - q.y));
    });
    lengths.sort((a, b) => a - b);
    return { coverage: lengths.reduce((s, l) => s + l, 0) / (width * height), medianEdge: lengths[lengths.length >> 1] ?? 0 };
  });

const coverage3d = (page) =>
  page.evaluate(() => {
    const view = window.__gu?.three;
    const result = window.__gu?.result;
    const canvas = document.querySelector(".gu-graph3d-canvas");
    if (!view || !result || !canvas) return null;
    const { position: c, target: t } = view.camera();
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const sub = (a, b) => a.map((x, i) => x - b[i]);
    const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const norm = (a) => a.map((x) => x / (Math.hypot(...a) || 1));
    const f = norm(sub(t, c));
    const r = norm(cross(f, [0, 1, 0]));
    const u = cross(r, f);
    const k = 1 / Math.tan((50 * Math.PI) / 360);
    const screen = new Map();
    for (const [id, p] of view.positions()) {
      const d = sub(p, c);
      const z = dot(d, f);
      if (z > 0) screen.set(id, [((dot(d, r) / z) * k * (h / 2)) + w / 2, h / 2 - (dot(d, u) / z) * k * (h / 2)]);
    }
    const lengths = [];
    for (const e of result.edges) {
      const p = screen.get(e.source);
      const q = screen.get(e.target);
      if (p && q && e.source !== e.target) lengths.push(Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
    lengths.sort((a, b) => a - b);
    return { coverage: lengths.reduce((s, l) => s + l, 0) / (w * h), medianEdge: lengths[lengths.length >> 1] ?? 0 };
  });

/**
 * Each frame's draw while the 3D view eases (a fit, eased, draws every frame): from the frame's start to the GPU done
 * with it, median and 95th percentile, in ms. A drag draws only on the frames a mouse event lands in, which hides it.
 */
async function frameTime(page) {
  const frames = await page.evaluate(
    () =>
      new Promise((done) => {
        const view = window.__gu?.three;
        const canvas = document.querySelector(".gu-graph3d-canvas");
        // The view's own context (getContext hands back the one three.js made): a 1-pixel read waits for the GPU
        const gl = canvas?.getContext("webgl2") ?? canvas?.getContext("webgl");
        if (!view || !gl) return done([]);
        const pixel = new Uint8Array(4);
        const out = [];
        let last = performance.now();
        let fits = 0;
        const start = last;
        const tick = (now) => {
          // This frame's work: the scene's draw (its frame callback runs before this one) and the GPU finishing it
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          out.push(performance.now() - now);
          last = now;
          // A fit every 250 ms keeps the ease going; 8 of them
          if (now - start > fits * 250 && fits < 8) {
            fits++;
            view.fit();
          }
          if (now - start < 2000) requestAnimationFrame(tick);
          else done(out.slice(3).sort((a, b) => a - b));
        };
        requestAnimationFrame(tick);
      }),
  );
  return frames.length ? { median: +frames[frames.length >> 1].toFixed(2), p95: +frames[Math.floor(frames.length * 0.95)].toFixed(2), frames: frames.length } : null;
}

/** The camera has stopped easing: the same over 5 frames. */
const cameraStill = (page) =>
  page.waitForFunction(
    () =>
      new Promise((done) => {
        const view = window.__gu?.three;
        if (!view) return done(false);
        const first = JSON.stringify(view.camera());
        let n = 0;
        const tick = () => (++n < 5 ? requestAnimationFrame(tick) : done(JSON.stringify(view.camera()) === first));
        requestAnimationFrame(tick);
      }),
    null,
    { timeout: 20_000 },
  );

/** The density's choice has settled too: the same over two reads half a second apart (it measures every 400 ms). */
async function inkStill(page) {
  const read = () => page.evaluate(() => JSON.stringify((window.__gu?.three ?? window.__gu)?.drawing?.() ?? null));
  let last = await read();
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(500);
    const now = await read();
    if (now === last) return;
    last = now;
  }
}

async function shoot(graph, cell, index) {
  const file = `${graph.key}-${index}.png`;
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const t0 = Date.now();
  let state = "done";
  try {
    await page.goto(`${base}/?part=explore&theme=${theme}&graph=${graph.key}&${cell.query}`);
    if (cell.view === "3D") {
      await page.waitForSelector('.gu-graph3d[data-layout="done"]', { timeout: SETTLE_MS });
      await cameraStill(page).catch(() => (state = "camera still moving"));
    } else {
      await page.waitForSelector('.demo-explore-numbers[data-state="done"]', { timeout: SETTLE_MS });
      await page.evaluate(() => window.__gu?.settled?.());
    }
    await inkStill(page);
  } catch (e) {
    state = `not done: ${String(e?.message ?? e).split("\n")[0].slice(0, 80)}`;
  }
  const ms = Date.now() - t0;
  const panel = await panelOf(page).catch(() => ({}));
  const ink = await (cell.view === "3D" ? coverage3d(page) : coverage2d(page)).catch(() => null);
  const drawing = await page.evaluate(() => (window.__gu?.three ?? window.__gu)?.drawing?.() ?? null).catch(() => null);
  await page.locator(".demo-explore-stage").screenshot({ path: join(out, file) });
  const frame = cell.view === "3D" && state === "done" ? await frameTime(page).catch(() => null) : null;
  await page.close();
  return { graph: graph.key, ...cell, file, state, ms, panel, ink, frame, drawing, errors };
}

/** A cell's caption: layout and view, then the numbers that say how it reads. */
function captionOf(c) {
  if (c.gap) return [`${c.layout} · ${c.view}`, c.gap];
  const p = c.panel;
  const lines = [`${c.layout} · ${c.view}${c.state === "done" ? "" : ` · ${c.state}`}`];
  const nums = [];
  if (c.ink) nums.push(`ink ${(c.ink.coverage * 100).toFixed(c.ink.coverage < 0.1 ? 1 : 0)}%`, `edge ${c.ink.medianEdge.toFixed(0)}px`);
  if (p["Node hits"]) nums.push(`hits ${p["Node hits"]}`);
  if (p["Crossings"]) nums.push(`cross ${p["Crossings"]}`);
  if (c.frame) nums.push(`frame ${c.frame.median}/${c.frame.p95} ms`);
  lines.push(nums.join(" · ") || `${(c.ms / 1000).toFixed(1)} s`);
  const notes = [];
  if (p["Lower layer"]) notes.push(`hid ${p["Lower layer"]}`);
  if (p["Drawn as"]) notes.push(`drawn as ${p["Drawn as"]}`);
  if (p["Fell back"]) notes.push(`fell back: ${p["Fell back"]}`);
  if (c.drawing) {
    const d = c.drawing;
    notes.push(`alpha ${d.edgeAlpha} · nodes ×${d.nodeScale} · tint ${d.edgeTint ? "on" : "off"}${d.depthCue === undefined ? "" : ` · fog ${d.depthCue ? "on" : "off"}`}${d.edgesOnMove === "hidden" ? " · hide on move" : ""}`);
  }
  if (c.errors.length) notes.push(`${c.errors.length} errors`);
  if (notes.length) lines.push(notes.join(" · "));
  return lines;
}

const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);

async function sheet(graph, cells) {
  const sections = [...new Set(cells.map((c) => c.section))];
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { margin: 0; padding: 16px; background: ${light ? "#f4f5f8" : "#0d111b"}; color: ${light ? "#1c2130" : "#c9d3ea"}; font: 12px/1.35 "JetBrains Mono", monospace; }
    h1 { font-size: 16px; margin: 0 0 12px; } h2 { font-size: 13px; margin: 16px 0 8px; }
    .grid { display: grid; grid-template-columns: repeat(4, 480px); gap: 10px; }
    figure { margin: 0; } img, .gap { width: 480px; height: 328px; object-fit: contain; display: block; border: 1px solid ${light ? "#d5d9e3" : "#232a3b"}; }
    .gap { display: grid; place-items: center; text-align: center; padding: 12px; box-sizing: border-box; opacity: 0.6; }
    figcaption { padding: 4px 2px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } figcaption b { font-weight: 600; }
  </style></head><body><h1>${esc(graph.name)} · ${theme}</h1>${sections
    .map(
      (s) =>
        `<h2>${s}</h2><div class="grid">${cells
          .filter((c) => c.section === s)
          .map((c) => {
            const [head, ...rest] = captionOf(c);
            return `<figure>${c.gap ? `<div class="gap">${esc(c.gap)}</div>` : `<img src="${c.file}">`}<figcaption><b>${esc(head)}</b>${rest.map((l) => `<br>${esc(l)}`).join("")}</figcaption></figure>`;
          })
          .join("")}</div>`,
    )
    .join("")}</body></html>`;
  const htmlFile = join(out, `${graph.key}-${theme}.html`);
  writeFileSync(htmlFile, html);
  const page = await context.newPage();
  await page.setViewportSize({ width: 4 * 490 + 32, height: 900 });
  await page.goto(pathToFileURL(htmlFile).href);
  await page.screenshot({ path: join(out, `${graph.key}-${theme}.png`), fullPage: true });
  await page.close();
}

const all = [];
const jsonFile = join(out, `matrix-${theme}.json`);
const previous = (() => {
  try {
    return JSON.parse(readFileSync(jsonFile, "utf8"));
  } catch {
    return [];
  }
})();
for (const graph of pick(graphs, onlyGraphs)) {
  const cells = cellsOf(graph);
  const done = [];
  for (const [i, cell] of cells.entries()) {
    const c = cell.gap ? { graph: graph.key, ...cell } : await shoot(graph, cell, i);
    done.push(c);
    console.log(JSON.stringify({ graph: graph.key, layout: c.layout, view: c.view, state: c.state ?? "gap", ms: c.ms, ink: c.ink?.coverage?.toFixed(3), frame: c.frame?.median }));
  }
  await sheet(graph, done);
  all.push(...done);
  // Kept as it goes, merged over an earlier run's other graphs
  writeFileSync(jsonFile, JSON.stringify([...previous.filter((c) => !all.some((a) => a.graph === c.graph)), ...all], null, 1));
}
await browser.close();
