"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Transport } from "./sync";

export const configured = !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
let client: SupabaseClient | null = null;
export const supabase = () => (client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!));

export async function rpc<T = any>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export const transport: Transport = {
  push: async (changes) => { await rpc("push_records", { changes }); },
  pull: async (after) => (await rpc<any[]>("pull_records", { after, page: 50 })) ?? [],
};

/** Calls our own server with the signed-in user's token. */
export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  const { data } = await supabase().auth.getSession();
  if (!data.session) throw new Error("Sign in again to use this.");
  const res = await fetch(path, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
