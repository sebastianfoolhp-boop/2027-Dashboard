import { asUser, bearer, handle, HttpError } from "@/lib/server/user";
import { checkIcsUrl, expandIcs, loadCalendars } from "@/lib/server/ics";
import { MAX_CALENDARS } from "@/lib/agenda";

export const dynamic = "force-dynamic";

async function download(raw: string) {
  let url = checkIcsUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15000) });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) { url = checkIcsUrl(new URL(next, url).toString()); continue; }
    if (!res.ok) throw new HttpError(502, `The calendar answered ${res.status}. Publish it again and paste the new link.`);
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
    const saved = await user.getSecret<string | string[]>("outlook"); // a single link was stored as plain text
    let urls = saved ? [saved].flat() : [];
    const now = Date.now();
    const read = async (url: string) => expandIcs(await download(url), new Date(now - 30 * 864e5), new Date(now + 180 * 864e5));
    let changed = false;
    if (typeof body.url === "string" && body.url) {
      const url = checkIcsUrl(body.url).toString();
      if (urls.includes(url)) throw new HttpError(400, "That calendar is already connected.");
      if (urls.length >= MAX_CALENDARS) throw new HttpError(400, `${MAX_CALENDARS} calendars are connected. Remove one first.`);
      await read(url); // saved only once it has worked
      urls = [...urls, url]; changed = true;
    } else if (Number.isInteger(body.remove) && body.remove >= 0 && body.remove < urls.length) {
      urls = urls.filter((_, i) => i !== body.remove); changed = true;
    }
    if (changed) await user.setSecret("outlook", urls.length ? urls : null);
    if (!urls.length) return { connected: false, count: 0, events: [] };
    const result = await loadCalendars(urls, read);
    if (!changed && result.failed.length === urls.length) throw new HttpError(502, result.error!);
    return { connected: true, count: urls.length, at: now, ...result };
  });
}
