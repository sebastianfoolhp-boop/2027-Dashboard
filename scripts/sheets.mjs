// Puts the screenshots side by side so they can be reviewed quickly.
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";

const groups = {
  "sheet-1": ["iphone-00-signin", "iphone-03-setup-habits", "iphone-04-home-morning", "iphone-06-home-offline", "iphone-07-score-breakdown"],
  "sheet-2": ["iphone-plan", "iphone-tasks", "iphone-goals", "iphone-goals", "iphone-habits"],
  "sheet-3": ["iphone-checkin", "iphone-review", "iphone-calendar", "iphone-workouts", "iphone-sleep"],
  "sheet-4": ["iphone-money", "iphone-business", "iphone-reading", "iphone-travel", "iphone-settings"],
  "sheet-5": ["iphone-learning", "iphone-vision", "iphone-bucket", "iphone-all", "iphone-01-setup-start"],
};
const mac = ["mac-home", "mac-habits", "mac-money", "mac-settings"];
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1750, height: 900 } });
const img = (name, style) => `<div><div style="font:14px sans-serif;color:#fff">${name}</div><img style="${style}" src="data:image/png;base64,${readFileSync(`tests/shots/${name}.png`).toString("base64")}"></div>`;
for (const [sheet, names] of Object.entries(groups)) {
  await page.setContent(`<body style="margin:0;background:#888;display:flex;gap:8px;align-items:flex-start">${names.map((n) => img(n, "width:340px")).join("")}</body>`);
  await page.screenshot({ path: `tests/shots/${sheet}.png`, clip: { x: 0, y: 0, width: 1750, height: Math.min(1900, await page.evaluate(() => document.body.scrollHeight)) }, fullPage: true });
}
await page.setContent(`<body style="margin:0;background:#888;display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:start">${mac.map((n) => img(n, "width:100%")).join("")}</body>`);
await page.screenshot({ path: "tests/shots/sheet-mac.png", fullPage: true });
await browser.close();
writeFileSync("tests/shots/.done", "");
