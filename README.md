# 2027 Dashboard

Be productive, not busy. A personal life dashboard for iPhone and Mac: daily top 3, habits, goals, weekly review and more, in under 15 minutes a day. Works offline, syncs between devices, and every part of it can be renamed, reordered or removed inside the app.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsebastianfoolhp-boop%2F2027-Dashboard&project-name=2027&repository-name=2027&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,APP_SECRET&envDescription=Your%20Supabase%20project%20URL%2C%20publishable%20key%2C%20and%20a%20long%20random%20password&envLink=https%3A%2F%2Fgithub.com%2Fsebastianfoolhp-boop%2F2027-Dashboard%2Fblob%2Fmain%2FSETUP.md)

**Start here:** [SETUP.md](SETUP.md), a click-by-click guide. No coding.

You get a blank template: five areas (Learn, Earn, Return, Health, Family), the sections and the layout. No one else's data is in this code.

## How the numbers work

- **Area ring:** planned actions done today ÷ planned actions. Planned means habits due today, tasks dated today before the day began, and top 3 picked before noon. Tasks added during the day never raise a score.
- **Streaks:** a daily habit breaks on a missed day. A weekly habit breaks only when the week's target is missed. Days follow the device's time zone; a date you skip by flying east does not count against you.
- **Goals:** "Needs a target" until it has both a number and a deadline. "Behind" when progress is under a straight line to the deadline, or a monthly milestone is overdue.

## For developers

```
npm install
npm test            # streaks, scores, money, sync, two-user privacy (real Postgres in memory)
npm run build
```

`bash scripts/run-e2e.sh` walks through the whole app in Chrome against a local stand-in for Supabase. Build with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399` and run `npm start -- -p 3027` first.
