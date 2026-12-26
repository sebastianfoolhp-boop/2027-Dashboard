import { asUser, bearer, handle, HttpError } from "@/lib/server/user";
import { activities, revoke, token, type Keys } from "@/lib/server/strava";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handle(async () => {
    const user = await asUser(bearer(req));
    const body = await req.json().catch(() => ({}));
    let keys = await user.getSecret<Keys>("strava");
    if (body.disconnect) { if (keys) await revoke(keys); await user.setSecret("strava", null); return { connected: false, activities: [] }; }
    if (!keys?.refresh) throw new HttpError(400, "Strava is not connected.");
    if (!keys.expiresAt || keys.expiresAt * 1000 < Date.now() + 60_000) {
      keys = await token(keys, { grant_type: "refresh_token", refresh_token: keys.refresh });
      await user.setSecret("strava", keys); // the old refresh token stops working at once
    }
    const after = Number(body.after) || Math.floor(Date.now() / 1000) - 60 * 86400;
    return { connected: true, activities: await activities(keys.access!, after), at: Date.now() };
  });
}
