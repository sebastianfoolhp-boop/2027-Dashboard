// Draws the app icons with the installed Chrome. Run once: node scripts/icons.mjs
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
for (const size of [180, 192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}</style><svg width="${size}" height="${size}" viewBox="0 0 512 512">
    <defs><radialGradient id="sun">
      <stop offset="0" stop-color="#d95326"/><stop offset=".5" stop-color="#dc5527"/><stop offset=".7" stop-color="#e5622a"/>
      <stop offset=".84" stop-color="#ea7f37"/><stop offset=".93" stop-color="#ee9a49"/><stop offset="1" stop-color="#f1b461"/>
    </radialGradient></defs>
    <rect width="512" height="512" fill="#000000"/>
    <circle cx="256" cy="256" r="200" fill="url(#sun)"/></svg>`);
  await page.screenshot({ path: `public/icons/${size}.png` });
}
await browser.close();
