// A stand-in for Supabase on http://127.0.0.1:54399 so the app can be tested without an account.
import http from "node:http";
import { makeDb, rpc } from "./fake-db.mjs";

const PORT = Number(process.env.MOCK_PORT || 54399);
const db = await makeDb();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

function sessionFor(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: u.id, email: u.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const access = `${b64({ alg: "HS256" })}.${b64({ sub: u.id, exp, role: "authenticated" })}.test`;
  return { access_token: access, refresh_token: `r-${u.id}`, token_type: "bearer", expires_in: 3600, expires_at: exp, user };
}
const byId = async (id) => (await db.query("select * from auth.users where id = $1", [id])).rows[0];
const who = (req) => {
  try { return JSON.parse(Buffer.from(req.headers.authorization.split(".")[1], "base64url")).sub; } catch { return null; }
};

const server = http.createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, {
      "Content-Type": "application/json", "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*",
    });
    res.end(body === undefined ? "" : JSON.stringify(body));
  };
  if (req.method === "OPTIONS") return send(200);
  const url = new URL(req.url, "http://x");
  try {
    let raw = "";
    for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : {};
    if (url.pathname === "/auth/v1/signup") {
      const r = await db.query("insert into auth.users (email, password) values (lower($1), $2) returning *", [body.email, body.password]);
      return send(200, sessionFor(r.rows[0]));
    }
    if (url.pathname === "/auth/v1/token") {
      const u = url.searchParams.get("grant_type") === "password"
        ? (await db.query("select * from auth.users where email = lower($1) and password = $2", [body.email, body.password])).rows[0]
        : await byId(String(body.refresh_token).slice(2));
      return u ? send(200, sessionFor(u)) : send(400, { msg: "Invalid login credentials" });
    }
    if (url.pathname === "/auth/v1/user") {
      const u = await byId(who(req));
      return u ? send(200, sessionFor(u).user) : send(401, { msg: "bad token" });
    }
    if (url.pathname === "/auth/v1/logout") return send(204);
    const m = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (m) return send(200, await rpc(db, who(req), m[1], body));
    send(404, { message: "not found" });
  } catch (e) {
    const msg = url.pathname === "/auth/v1/signup" ? "Database error saving new user" : e.message;
    send(400, { message: msg, msg });
  }
});
server.listen(PORT, "127.0.0.1", () => console.log(`mock supabase on ${PORT}`));
