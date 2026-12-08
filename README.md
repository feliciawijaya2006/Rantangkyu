# RantangKu

Web app for daily-catering owners: subscriptions, quota, today's kitchen and courier lists, and WhatsApp billing.
Earth-tone, minimalist UI. Indonesian copy.

**Stack:** React (Vite) + Node/Express + Supabase (Postgres, Auth, RLS), deployed on Vercel.

> **About "MERN":** the M normally means MongoDB. You asked for Supabase, which is Postgres, so this project
> uses the same shape (React, Express, Node) with Postgres in place of MongoDB. The data model from the spec
> (customers, subscriptions, daily_delivery_logs) is unchanged.

## Layout

```
api/index.js          Vercel serverless entry (exports the Express app)
server/app.js         All REST routes (CRUD for customers, subscriptions, logs, business)
server/dev.js         Local API server on :3001
supabase/schema.sql   Tables, RLS policies, quota trigger, helper functions
client/               React app (pages, components, earth-tone styles.css)
vercel.json           Build + rewrites
```

## 1. Supabase

1. Create a project at supabase.com.
2. SQL Editor: paste and run `supabase/schema.sql`.
3. Authentication > Providers > Email: for a quick start, turn **Confirm email** off (or keep it on and confirm by mail).
4. Settings > API: copy the **Project URL** and the **anon public** key.

## 2. Run locally

```bash
cp .env.example .env                      # SUPABASE_URL, SUPABASE_ANON_KEY
cp client/.env.example client/.env        # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
npm install                               # also installs client/ (postinstall)
npm run dev                               # API :3001 + web :5173
```

Open http://localhost:5173/daftar, create an account, then use **Isi data contoh** on the empty dashboard.

## 3. Deploy to Vercel

1. Push this folder to GitHub and import it in Vercel (framework preset: Other; `vercel.json` sets the build).
2. Add four environment variables (Production and Preview):
   `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. Deploy. `/api/*` runs as one serverless function; every other path serves the React app.
4. In Supabase > Authentication > URL Configuration, add your Vercel URL as the Site URL.

## REST API (all need `Authorization: Bearer <supabase access token>`)

| Resource | Routes |
|---|---|
| Business | `GET /api/me`, `PUT /api/business` |
| Customers | `GET /api/customers`, `GET /api/customers/:id`, `POST /api/customers` (with optional first subscription), `PUT /api/customers/:id`, `DELETE /api/customers/:id` |
| Subscriptions | `GET /api/subscriptions`, `POST /api/subscriptions` (renew), `PUT /api/subscriptions/:id`, `DELETE /api/subscriptions/:id` |
| Delivery logs | `GET /api/logs?date=`, `POST /api/logs` (one-off), `POST /api/logs/skip` (date range), `PUT /api/logs/:id`, `DELETE /api/logs/:id`, `GET /api/logs/skipped` |
| Dashboard | `GET /api/summary` |
| Demo data | `POST /api/seed`, `DELETE /api/seed` |

## Security model

The API builds a Supabase client from the caller's own token, so Postgres Row Level Security decides what each
request can see. No service-role key is used anywhere. Never put one in the client or in `VITE_*` variables.

## Business rules (enforced in SQL, not in the UI)

- Only a delivery marked **Terkirim** uses a portion (trigger `logs_quota`). Libur and Dijadwalkan never do; undoing restores it.
- Quota never goes below 0 or above the package total.
- A package with 0 portions gets no scheduled log; it shows under "Paket habis, jangan diantar dulu".
- Unpaid past its due date becomes **Jatuh tempo** (`refresh_overdue()`).

## Palette

Moss `#5F6B3A` (primary), terracotta `#A4552F` (links), ochre `#9A6A12` (warning), brick `#A63D2F` (danger),
on warm ground `#F5F0E8` with surface `#FBF9F5` and ink `#2F2A24`. Tokens live at the top of `client/src/styles.css`.
