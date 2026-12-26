# 2027 — build progress

If a session stops, "continue" means: read this file, do the first unchecked item.

## Plan
- Next.js (App Router) + TypeScript + Tailwind. One static client page, hash routing (works offline).
- Data: one generic `records` table (id, type, data, per-field stamps, deleted). Same shape in IndexedDB.
  Device first, outbox, push/pull through two Postgres functions. Field-level last-write-wins.
  Daily logs use deterministic ids, so two devices cannot duplicate an entry.
- Auth: Supabase email + password (no email sending, works inside the installed iPhone app).
  First account is the owner. A database trigger blocks other sign-ups unless invites are on.
- Secrets (Outlook link, Strava keys): encrypted by the server with APP_SECRET. No service-role key.
- Template in code: areas, sections, layout, categories, review questions. Nothing personal.
  Personal data lives in `private/` (git-ignored) and is imported in the app.
- Testing: unit tests (vitest), real Postgres rules (PGlite), a local mock Supabase, Chrome via playwright-core.

## Stages
- [x] 1. Foundation and offline sync
- [x] 2. Home
- [x] 3. Goals
- [x] 4. Habits
- [x] 5. Tasks
- [x] 6. Review
- [x] 7. In-app editing
- [x] 8. Other sections
- [x] 9. Connections (Outlook, Strava)
- [x] 10. Sharing (deploy button, friend guide)
- [x] 11. Tests and screenshots of every screen
- [ ] 12. Deploy (needs the owner: GitHub repo OK, Supabase, Vercel)

## Where it stands
Stages 1-11 done: 30 unit/database tests and the Chrome walk-through pass.
Not testable here: real Safari/iPhone, a real Outlook link, a real Strava account, real Supabase.

Stage 12, needs the owner:
1. DONE: public repo github.com/sebastianfoolhp-boop/2027 (branch main, remote origin).
2. Owner follows SETUP.md steps 1-7 (Supabase). schema.sql can be pasted as is.
3. Owner deploys on Vercel (SETUP.md 8-12), creates the account, imports private/my-2027.json.
4. Verify on the live link: sign in, offline day, sync.

## Live (26 Dec 2026)
https://2027-dashboard-five.vercel.app — repo renamed to sebastianfoolhp-boop/2027-Dashboard; pushing main deploys on Vercel.
Signed-out checks passed. Still to verify on the live app: owner sign-up and import, offline day and sync on iPhone.
Pending: point the deploy button links in README.md and SETUP.md at the new repo name.

## iOS restyle (26 Dec)
Built and tested locally (30 unit tests, 76 browser checks): iOS look, Today card on Home, short collapsible sidebar, Undo only as pop-up, sw.js skips inline data: images. Then blue glass colors and new photo header. Approved for publishing by the user.
