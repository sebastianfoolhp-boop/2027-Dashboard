// Draws the app icons with the installed Chrome. Run once: node scripts/icons.mjs
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
for (const size of [180, 192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}</style><svg width="${size}" height="${size}" viewBox="0 0 512 512">
    <rect width="512" height="512" fill="#14122b"/>
    <circle cx="256" cy="256" r="172" fill="none" stroke="#f5f5fa" stroke-opacity=".15" stroke-width="26"/>
    <path d="M256 84a172 172 0 1 1-163 118" fill="none" stroke="#409cff" stroke-width="26" stroke-linecap="round"/>
    <text x="256" y="300" text-anchor="middle" font-family="-apple-system, sans-serif" font-weight="800" font-size="128" fill="#f5f5fa">27</text></svg>`);
  await page.screenshot({ path: `public/icons/${size}.png` });
}
await browser.close();
