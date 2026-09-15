# HYFRY Cafe · Snacks & More

Online ordering app for HYFRY cafe — burgers, wraps, momos, fries, pizzas and
beverages. Customers browse the menu, order for **delivery, pick-up or
dine-in**, share their location, and track their last-24-hour order history.
The owner manages everything from a built-in admin panel.

Built with **Next.js 15 (App Router) + Tailwind CSS + Supabase** (Postgres,
RPCs, Storage) and **Groq** for AI dish descriptions.

## Features

### Customer
- Menu with categories, bestsellers, fuzzy search and AI-powered ("Ask AI")
  dish search
- Three order modes: **Order** (delivery), **Pick-up**, **Dine-in**
- Per-item discounts shown beside the price (strike-through base price +
  green % OFF pill), applied automatically in cart, bill and server totals
- Location sharing required for every mode; delivery address only for
  delivery. Friendly "you're too far" message beyond the cafe's radius
- Live distance-based delivery fee + ETA preview, with free-delivery
  thresholds
- "Did you order before?" — look up your orders by phone (kept 24 hours)
- Downloadable HTML bill after ordering
- Store-closed banner when the cafe flips itself off from admin

### Admin (`/admin`)
- Login from the small shield icon on the home/start page
  (bottom-right)
- Live order board with Accept / Decline and a status flow
  (accepted → preparing → out for delivery → delivered)
- **Chrome notification** for every newly received order (enable via the
  "Alerts" button in the header)
- Order history (last 7 days) with per-order and "delete all" manual
  deletion
- Menu editor: add/edit/delete dishes, prices per mode, veg flag,
  availability toggle, bestseller badges, **image upload** (Supabase
  Storage with automatic local fallback), and AI one-line descriptions
- Per-dish **discount section**: toggle + separate percentages for
  pick-up/dine-in vs order (delivery)
- Settings tab: **store open/closed** toggle (+ custom closed message),
  **order radius limit** in km, and the **welcome-screen image**

## Getting started

```bash
npm install
npm run dev
# → http://localhost:3000
```

Admin: open the site → shield icon (bottom-right) → sign in.

### Environment variables

Copy `.env.example` to `.env.local` and fill in:

```
NEXT_PUBLIC_SUPABASE_URL=...        # Project URL → Settings → API
NEXT_PUBLIC_SUPABASE_ANON_KEY=...   # publishable anon key (safe for browser)
GROQ_API_KEY=...                    # optional — AI descriptions/search
```

> Note: `NEXT_PUBLIC_*` vars are inlined at build time — restart the dev
> server after changing them.

## Database setup

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the whole of
   [`supabase/schema.sql`](supabase/schema.sql). It creates every table,
   RLS policy, the `menu-images` storage bucket + policies, all RPC
   functions, and seed data (shop location, admin credentials, starter
   menu).
3. Copy the project URL + anon key into `.env.local`.

The schema file is idempotent — safe to re-run. Existing projects can use it
to verify/repair their state.

### Admin credentials

Seeded as `Hyfry_Attapur_1` / `hyfry_p@$$w0rd` (stored in the
`admin_credentials` table). Change them any time with:

```sql
update public.admin_credentials
set username = 'new_user', password = 'new_password'
where id = 1;
```

## Image uploads

Uploads try, in order: browser → Supabase Storage → server → Storage →
**local disk** (`public/menu/uploaded/`, git-ignored). If Supabase is
reachable (as in production), images land in Storage and render from its
public URL. Local uploads exist so the app keeps working on machines with
broken DNS/networks; re-upload to move them into Storage.

## Deployment

Any Node host works (Vercel recommended):

```bash
npm run build && npm start
```

Set the three env vars in the host's dashboard, run `supabase/schema.sql`
once against your Supabase project, and deploy.

## Project structure

```
app/                    Next.js App Router (home, /admin, API routes)
  api/admin-menu        full menu for the admin editor
  api/admin-upload      image upload (Storage → local fallback)
  api/ai-describe       AI one-line dish descriptions (Groq)
  api/ai-search         AI menu search
components/             UI (cart, menu, admin widgets, location picker…)
lib/                    pricing, delivery math, Supabase client, search
  server/supabaseAdmin  server-only Supabase helpers (uploads, settings)
supabase/schema.sql     full database schema + seed (run once)
public/menu/            bundled dish images
```
