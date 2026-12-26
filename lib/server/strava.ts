// Follows developers.strava.com/docs/authentication. The API moves to api-v3.strava.com from 4 January 2027,
// so try the new address first and fall back to the old one.
export type Keys = { clientId: string; clientSecret: string; access?: string; refresh?: string; expiresAt?: number };

export async function token(keys: Keys, grant: Record<string, string>): Promise<Keys> {
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST", body: new URLSearchParams({ client_id: keys.clientId, client_secret: keys.clientSecret, ...grant }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error("Strava refused. Check your Client ID and Client Secret, then connect again.");
  return { ...keys, access: j.access_token, refresh: j.refresh_token, expiresAt: j.expires_at };
}

export async function activities(access: string, after: number) {
  const query = `/athlete/activities?per_page=100&after=${after}`;
  const init = { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" as const };
  let res: Response | null = null;
  for (const base of ["https://api-v3.strava.com", "https://www.strava.com/api/v3"]) {
    res = await fetch(base + query, init).catch(() => null);
    if (res && res.status !== 404) break;
  }
  if (!res?.ok) {
    if (res?.status === 402 || res?.status === 403) throw new Error("Strava blocked the request. API access needs a paid Strava subscription.");
    throw new Error(`Strava did not answer${res ? ` (${res.status})` : ""}. Try again later.`);
  }
  return ((await res.json()) as any[]).map((a) => ({
    externalId: `strava-${a.id}`, sport: a.sport_type || a.type || "Workout", title: a.name,
    startAt: Date.parse(a.start_date), date: String(a.start_date_local).slice(0, 10),
    minutes: a.moving_time ? Math.round(a.moving_time / 60) : null, km: a.distance ? Math.round(a.distance / 10) / 100 : null, source: "Strava",
  }));
}
export async function revoke(keys: Keys) {
  const t = keys.refresh ?? keys.access;
  if (!t) return;
  await fetch("https://www.strava.com/oauth/revoke", {
    method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${keys.clientId}:${keys.clientSecret}`).toString("base64")}` },
    body: new URLSearchParams({ token: t }),
  }).catch(() => {});
}
