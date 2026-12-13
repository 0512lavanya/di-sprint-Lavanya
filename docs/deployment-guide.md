# Deployment Guide — DairyFlow

## Option A — Frontend only (demo mode, recommended for submission)

The app is a static Vite build; demo mode needs **zero backend**.

### Vercel
1. Push the repo to GitHub (already done).
2. Go to https://vercel.com → **Add New → Project** → import `di-sprint-Lavanya`.
3. Framework preset: **Vite**. Build command `npm run build`, output `dist` (auto-detected).
4. Deploy → you get `https://<project>.vercel.app`.
5. Client-side routing works automatically on Vercel.

### Netlify
1. Netlify → **Add new site → Import project** → pick the repo.
2. Build: `npm run build`, publish: `dist`.
3. For SPA routing add `public/_redirects` containing `/* /index.html 200` (or set in dashboard).

## Option B — With Supabase backend (optional, authenticated mode)

1. Create a free project at https://supabase.com.
2. SQL Editor → run `supabase/migrations/0001_init.sql`, then `supabase/seed.sql`.
3. Authentication → add demo users (owner/customer/staff emails+passwords).
4. Project Settings → API → copy URL + anon key.
5. Set env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel/Netlify.
6. Note: the current frontend ships in demo mode; wiring the store to Supabase is a documented future step (`docs/interview-preparation.md`).

## Verification checklist after deploy

- [ ] URL opens in incognito without login
- [ ] Landing page shows three role cards
- [ ] Owner dashboard stats load
- [ ] Customer pause → delivery dashboard shows paused → owner billing excludes it
- [ ] Refresh on `/owner` doesn't 404 (SPA routing)
- [ ] No console errors affecting functionality
