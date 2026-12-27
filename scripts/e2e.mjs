// Full run-through in the installed Chrome against the local database stand-in.
// Needs: npm run mock, then a build made with the mock address, then npm start -- -p 3027
import { chromium, devices } from "playwright-core";
import { mkdirSync, readFileSync, existsSync } from "node:fs";

const APP = "http://localhost:3027";
const SHOTS = "tests/shots";
mkdirSync(SHOTS, { recursive: true });
const seed = existsSync("private/my-2027.json") ? "private/my-2027.json" : null;
const problems = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) problems.push(what); };

const browser = await chromium.launch({ channel: "chrome" });
const iphone = { reducedMotion: "reduce", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices["iPhone 14"].userAgent, timezoneId: "America/Chicago" };
const phoneCtx = await browser.newContext(iphone);
const phone = await phoneCtx.newPage();
const watch = (p, name) => {
  p.on("pageerror", (e) => problems.push(`${name} crashed: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) problems.push(`${name} console: ${m.text().slice(0, 200)}`); });
};
watch(phone, "iPhone");
const clockAt = (p, iso) => p.clock.install({ time: new Date(iso) });
await clockAt(phone, "2027-01-04T08:00:00-06:00");

const shot = async (p, name) => {
  await p.waitForTimeout(450);
  await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(wide <= 0, `${name}: nothing spills sideways${wide > 0 ? ` (${wide}px)` : ""}`);
};
const goTo = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, `#/${hash}`); await p.waitForTimeout(350); };

await phone.goto(APP);
await shot(phone, "iphone-00-signin");
await phone.getByRole("button", { name: /Create an account/ }).click();
await phone.getByLabel("Email").fill("owner@test.dev");
await phone.getByLabel("Password").fill("test-password-2027");
await phone.getByRole("button", { name: "Create account" }).click();
await phone.getByText("Step 1 of 3").waitFor();
if (seed) {
  await phone.getByLabel("Import a 2027 file").setInputFiles(seed);
  await phone.getByText(/items imported/).waitFor();
}
await shot(phone, "iphone-01-setup-start");
await phone.getByRole("button", { name: "Next" }).click();
await shot(phone, "iphone-02-setup-goals");
await phone.getByRole("button", { name: "Next" }).click();
for (const [i, value] of ["daily", "daily", "weekly"].entries()) await phone.getByLabel("How often").nth(i).selectOption(value);
await phone.getByLabel("Times a week").fill("3");
await shot(phone, "iphone-03-setup-habits");
await phone.getByRole("button", { name: "Finish" }).click();
await phone.getByText("Good morning").waitFor();

// morning: plan three, try a fourth
for (const t of ["Outline case framework", "Email the team", "Book flights"]) {
  await phone.getByLabel("New priority").fill(t);
  await phone.getByLabel("New priority").press("Enter");
}
check(await phone.getByLabel("New priority").count() === 0, "no fourth priority slot");
await shot(phone, "iphone-04-home-morning");

// add photos
await phone.waitForTimeout(6000);
await phone.screenshot({ path: `${SHOTS}/preview-empty.png` });
await goTo(phone, "vision");
const photos = [];
for (const [i, [from, to]] of [["#06184a", "#0a6ae0"], ["#04304f", "#1fb6f5"], ["#0a2a6e", "#3d6bff"], ["#07142e", "#0aa8ec"], ["#3a1608", "#f2702e"]].entries()) {
  const data = await phone.evaluate(([a, z]) => { const k = document.createElement("canvas"); k.width = 900; k.height = 700; const x = k.getContext("2d"); const g = x.createLinearGradient(0, 0, 900, 700); g.addColorStop(0, a); g.addColorStop(1, z); x.fillStyle = g; x.fillRect(0, 0, 900, 700); return k.toDataURL("image/png").split(",")[1]; }, [from, to]);
  photos.push({ name: `test-${i}.png`, mimeType: "image/png", buffer: Buffer.from(data, "base64") });
}
await phone.getByLabel("Add photos").setInputFiles(photos);
await phone.locator("figure").nth(4).waitFor();

// wait until the app says everything has reached the server
const synced = async (p) => {
  await goTo(p, "settings");
  await p.getByRole("button", { name: "Sync now" }).last().click();
  await p.getByText(/^Synced [^.]*$/).waitFor({ timeout: 20000 });
};
await synced(phone);
await phone.evaluate(() => navigator.serviceWorker.ready);
await phone.reload();
await phone.getByRole("heading", { name: "Settings" }).waitFor();

/* ---------- a whole day with no connection ---------- */
await phoneCtx.setOffline(true);
await goTo(phone, "home");
await phone.reload();
await phone.getByText(/Good (morning|afternoon|evening)/).waitFor({ timeout: 10000 });
check(true, "opens with no connection after a reload");
await phone.getByRole("button", { name: /^Reading/ }).first().click();
await phone.getByRole("button", { name: /^Outline case framework/ }).click();
await goTo(phone, "tasks");
await phone.getByLabel("Add a task").fill("Offline task");
await phone.getByLabel("Add a task").press("Enter");
await phone.clock.setSystemTime(new Date("2027-01-04T21:00:00-06:00"));
await goTo(phone, "checkin");
await phone.getByRole("button", { name: /^Family time/ }).click();
await phone.getByLabel("Screen time hours").fill("3");
await phone.getByLabel("Screen time minutes").fill("10");
await phone.getByLabel("Bedtime").fill("23:15");
await phone.getByLabel("Wake time").fill("06:45");
await phone.getByLabel("New priority").fill("Tomorrow one");
await phone.getByLabel("New priority").press("Enter");
await shot(phone, "iphone-05-checkin-offline");
await phone.getByRole("button", { name: "Done for today" }).click();
await phone.reload();
await phone.getByText(/Good evening/).waitFor();
await goTo(phone, "tasks");
check(await phone.getByText("Offline task").count() === 1, "offline entry survives closing the app");
await goTo(phone, "home");
await shot(phone, "iphone-06-home-offline");
await phone.getByRole("button", { name: /^Learn:/ }).click();
check(await phone.getByText(/planned actions done = \d+%/).count() === 1, "ring explains its number");
await shot(phone, "iphone-07-score-breakdown");

await phoneCtx.setOffline(false);
await synced(phone);
check(true, "syncs when back online");

/* ---------- Mac, second device ---------- */
const macCtx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1360, height: 860 }, timezoneId: "America/Chicago" });
const mac = await macCtx.newPage();
watch(mac, "Mac");
await clockAt(mac, "2027-01-04T21:30:00-06:00");
await mac.goto(APP);
await mac.getByLabel("Email").fill("owner@test.dev");
await mac.getByLabel("Password").fill("test-password-2027");
await mac.getByRole("button", { name: "Sign in", exact: true }).click();
await mac.getByRole("navigation", { name: "Sections" }).waitFor();
await goTo(mac, "tasks");
check(await mac.getByText("Offline task").count() === 1, "Mac has the phone's offline entry exactly once");
check(await mac.locator("form").getByText("Step 1 of 3").count() === 0, "setup is not repeated on the second device");

