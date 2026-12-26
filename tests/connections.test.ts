import { describe, expect, it } from "vitest";
import { checkIcsUrl, loadCalendars, expandIcs } from "../lib/server/ics";
import { open, seal } from "../lib/server/crypto";

const zone = "TZID=Eastern Standard Time";
const ics = [
  "BEGIN:VCALENDAR", "VERSION:2.0",
  "BEGIN:VTIMEZONE", "TZID:Eastern Standard Time",
  "BEGIN:STANDARD", "DTSTART:16010101T020000", "TZOFFSETFROM:-0400", "TZOFFSETTO:-0500", "RRULE:FREQ=YEARLY;BYDAY=1SU;BYMONTH=11", "END:STANDARD",
  "BEGIN:DAYLIGHT", "DTSTART:16010101T020000", "TZOFFSETFROM:-0500", "TZOFFSETTO:-0400", "RRULE:FREQ=YEARLY;BYDAY=2SU;BYMONTH=3", "END:DAYLIGHT",
  "END:VTIMEZONE",
  "BEGIN:VEVENT", "UID:weekly", "SUMMARY:Class", `DTSTART;${zone}:20270301T090000`, `DTEND;${zone}:20270301T100000`,
  "RRULE:FREQ=WEEKLY;COUNT=5", `EXDATE;${zone}:20270308T090000`, "END:VEVENT",
  "BEGIN:VEVENT", "UID:weekly", "SUMMARY:Class (moved)", `RECURRENCE-ID;${zone}:20270322T090000`,
  `DTSTART;${zone}:20270323T140000`, `DTEND;${zone}:20270323T150000`, "END:VEVENT",
  "BEGIN:VEVENT", "UID:day", "SUMMARY:Break", "DTSTART;VALUE=DATE:20270313", "DTEND;VALUE=DATE:20270320", "END:VEVENT",
  "BEGIN:VEVENT", "UID:gone", "SUMMARY:Cancelled", "STATUS:CANCELLED", "DTSTART:20270302T120000Z", "DTEND:20270302T130000Z", "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("Outlook calendar", () => {
  it("expands repeats, skips and moves, and keeps the wall time across daylight saving", () => {
    const out = expandIcs(ics, new Date("2027-02-01"), new Date("2027-05-01"));
    const classes = out.filter((e) => e.uid === "weekly").map((e) => [e.title, e.start]);
    expect(classes).toEqual([
      ["Class", "2027-03-01T14:00:00.000Z"],
      ["Class", "2027-03-15T13:00:00.000Z"], // clocks moved forward on the 14th
      ["Class (moved)", "2027-03-23T18:00:00.000Z"],
      ["Class", "2027-03-29T13:00:00.000Z"],
    ]);
    expect(out.find((e) => e.uid === "day")).toMatchObject({ allDay: true, start: "2027-03-13", end: "2027-03-20" });
    expect(out.find((e) => e.uid === "gone")).toBeUndefined();
  });
  it("only accepts calendar service links", () => {
    expect(checkIcsUrl("webcal://outlook.office365.com/owa/calendar/a/calendar.ics").protocol).toBe("https:");
    for (const good of ["https://calendar.google.com/calendar/ical/a/private-b/basic.ics", "webcal://p12-caldav.icloud.com/published/2/abc"]) expect(checkIcsUrl(good).protocol).toBe("https:");
    for (const bad of ["http://outlook.live.com/x.ics", "https://127.0.0.1/x", "https://outlook.office365.com.evil.test/x", "https://example.com/x.ics", "https://calendar.google.com.evil.test/x", "https://evil.icloud.com/x", "nope"])
      expect(() => checkIcsUrl(bad)).toThrow();
  });
  it("encrypts stored links", () => {
    process.env.APP_SECRET = "x".repeat(40);
    const sealed = seal("https://secret");
    expect(sealed).not.toContain("secret");
    expect(open(sealed)).toBe("https://secret");
    process.env.APP_SECRET = "y".repeat(40);
    expect(() => open(sealed)).toThrow();
  });
});

describe("two calendars", () => {
  const ev = (uid: string, start: string) => ({ uid, title: uid, start, end: start, allDay: false });
  it("merges them in order and shows a shared meeting once", async () => {
    const feeds: Record<string, any[]> = { school: [ev("class", "2027-01-05"), ev("shared", "2027-01-06")], personal: [ev("shared", "2027-01-06"), ev("dinner", "2027-01-04")] };
    const r = await loadCalendars(["school", "personal"], async (u) => feeds[u]);
    expect(r.events.map((e) => [e.uid, e.cal])).toEqual([["dinner", 1], ["class", 0], ["shared", 0]]);
    expect(r.failed).toEqual([]);
  });
  it("keeps one when the other fails", async () => {
    const r = await loadCalendars(["ok", "broken"], async (u) => { if (u === "broken") throw new Error("Gone."); return [ev("a", "2027-01-04")]; });
    expect(r.events).toHaveLength(1);
    expect(r.failed).toEqual([1]);
    expect(r.error).toBe("Calendar 2: Gone.");
  });
});
