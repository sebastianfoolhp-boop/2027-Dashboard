import { asUser, bearer, handle, HttpError } from "@/lib/server/user";
import { checkIcsUrl, expandIcs } from "@/lib/server/ics";

export const dynamic = "force-dynamic";

async function download(raw: string) {
  let url = checkIcsUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15000) });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) { url = checkIcsUrl(new URL(next, url).toString()); continue; }
    if (!res.ok) throw new HttpError(502, `Outlook answered ${res.status}. Publish the calendar again and paste the new link.`);
    const text = await res.text();
    if (text.length > 15_000_000) throw new HttpError(502, "That calendar is too large.");
    if (!text.includes("BEGIN:VCALENDAR")) throw new HttpError(502, "That link did not return a calendar. Use the ICS link, not the HTML one.");
    return text;
  }
  throw new HttpError(502, "Too many redirects.");
}

export function POST(req: Request) {
  return handle(async () => {
    const user = await asUser(bearer(req));
    const body = await req.json().catch(() => ({}));
    if (body.url === "") { await user.setSecret("outlook", null); return { connected: false, events: [] }; }
    const url: string | null = typeof body.url === "string" ? checkIcsUrl(body.url).toString() : await user.getSecret<string>("outlook");
    if (!url) return { connected: false, events: [] };
    const now = Date.now();
    const events = expandIcs(await download(url), new Date(now - 30 * 864e5), new Date(now + 180 * 864e5));
    if (typeof body.url === "string") await user.setSecret("outlook", url); // saved only once it has worked
    return { connected: true, events, at: now };
  });
}