/* ---------- some content for every screen ---------- */
const add = async (p, button, values) => {
  await p.getByRole("button", { name: button, exact: true }).first().click();
  const form = p.locator("form").filter({ has: p.getByRole("button", { name: "Save" }) }).last();
  for (const [label, value] of Object.entries(values)) {
    const field = form.locator("label").filter({ hasText: label }).first().locator("input, select, textarea").first();
    if (await field.evaluate((e) => e.tagName) === "SELECT") await field.selectOption({ label: value }); else await field.fill(value);
  }
  await form.getByRole("button", { name: "Save" }).click();
};
await goTo(mac, "calendar"); await add(mac, "Add event", { Event: "Case practice", Starts: "14:00", Ends: "15:30" });
await goTo(mac, "money"); await add(mac, "Add transaction", { Amount: "1200", Type: "Income", Category: "Salary" }); await add(mac, "Add transaction", { Amount: "43.20", Category: "Food" });
await mac.getByLabel("Import a bank CSV").count();
await mac.locator('input[accept=".csv,text/csv"]').setInputFiles({ name: "bank.csv", mimeType: "text/csv", buffer: Buffer.from("Date,Amount,Description\n01/02/2027,-18.00,Lunch\n01/03/2027,-60.00,Gas\n") });
await mac.getByRole("button", { name: "Import", exact: true }).click();
await mac.getByText("2 added. 0 already there.").waitFor();
check(await mac.getByText("$121.20").count() >= 1, "budget totals add up (43.20 + 18 + 60)");
await goTo(mac, "business"); await add(mac, "Add milestone", { Milestone: "First paying client" }); await add(mac, "Add revenue or cost", { Amount: "300", Type: "Revenue" });
await goTo(mac, "reading"); await add(mac, "Add book", { Title: "Sample book", "Current page": "40", "Total pages": "320" });
await goTo(mac, "learning"); await add(mac, "Add topic", { Topic: "History" });
await goTo(mac, "travel"); await add(mac, "Add trip", { Trip: "Sample trip", Leaves: "2027-02-12", Returns: "2027-02-15", Budget: "800" });
await goTo(mac, "bucket"); await add(mac, "Add to the list", { "Before I die": "Run a marathon" });
await goTo(mac, "workouts"); await add(mac, "Log a workout", { What: "Run", Minutes: "35", "Distance": "6" });
const gpx = '<gpx><trk><type>Ride</type><trkseg><trkpt lat="25.76" lon="-80.19"><time>2027-01-02T12:00:00Z</time></trkpt><trkpt lat="25.80" lon="-80.19"><time>2027-01-02T12:20:00Z</time></trkpt></trkseg></trk></gpx>';
const file = { name: "ride.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from(gpx) };
await mac.locator('input[accept=".gpx,.tcx"]').setInputFiles(file);
await mac.getByText("1 added. 0 skipped as duplicates.").waitFor();
await mac.locator('input[accept=".gpx,.tcx"]').setInputFiles(file);
await mac.getByText("0 added. 1 skipped as duplicates.").waitFor();
check(true, "the same GPX file is not imported twice");

/* ---------- editing inside the app, and undo ---------- */
await goTo(mac, "settings/areas");
await mac.getByRole("button", { name: "Edit", exact: true }).first().click();
await mac.locator("form label").filter({ hasText: "Name" }).locator("input").fill("Study");
await mac.getByRole("button", { name: "Save" }).click();
check(await mac.getByText("Study").count() >= 1, "rename an area");
await mac.getByRole("button", { name: "Undo", exact: true }).first().click();
check(await mac.getByText("Study").count() === 0 && await mac.getByText("Learn").count() >= 1, "undo the rename");
await goTo(mac, "settings/sections");
await add(mac, "Add section", { Name: "Recipes" });
await goTo(mac, "all");
check(await mac.locator("a.tile", { hasText: "Recipes" }).count() === 1, "a new section appears under All");
await mac.getByRole("button", { name: "Hide menu" }).click();
check(await mac.getByRole("navigation", { name: "Sections" }).count() === 0, "side panel collapses");
await mac.getByRole("button", { name: "Show menu" }).click();
check(await mac.getByRole("navigation", { name: "Sections" }).locator("a").count() === 6, "side panel is short");
check(await mac.getByRole("navigation", { name: "Sections" }).getByText("Undo").count() === 0, "no Undo in the side panel");
await goTo(mac, "settings/sections");

/* ---------- two calendars ---------- */
let linked = 0;
await mac.route("**/api/calendar", (route) => {
  const body = route.request().postDataJSON() ?? {};
  if (body.url) linked++;
  if (body.remove !== undefined) linked--;
  const events = ["School lecture", "Personal dinner", "Club meeting"].slice(0, linked).map((title, cal) => ({ uid: title, title, cal, allDay: true, start: "2027-01-04", end: "2027-01-05" }));
  return route.fulfill({ json: { connected: linked > 0, count: linked, events, failed: [], at: Date.parse("2027-01-04T21:30:00-06:00") } });
});
await goTo(mac, "settings");
for (const [link, button] of [["https://outlook.office365.com/a.ics", "Connect"], ["https://outlook.live.com/b.ics", "Add"], ["https://outlook.office365.com/c.ics", "Add"]]) {
  await mac.getByLabel("ICS link").fill(link);
  await mac.getByRole("button", { name: button, exact: true }).click();
  await mac.getByText("Connected.").waitFor();
}
await mac.getByText("3 connected").waitFor();
check(await mac.getByLabel("ICS link").count() === 1, "more calendar links can still be added");
await goTo(mac, "home");
check(await mac.getByText("School lecture").count() === 1 && await mac.getByText("Personal dinner").count() === 1 && await mac.getByText("Club meeting").count() === 1, "events from every calendar show on Home");
await goTo(mac, "settings");
await mac.getByRole("button", { name: "Remove", exact: true }).nth(2).click();
await mac.getByText("2 connected").waitFor();
await goTo(mac, "home");
check(await mac.getByText("Club meeting").count() === 0 && await mac.getByText("School lecture").count() === 1, "removing one calendar keeps the others");
await goTo(mac, "settings");

/* ---------- export and import ---------- */
await goTo(mac, "settings");
const [download] = await Promise.all([mac.waitForEvent("download"), mac.getByRole("button", { name: "Export everything" }).click()]);
const exported = JSON.parse(readFileSync(await download.path(), "utf8"));
check(exported.records.some((r) => r.data.title === "Offline task") && exported.records.filter((r) => r.type === "photo").length === 5, "export holds entries and photos");
await mac.getByLabel("Import a 2027 file").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(exported)) });
await mac.getByText(/items imported/).waitFor();
await goTo(mac, "tasks");
check(await mac.getByText("Offline task").count() === 1, "importing your own export duplicates nothing");

