import { describe, expect, it } from "vitest";
import { memoryDisk, Store } from "../lib/store";
import { stats, plannedOn, setDone, weekProgress, statusLine } from "../lib/habits";
import { areaScore } from "../lib/scores";
import { goalStatus } from "../lib/goals";
import { csvToTxns, parseCsv, sum, totals } from "../lib/money";
import { skippedDays, addDays, dayOf } from "../lib/dates";
import { addTask, makeTop, topTasks, toggleTask } from "../lib/plan";
import { templateRecords } from "../lib/template";
import { exportAll, importAll } from "../lib/backup";
import { parseTrack, isDuplicate } from "../lib/workouts";
import { period, summary } from "../lib/review";

const make = async () => { const s = new Store(memoryDisk()); await s.load(); s.seed(templateRecords()); return s; };
const set = (...d: string[]) => new Set(d);
const none = new Set<string>();
const daily = { id: "h", type: "habit", freq: { kind: "daily" }, createdOn: "2027-01-01" };

describe("streaks", () => {
  it("breaks on a missed day, not on an unfinished today", () => {
    const done = set("2027-01-01", "2027-01-02", "2027-01-04", "2027-01-05");
    expect(stats(daily, done, none, "2027-01-06")).toMatchObject({ streak: 2, best: 2, rate: 80 });
    expect(stats(daily, done, none, "2027-01-07").streak).toBe(0);
    expect(stats(daily, done, none, "2027-01-07").best).toBe(2);
  });
  it("weekly habits break only when the week's target is missed", () => {
    const h = { ...daily, freq: { kind: "weekly", times: 2 }, createdOn: "2027-01-04" };
    const done = set("2027-01-05", "2027-01-08", "2027-01-12", "2027-01-17");
    expect(stats(h, done, none, "2027-01-20")).toMatchObject({ streak: 2, unit: "weeks" });
    expect(stats(h, done, none, "2027-01-25").streak).toBe(0); // week of the 18th was missed
  });
  it("a partial first week does not count against you", () => {
    const h = { ...daily, freq: { kind: "weekly", times: 3 }, createdOn: "2027-01-09" };
    expect(stats(h, set("2027-01-11", "2027-01-12", "2027-01-13"), none, "2027-01-20").streak).toBe(1);
  });
  it("certain weekdays ignore other days", () => {
    const h = { ...daily, freq: { kind: "weekdays", days: [1, 3] }, createdOn: "2027-01-04" };
    expect(stats(h, set("2027-01-04", "2027-01-06", "2027-01-11"), none, "2027-01-12")).toMatchObject({ streak: 3, rate: 100 });
  });
  it("no frequency means no numbers", () => {
    expect(stats({ id: "x", type: "habit" }, set("2027-01-01"), none, "2027-01-02").streak).toBe(0);
  });
  it("says what is wrong bluntly", () => {
    const p = weekProgress({ ...daily, name: "Reading" }, set("2027-01-04", "2027-01-05"), "2027-01-10")!;
    expect(statusLine("Reading", p)).toBe("Reading: 2 of 7 days. Behind.");
  });
});

describe("time zones", () => {
  it("excuses a date you flew over", () => {
    const home = { at: Date.parse("2027-01-12T23:00Z"), day: "2027-01-12", offset: -300 };
    const away = { at: Date.parse("2027-01-13T23:00Z"), day: "2027-01-14", offset: 780 };
    expect(skippedDays(home, away)).toEqual(["2027-01-13"]);
    expect(stats(daily, set("2027-01-11", "2027-01-12", "2027-01-14"), set("2027-01-13"), "2027-01-14")).toMatchObject({ streak: 3 });
  });
  it("does not excuse ordinary missed days", () => {
    const a = { at: 0, day: "2027-01-12", offset: -300 };
    expect(skippedDays(a, { at: 40 * 36e5, day: "2027-01-14", offset: -300 })).toEqual([]);
    expect(skippedDays(a, { at: 200 * 36e5, day: "2027-01-20", offset: 780 })).toEqual([]);
  });
  it("follows the device's zone", () => {
    const old = process.env.TZ;
    const instant = new Date("2027-01-15T02:00:00Z");
    process.env.TZ = "America/Chicago"; expect(dayOf(instant)).toBe("2027-01-14");
    process.env.TZ = "Asia/Tokyo"; expect(dayOf(instant)).toBe("2027-01-15");
    if (old === undefined) delete process.env.TZ; else process.env.TZ = old;
  });
  it("day arithmetic survives daylight saving", () => expect(addDays("2027-03-13", 2)).toBe("2027-03-15"));
});

