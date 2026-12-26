import { asUser, bearer, handle, HttpError } from "@/lib/server/user";
import { seal } from "@/lib/server/crypto";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return handle(async () => {
    const access = bearer(req);
    const user = await asUser(access);
    const { clientId, clientSecret } = await req.json();
    if (!/^\d+$/.test(String(clientId).trim()) || !String(clientSecret).trim()) throw new HttpError(400, "Enter the Client ID (numbers) and the Client Secret.");
    await user.setSecret("strava", { clientId: String(clientId).trim(), clientSecret: String(clientSecret).trim() });
    // encrypted, expires in 10 minutes; lets the return trip work even in a different browser window
    const state = seal({ access, until: Date.now() + 10 * 60_000 });
    const redirect = `${new URL(req.url).origin}/api/strava/callback`;
    return { url: `https://www.strava.com/oauth/authorize?${new URLSearchParams({ client_id: String(clientId).trim(), redirect_uri: redirect, response_type: "code", approval_prompt: "auto", scope: "activity:read_all", state })}` };
  });
}