/* ---------- every screen, both sizes ---------- */
await synced(mac); await synced(phone); await synced(mac);
await goTo(mac, "goals");
const goalPath = (await mac.locator("a[href^='#/goals/']").first().getAttribute("href")).slice(2);
const screens = ["home", "plan", "tasks", "calendar", "goals", goalPath, "habits", "checkin", "review", "workouts", "sleep", "business", "money", "reading", "learning", "travel", "vision", "bucket", "settings", "all"];
for (const [p, label] of [[phone, "iphone"], [mac, "mac"]]) {
  for (const s of screens) { await goTo(p, s); await shot(p, `${label}-${s.replace("/", "-")}`); }
}
// previews at real screen size
await goTo(phone, "home");
await phone.evaluate(() => window.scrollTo(0, 0));
await phone.waitForTimeout(6000);
await phone.screenshot({ path: `${SHOTS}/preview-home.png` });
await goTo(phone, "habits");
await phone.getByRole("button", { name: "Edit", exact: true }).first().click();
await phone.waitForTimeout(500);
await phone.screenshot({ path: `${SHOTS}/preview-sheet.png` });
await phone.getByRole("button", { name: "Cancel" }).click();
await goTo(mac, "home");
await mac.screenshot({ path: `${SHOTS}/preview-mac.png` });
await goTo(phone, "home");
for (const name of ["Home", "Plan", "Goals", "Habits", "All"]) check(await phone.getByRole("navigation", { name: "Main" }).getByText(name, { exact: true }).isVisible(), `iPhone tab ${name}`);
const small = await phone.evaluate(() => [...document.querySelectorAll("button, a.btn")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 40; }).map((e) => e.textContent).slice(0, 5));
check(!small.length, `touch targets are large${small.length ? `: ${small.join(", ")}` : ""}`);

