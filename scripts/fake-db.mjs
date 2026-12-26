// Real Postgres (PGlite) with just enough of Supabase's auth around our schema. For tests only.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

export async function makeDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique not null, password text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `);
  const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  await db.exec(schema);
  await db.exec(schema); // must be safe to run twice
  return db;
}

/** Run one query the way Supabase would for this user. */
export function as(db, userId, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
    await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    return (await tx.query(sql, params)).rows;
  });
}

export async function rpc(db, userId, fn, args = {}) {
  if (!/^[a-z_]+$/.test(fn)) throw new Error("bad function");
  const keys = Object.keys(args);
  if (!keys.every((k) => /^[a-z_]+$/.test(k))) throw new Error("bad argument");
  const isJson = (k) => k === "changes" || k === "emails";
  const list = keys.map((k, i) => `${k} => $${i + 1}${isJson(k) ? "::jsonb" : ""}`).join(", ");
  const call = `public.${fn}(${list})`;
  const values = keys.map((k) => (isJson(k) ? JSON.stringify(args[k]) : args[k]));
  if (fn === "pull_records") {
    const rows = await as(db, userId, `select * from ${call}`, values);
    return rows.map((r) => ({ ...r, seq: Number(r.seq) }));
  }
  const rows = await as(db, userId, `select ${call} as result`, values);
  return rows[0]?.result ?? null;
}
