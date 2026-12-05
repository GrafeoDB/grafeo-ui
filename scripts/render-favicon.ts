// Renders src/brand/favicon-32.png from src/brand/favicon.svg: the mark's dark scheme (the light G) on the dark
// background colour, a square with the 3px container radius, so it reads on light and dark browser tabs alike.
// Run it after favicon.svg changes: node scripts/render-favicon.ts
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const brand = path.resolve(import.meta.dirname, "../src/brand");
const SQUARE = "#0d111b";
const RADIUS = 3;
const SIZE = 32;

const svg = readFileSync(path.join(brand, "favicon.svg"), "utf8").replace(/width="\d+" height="\d+"/, `width="${SIZE}" height="${SIZE}"`);
// The same browser as the e2e (playwright.config.ts)
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1, colorScheme: "dark" });
await page.setContent(
  `<body style="margin:0;background:transparent"><div style="width:${SIZE}px;height:${SIZE}px;background:${SQUARE};border-radius:${RADIUS}px">${svg}</div></body>`,
);
await page.screenshot({ path: path.join(brand, `favicon-${SIZE}.png`), omitBackground: true, clip: { x: 0, y: 0, width: SIZE, height: SIZE } });
await browser.close();