describe("area scores", () => {
  const day = "2027-02-10";
  it("is null with nothing planned, and extras never raise it", async () => {
    const s = await make();
    expect(areaScore(s, "area-learn", day).score).toBeNull();
    s.put("habit", { name: "Read", areaId: "area-learn", freq: { kind: "daily" }, createdOn: "2027-01-01" }, "read");
    s.put("task", { title: "planned", date: day, plannedDay: "2027-02-09", areaId: "area-learn", done: false }, "p");
    expect(areaScore(s, "area-learn", day)).toMatchObject({ score: 0, planned: 2 });
    setDone(s, "read", day, true);
    expect(areaScore(s, "area-learn", day).score).toBe(50);
    s.put("task", { title: "extra", date: day, plannedDay: day, areaId: "area-learn", done: true }, "x");
    const after = areaScore(s, "area-learn", day);
    expect(after).toMatchObject({ score: 50, planned: 2 });
    expect(after.extra.map((l) => l.label)).toEqual(["extra"]);
  });
  it("a weekly habit is planned only when it must be done today, or was done", () => {
    const h = { id: "w", type: "habit", freq: { kind: "weekly", times: 2 }, createdOn: "2027-01-01" };
    expect(plannedOn(h, none, "2027-02-08")).toBe(false); // Monday
    expect(plannedOn(h, none, "2027-02-13")).toBe(true); // Saturday, two still owed
    expect(plannedOn(h, set("2027-02-09"), "2027-02-09")).toBe(true);
  });
});

describe("goals, top 3, review", () => {
  it("needs a target until both number and deadline exist", async () => {
    const s = await make();
    s.put("goal", { title: "Read", areaId: "area-learn", startOn: "2027-01-01" }, "g");
    expect(goalStatus(s, s.get("g")!, "2027-02-01").status).toBe("needs");
    s.put("goal", { target: 24, deadline: "2027-12-31", current: 1 }, "g");
    expect(goalStatus(s, s.get("g")!, "2027-07-01").status).toBe("behind");
    s.put("goal", { current: 13 }, "g");
    expect(goalStatus(s, s.get("g")!, "2027-07-01").status).toBe("on");
    s.put("milestone", { goalId: "g", title: "m", month: "2027-05", done: false });
    expect(goalStatus(s, s.get("g")!, "2027-07-01").status).toBe("behind");
  });
  it("never allows a fourth priority", async () => {
    const s = await make();
    for (const t of ["a", "b", "c"]) expect(makeTop(s, "2027-01-02", t)).toBe(true);
    const fourth = addTask(s, { title: "d" });
    expect(makeTop(s, "2027-01-02", s.get(fourth)!)).toBe(false);
    expect(topTasks(s, "2027-01-02")).toHaveLength(3);
  });
  it("lists wins and misses", async () => {
    const s = await make();
    s.put("habit", { name: "Read", areaId: "area-learn", freq: { kind: "daily" }, createdOn: "2027-01-04" }, "r");
    setDone(s, "r", "2027-01-04", true);
    const t = addTask(s, { title: "x", date: "2027-01-05" });
    toggleTask(s, s.get(t)!, "2027-01-05");
    const out = summary(s, period("weekly", "2027-01-10"), "2027-01-10");
    expect(out.misses).toContain("Read: 1 of 7 days.");
    expect(out.wins).toContain("1 task finished.");
    expect(period("monthly", "2027-02-07")).toMatchObject({ key: "2027-01", from: "2027-01-01", to: "2027-01-31" });
  });
});

