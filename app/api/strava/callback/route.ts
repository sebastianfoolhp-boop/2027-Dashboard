import { asUser } from "@/lib/server/user";
import { open } from "@/lib/server/crypto";
import { token, type Keys } from "@/lib/server/strava";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (q: string) => Response.redirect(new URL(`/#/settings/connections?strava=${q}`, url.origin), 302);
  try {
    const code = url.searchParams.get("code");
    const state = open<{ access: string; until: number }>(url.searchParams.get("state") ?? "");
    if (!code || state.until < Date.now()) return back("failed");
    if (!url.searchParams.get("scope")?.includes("activity:read")) return back("noscope");
    const user = await asUser(state.access);
    const keys = await user.getSecret<Keys>("strava");
    if (!keys) return back("failed");
    await user.setSecret("strava", await token(keys, { code, grant_type: "authorization_code" }));
    return back("ok");
  } catch { return back("failed"); }
}
