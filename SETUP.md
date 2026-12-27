# Set up your own 2027

About 15 minutes, on a computer. It is free: Supabase holds your data, Vercel runs the app. You need an email address and a free GitHub account (github.com → Sign up).

Your copy is separate from everyone else's. Nobody who shared this with you can see what you type.

## Part 1: your database (Supabase)

1. Go to **supabase.com** and click **Start your project**. Sign in with GitHub.
2. Click **New project**. Name it `2027`. Click **Generate a password** and save it in your password manager. Pick the region closest to you. Choose the **Free** plan. Click **Create new project** and wait about two minutes.
3. In the left bar click **SQL Editor**, then **New query**.
4. Open the file [`supabase/schema.sql`](supabase/schema.sql) on GitHub, click the **Copy raw file** button (two squares), paste it into the empty box, and click **Run**. If Supabase warns about a "destructive operation", click **Run this query**. You should see **Success**.
5. In the left bar click **Authentication**, then **Sign In / Providers**. Turn **Confirm email** off and click **Save**. Leave **Allow new users to sign up** on (the app does its own blocking).
6. Click the **Connect** button at the top of the page and copy the **Project URL** (it ends in `.supabase.co`). Paste it into a note.
7. In the left bar click the gear (**Project Settings**), then **API Keys**. Copy the **Publishable key** (it starts with `sb_publishable_`). Paste it into the same note.

Never copy a key marked **secret** or **service_role**. The app does not need it.

## Part 2: your app (Vercel)

8. Make one long random password, at least 40 letters and numbers. Your password manager can do this. Paste it into your note. This is your `APP_SECRET`.
9. Click this button:

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsebastianfoolhp-boop%2F2027-Dashboard&project-name=2027&repository-name=2027&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,APP_SECRET&envDescription=Your%20Supabase%20project%20URL%2C%20publishable%20key%2C%20and%20a%20long%20random%20password&envLink=https%3A%2F%2Fgithub.com%2Fsebastianfoolhp-boop%2F2027-Dashboard%2Fblob%2Fmain%2FSETUP.md)

10. Sign up with GitHub and pick the **Hobby** (free) plan.
11. Click **Create** to make your copy. Then fill in the three boxes:
    - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL
    - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the Publishable key
    - `APP_SECRET` = your long random password
12. Click **Deploy** and wait. When it finishes, click **Continue to Dashboard**, then **Visit**. That address is your app. Save it.

## Part 3: your account

13. **Straight away**, click **Create an account**, enter your email and a new password (8 characters or more). The first account owns this copy, and after it, sign-ups are closed.
14. Answer the three setup screens. You can leave any number empty and fill it in later.

There is no "forgot password" button. Keep the password in your password manager. (If you lose it: Supabase → Authentication → Users → your email → reset the password there.)

## Part 4: install it

**iPhone:** open your address in **Safari**. Tap the **Share** button, then **Add to Home Screen**, then **Add**. Open the new **2027** icon and sign in once more.

**Mac:** open your address in **Safari**, then **File → Add to Dock**. (In Chrome: the install icon at the right of the address bar.)

It now works with no internet. Changes sync when you are back online.

## Optional connections

Both are under **Settings** in the app, with steps next to them.

- **Calendars:** you paste up to six published ICS links (Outlook, Google or iCloud). They are read-only.
- **Strava:** needs a paid Strava subscription. Without one, log workouts by hand or import GPX/TCX files.

## Good to know

- A free Supabase project pauses after about a week without use. Daily use prevents that. If it pauses, open supabase.com and click **Restore**. Nothing is lost, and the app keeps working on your devices meanwhile.
- Once a month, **Settings → Export everything** and keep the file somewhere safe.
- To let a friend use your copy instead of making their own: **Settings → Sign-ups**, tick the box and add their email.