describe("money", () => {
  it("totals exactly in cents", () => {
    expect(sum([0.1, 0.2])).toBe(0.3);
    const t = totals([
      { id: "1", type: "txn", date: "2027-01-03", kind: "income", amount: 1000.1 },
      { id: "2", type: "txn", date: "2027-01-04", kind: "expense", amount: 19.99, categoryId: "f" },
      { id: "3", type: "txn", date: "2027-01-05", kind: "expense", amount: 0.02, categoryId: "f" },
      { id: "4", type: "txn", date: "2027-02-01", kind: "expense", amount: 500 },
    ], "2027-01");
    expect(t).toMatchObject({ income: 1000.1, spending: 20.01, net: 980.09, byCategory: { f: 20.01 } });
  });
  it("reads a bank CSV and gives stable ids", () => {
    const rows = parseCsv('Date,Amount,Description\r\n01/05/2027,-12.50,"Cafe, ""Best"""\r\n01/05/2027,-12.50,"Cafe, ""Best"""\r\n2027-01-06,"$1,200.00",Pay\r\nbad,x,y\r\n');
    const col = { date: 0, amount: 1, note: 2 };
    const a = csvToTxns(rows, col, true);
    expect(a.skipped).toBe(1);
    expect(a.txns.map((t) => [t.date, t.amount, t.kind])).toEqual([["2027-01-05", 12.5, "expense"], ["2027-01-05", 12.5, "expense"], ["2027-01-06", 1200, "income"]]);
    expect(new Set(a.txns.map((t) => t.id)).size).toBe(3);
    expect(csvToTxns(rows, col, true).txns.map((t) => t.id)).toEqual(a.txns.map((t) => t.id));
  });
});

describe("edit everything, undo, export and import", () => {
  const types = ["area", "goal", "habit", "section", "card", "category", "date", "question", "task", "milestone", "event", "workout", "race", "plan", "day", "txn", "savings", "deposit", "biztxn", "bizmilestone", "book", "topic", "resource", "quiz", "trip", "packing", "tripcost", "photo", "bucket", "item", "review"];
  it("adds, edits, reorders, hides, deletes and undoes every type", async () => {
    const s = await make();
    for (const type of types) {
      const id = s.put(type, { title: "a", order: 5 }, `t-${type}`);
      s.put(type, { title: "b", order: 1, hidden: true }, id);
      expect(s.get(id)).toMatchObject({ title: "b", order: 1, hidden: true });
      s.remove(id); expect(s.get(id)).toBeUndefined();
      s.undo(); expect(s.get(id)?.title).toBe("b");
      s.undo(); expect(s.get(id)).toMatchObject({ title: "a", order: 5 });
      s.undo(); expect(s.get(id)).toBeUndefined();
    }
  });
  it("round-trips a full export", async () => {
    const a = await make();
    a.put("goal", { title: "G", areaId: "area-learn" }, "g");
    a.put("area", { name: "Study" }, "area-learn");
    a.remove("area-family");
    const b = await make();
    importAll(b, JSON.parse(JSON.stringify(exportAll(a))));
    expect(b.get("g")?.title).toBe("G");
    expect(b.get("area-learn")?.name).toBe("Study");
    const count = b.all("goal").length;
    importAll(b, exportAll(a));
    expect(b.all("goal")).toHaveLength(count);
    expect(() => importAll(b, { hello: 1 })).toThrow("not a 2027 export");
  });
  it("the shared template holds no personal data", () => {
    const types = new Set(templateRecords().map((r) => r.type));
    for (const t of ["goal", "habit", "date", "photo", "task"]) expect(types.has(t)).toBe(false);
  });
});

describe("workout files", () => {
  const gpx = '<gpx version="1.1"><trk><type>running</type><trkseg><trkpt lat="25.7600" lon="-80.1900"><time>2027-01-03T12:00:00Z</time></trkpt><trkpt lat="25.7690" lon="-80.1900"><time>2027-01-03T12:06:00Z</time></trkpt></trkseg></trk></gpx>';
  const tcx = '<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2027-01-03T12:00:30Z</Id><Lap StartTime="x"><TotalTimeSeconds>360</TotalTimeSeconds><DistanceMeters>1000</DistanceMeters><Track><Trackpoint><Time>2027-01-03T12:00:30Z</Time><DistanceMeters>0</DistanceMeters></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>';
  it("reads GPX and TCX and spots the same activity", () => {
    const a = parseTrack(gpx), b = parseTrack(tcx);
    expect(a).toMatchObject({ sport: "running", minutes: 6, km: 1 });
    expect(b).toMatchObject({ sport: "Running", minutes: 6, km: 1 });
    expect(isDuplicate(a, b)).toBe(true);
    expect(isDuplicate(a, { ...b, startAt: b.startAt! + 36e5 })).toBe(false);
    expect(() => parseTrack("<html/>")).toThrow("Not a GPX");
  });
});
