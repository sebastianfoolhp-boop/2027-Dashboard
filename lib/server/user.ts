import { createClient } from "@supabase/supabase-js";
import { open, seal } from "./crypto";

/** A database client that acts as the signed-in user, so row-level security still applies. */
export async function asUser(token: string | null | undefined) {
  if (!token) throw new HttpError(401, "Sign in first.");
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Your sign-in expired. Sign in again.");
  return {
    async getSecret<T>(name: string): Promise<T | null> {
      const r = await db.rpc("get_secret", { secret_name: name });
      if (r.error) throw new Error(r.error.message);
      return r.data ? open<T>(r.data) : null;
    },
    async setSecret(name: string, value: unknown) {
      const r = await db.rpc("set_secret", { secret_name: name, secret_value: value === null ? "" : seal(value) });
      if (r.error) throw new Error(r.error.message);
    },
  };
}
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const bearer = (req: Request) => req.headers.get("authorization")?.replace(/^Bearer /i, "");
export async function handle(fn: () => Promise<unknown>) {
  try { return Response.json(await fn(), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return Response.json({ error: e instanceof Error ? e.message : "Something failed." }, { status });
  }
}