/* ---------- time zone change ---------- */
const nzCtx = await browser.newContext({ ...iphone, timezoneId: "Asia/Tokyo", storageState: await phoneCtx.storageState() });
const nz = await nzCtx.newPage();
watch(nz, "Abroad");
await clockAt(nz, "2027-01-04T21:40:00-06:00"); // already 5 January in Tokyo
await nz.goto(APP);
await nz.getByRole("navigation", { name: "Main" }).waitFor();
await goTo(nz, "home");
await nz.getByText("Tuesday, January 5").waitFor();
check(true, "the day follows the device's time zone");
await goTo(nz, "habits");
check(await nz.getByText("1 day", { exact: true }).count() >= 1, "yesterday's streak survives the flight");

/* ---------- a second person sees nothing of yours ---------- */
await goTo(mac, "settings");
await mac.getByLabel("Let invited friends create an account").check();
await mac.getByLabel("Friend's email").fill("friend@test.dev");
await mac.getByRole("button", { name: "Invite" }).click();
await mac.getByText("Saved.").waitFor();
const friendCtx = await browser.newContext(iphone);
const friend = await friendCtx.newPage();
await friend.goto(APP);
const signUp = async (email) => {
  await friend.getByLabel("Email").fill(email);
  await friend.getByLabel("Password").fill("test-password-2027");
  await friend.getByRole("button", { name: "Create account" }).click();
};
await friend.getByRole("button", { name: /Create an account/ }).click();
await signUp("stranger@test.dev");
await friend.getByText("Sign-ups are off.", { exact: false }).waitFor();
check(true, "a stranger cannot sign up");
await signUp("friend@test.dev");
await friend.getByText("Step 1 of 3").waitFor();
await friend.getByRole("button", { name: "Next" }).click();
await shot(friend, "friend-setup-goals");
check(await friend.getByText("No goals yet.").count() === 1 && await friend.getByText("Offline task").count() === 0, "a friend starts with the template and none of your data");

await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s):\n${[...new Set(problems)].join("\n")}` : "\nAll checks passed.");
process.exit(problems.length ? 1 : 0);
