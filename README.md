# SavdoPro — kichik do'konlar uchun savdo boshqaruvi

SavdoPro is a retail management MVP for small shops in Uzbekistan: POS, products, inventory, expenses, customer debts (nasiya) and profit reports. UI language is Uzbek (Latin), currency is UZS.

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS v4 · Supabase (Auth + PostgreSQL + RLS) · React Router · Lucide · Recharts · Vitest

---

## Features

| Area | What works |
|---|---|
| **Auth** | Registration (creates profile, store, owner membership and default categories via a DB trigger), login, logout, protected routes, Supabase sessions |
| **Dashboard** | Today's revenue, today's net profit (gross − today's expenses), product count, low-stock count, monthly expenses, outstanding customer debt, 14-day revenue/profit chart, recent transactions — all from real data |
| **Products** | Add / edit / delete (archives if used in sales), search, category filter, stock filter, barcode, purchase & selling price with markup, min-stock alert, inline category creation |
| **POS / Kassa** | Search or scan barcode + Enter, product grid with category chips, cart with +/− and free quantity entry (0,5 kg), discount, cash (with change) / card / **nasiya** (debt to customer), atomic checkout, receipt with print, mobile cart sheet |
| **Inventory** | Stock overview with value at cost & retail, stock-in (updates purchase price) / stock-out with reason, full movement ledger (in, out, sale, return), low-stock banner + header notification bell |
| **Expenses** | Add / edit / delete, categories, date presets & custom range, history, 6-month chart, by-category breakdown |
| **Customer debts** | Customers, outstanding balances, manual debts with due date, partial / full payments (cash or card, FIFO allocation), merged debt & payment history |
| **Reports** | Daily (14 d) / weekly (12 w) / monthly (12 m): revenue, COGS, gross profit & margin, expenses, net profit, best-selling products, payment split, sales history with **cancel sale** (returns stock, removes unpaid debt) |

### Business rules (enforced in PostgreSQL)

- `complete_sale` RPC runs in one transaction: locks product rows (`FOR UPDATE`), checks stock, takes **prices from the DB, not the client**, inserts sale + items with cost snapshots, decreases stock, writes the inventory ledger, creates a debt for nasiya sales.
- `products.stock_quantity` has `CHECK (>= 0)`, and a trigger blocks clients from editing stock directly — stock changes only through `complete_sale`, `cancel_sale`, `adjust_stock`.
- **Duplicate protection:** sales and debt payments carry a client-generated `client_request_id` with a `UNIQUE (store_id, client_request_id)` constraint; a retried request returns the original record instead of charging twice. The POS also disables the button while submitting.
- `record_debt_payment` RPC rejects overpayment and allocates payments to the oldest open debts.
- Revenue = completed sales only (cancelled are excluded). Gross profit = revenue − Σ(unit_cost × qty) snapshotted at sale time. Net profit = gross profit − expenses in the period.
- Money is `numeric(14,2)` in the DB; the frontend does all arithmetic in integer tiyin (`src/utils/money.ts`) to avoid floating-point errors.

### Security

- Every business table has `store_id`; **Row Level Security** is enabled on all tables. Access goes through `store_members` (`is_store_member()` / `is_store_admin()` helper functions).
- Sales, sale items, debt payments and inventory movements are **read-only** to clients; they are written only by `SECURITY DEFINER` RPCs that check membership first.
- RPCs are revoked from `anon` and granted to `authenticated` only.
- The frontend uses only the public **anon key**. Never put the `service_role` key in `.env` / frontend code.

---

## Quick start (demo mode, no backend)

```bash
npm install
npm run dev
```

Open http://localhost:5173 and log in with any email and a password of 6+ characters. Without Supabase credentials the app runs in **demo mode**: about 4 months of sample data generated in memory. A yellow banner makes clear that nothing is saved, and reloading the page resets the data.

## Run with Supabase (real persistence)

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the schema. Either:
   - **SQL editor:** paste and run `supabase/migrations/20261220000000_init.sql`, **or**
   - **Supabase CLI:** `supabase link --project-ref <ref>` then `supabase db push`.
3. Copy env vars from *Project Settings → API*:
   ```bash
   cp .env.example .env
   # set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, keep VITE_DEMO_MODE=false
   ```
4. *(Optional, for easy local testing)* In *Authentication → Providers → Email*, turn off "Confirm email". Otherwise users confirm by email first; set *Authentication → URL Configuration → Site URL* to your app URL.
5. `npm run dev`, then register. The trigger creates your store automatically.
6. *(Optional demo data)* After registering, run `supabase/seed.sql` in the SQL editor. It fills the most recently created store with products, customers, two weeks of sales and expenses.

## Install as an app (PWA) and deploy to Vercel

SavdoPro is an installable Progressive Web App: `public/manifest.webmanifest`, app icons in `public/icons/`, and a service worker `public/sw.js` (registered in production builds only).

- **Android / Chrome / Edge (Windows, macOS):** open the site and use the **"Ilovani o'rnatish"** button in the sidebar or on the login page, or the install icon in the address bar.
- **iPhone / iPad:** Safari → Share → *Add to Home Screen* (the button shows these steps).
- The service worker caches only static files. Supabase requests are cross-origin and always go to the network, so business data is never cached and the app needs internet. Without a connection, pages show `offline.html`.
- Installing requires HTTPS (or `localhost`).

**Deploy to Vercel:** import the GitHub repo at vercel.com, add the environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable `sb_publishable_…` key also works), and deploy. `vercel.json` sets the build, the SPA fallback for deep links and the cache headers. After the first deploy, put the Vercel URL into Supabase → Authentication → URL Configuration → **Site URL**.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with HMR (http://localhost:5173) |
| `npm run build` | Type-check (`tsc -b`) and production build to `dist/` |
| `npm run preview` | Serve the production build locally (http://localhost:4173) |
| `npm test` | Unit tests (Vitest): money math, analytics, demo backend business rules |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | oxlint |

**Production:** run `npm run build` and deploy `dist/` to any static host (Vercel, Netlify, Cloudflare Pages, Nginx). Set the two `VITE_SUPABASE_*` env vars in the host's build settings. Configure SPA fallback (all paths → `index.html`). On Vercel, add a rewrite `{ "source": "/(.*)", "destination": "/index.html" }`.

## Testing

- **Unit tests:** `npm test` (14 tests).
- **Database tests:** `supabase/tests/rls_and_rpc_test.sql` runs against plain PostgreSQL 15+ with a stub of Supabase's `auth` schema. It checks RLS isolation between two stores, the direct-stock-edit guard, sale totals, idempotency, oversell rejection, debt sale + FIFO partial payments + overpay rejection, stock in/out, and sale cancellation:
  ```bash
  createdb savdopro_test
  psql -d savdopro_test -v ON_ERROR_STOP=1 \
    -f supabase/tests/auth_stub.sql \
    -f supabase/migrations/20261220000000_init.sql \
    -f supabase/tests/rls_and_rpc_test.sql
  # → ALL SQL TESTS PASSED
  ```
- **Manual checklist:** register → add product (with initial stock) → sell it in Kassa (cash with change, then nasiya) → stock drops in Ombor and the ledger shows a "Sotuv" row → take a partial payment on the customer page → add an expense → check Dashboard and Hisobotlar → cancel a sale in Hisobotlar and see stock return.

## Project structure

```
src/
  components/        UI primitives (ui/), charts/, feature modals, route guards
  pages/             Login, Register, Dashboard, POS, Products, Inventory, Expenses,
                     Customers, CustomerDetail, Reports, Settings
  layouts/           AppLayout (navy sidebar, header, low-stock bell), AuthLayout
  hooks/             AuthProvider/useAuth (session + store), useAsync, toasts
  services/          api.ts (contract), supabaseApi.ts, demoApi.ts + demoSeed.ts
  lib/               config (env, demo switch), supabase client
  types/             domain types
  utils/             money (tiyin math, UZS formatting), dates (local), analytics, labels
supabase/
  migrations/        schema, RLS, triggers, RPCs
  seed.sql           development demo data
  tests/             SQL integration test + auth stub
```

Pages talk only to the `Api` interface (`src/services/api.ts`). `src/services/index.ts` picks the Supabase or demo implementation, so both modes run the same UI.

## Known limitations / next steps

- One store per user is shown (the schema supports several stores and roles: owner / manager / cashier; inviting staff needs a small UI).
- No offline mode for the POS yet.
- Receipts print through the browser's print dialog. There is no direct thermal-printer (ESC/POS) integration.
- Reports aggregate in the browser. For very large shops, move aggregation to SQL views or RPCs.
